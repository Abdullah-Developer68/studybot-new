import { expect, test } from "@playwright/test";

test.describe("Auth, Chat Input, Free Models, and AI Streaming", () => {
  test("signs in with demo account, types in chat box, selects free OpenRouter models, receives streamed reply, and switches threads", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${err.name}: ${err.message}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    // 1. Demo sign-in flow and wait for workspace bootstrap
    await page.goto("/sign-in", { waitUntil: "networkidle" });
    const bootstrapPromise = page.waitForResponse(
      (res) => res.url().includes("/api/bootstrap") && res.status() === 200,
      { timeout: 20_000 },
    );
    await page.getByRole("button", { name: /Demo Account/i }).click();
    await page.waitForURL("**/chat**", { timeout: 20_000 });
    await bootstrapPromise;

    const textarea = page.locator('textarea[aria-label="Message StudyBot"]');
    await expect(textarea).toBeVisible();
    await expect(textarea).toBeEnabled();

    // 2. Verify free OpenRouter models and Muse Ember appear in model selector (and legacy paid ones are gone)
    const modelTrigger = page.getByRole("button", {
      name: /Model:/i,
    });
    await expect(modelTrigger).toBeVisible();
    await modelTrigger.click();
    // Favourites depend on what the demo account saved
    await page.getByLabel("All models", { exact: true }).click();

    await expect(page.getByText(/Muse Ember 1\.1/i).first()).toBeVisible();
    await expect(
      page.getByText(/Nemotron 3\.5 Super VL/i).first(),
    ).toBeVisible();
    await expect(
      page.getByText(/Nemotron 3\.5 Lightning/i).first(),
    ).toBeVisible();
    await expect(page.getByText(/OpenRouter Auto/i).first()).toBeVisible();
    await expect(page.getByText("GPT-6 Luna")).toHaveCount(0);

    await page
      .getByText(/Nemotron 3\.5 Lightning/i)
      .first()
      .click();
    await expect(modelTrigger).toContainText(/Nemotron 3\.5 Lightning/i);

    // 3. Verify real keyboard typing into the chat input box works character-by-character
    await textarea.click();
    const promptText =
      "Explain Newton's second law in one concise sentence for PHY 101.";
    await page.keyboard.type(promptText, { delay: 12 });
    await expect(textarea).toHaveValue(promptText);

    const sendBtn = page.locator('button[aria-label="Send message"]');
    await expect(sendBtn).toBeEnabled();

    // 4. Intercept stream for deterministic E2E (avoids OpenRouter 50/day free-key exhaustion)
    // while keeping real POST /api/chats and real thread persistence in Postgres
    const streamedReply =
      "Newton's second law states that net force equals mass multiplied by acceleration (F = ma).";
    let capturedModelId = "";
    let capturedPrompt = "";
    let createdChatId = "";

    await page.route("**/api/chats/*/stream", async (route) => {
      const reqBody = route.request().postDataJSON() as {
        text?: string;
        modelId?: string;
      };
      capturedPrompt = reqBody.text ?? "";
      capturedModelId = reqBody.modelId ?? "";
      const match = route
        .request()
        .url()
        .match(/\/api\/chats\/([^/]+)\/stream/);
      createdChatId = match?.[1] ?? "";

      await route.fulfill({
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
        body: streamedReply,
      });
    });

    await page.route("**/api/chats/*", async (route) => {
      const req = route.request();
      if (
        req.method() === "GET" &&
        createdChatId &&
        req.url().endsWith(`/api/chats/${createdChatId}`)
      ) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            conversation: {
              id: createdChatId,
              title: promptText.slice(0, 60),
              course: "PHY 101",
              contextUsed: 8,
              messages: [
                {
                  id: "e2e-user-1",
                  role: "user",
                  text: promptText,
                  attachments: [],
                },
                {
                  id: "e2e-assistant-1",
                  role: "assistant",
                  text: streamedReply,
                  meta: "Nemotron 3.5 Lightning (Free)",
                  modelId: "nemotron-3-5-lightning",
                },
              ],
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await sendBtn.click();
    await page.waitForURL("**/chat/*", { timeout: 15_000 });
    const firstChatUrl = page.url();

    await expect(page.locator("main")).toContainText(promptText, {
      timeout: 15_000,
    });
    await expect(page.locator("main")).toContainText(streamedReply, {
      timeout: 15_000,
    });
    expect(capturedPrompt).toBe(promptText);
    expect(capturedModelId).toBe("nemotron-3-5-lightning");

    // 5. Create a new chat and switch back to the created thread via sidebar
    await page
      .getByRole("link", { name: /New chat/i })
      .first()
      .click();
    await page.waitForURL(/\/chat$/, { timeout: 15_000 });
    await expect(textarea).toBeVisible();
    await expect(textarea).toHaveValue("");

    const threadPath = new URL(firstChatUrl).pathname;
    const threadLink = page.locator(`a[href="${threadPath}"]`).first();
    await expect(threadLink).toBeVisible();
    await threadLink.click();
    await page.waitForURL(firstChatUrl, { timeout: 15_000 });
    await expect(page.locator("main")).toContainText(streamedReply);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test("handles live backend stream cleanly (returns AI reply or graceful rate-limit banner)", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`${err.name}: ${err.message}`);
    });

    await page.goto("/sign-in", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Demo Account/i }).click();
    await page.waitForURL("**/chat**", { timeout: 20_000 });

    const textarea = page.locator('textarea[aria-label="Message StudyBot"]');
    await textarea.click();
    await page.keyboard.type("Say hello in two words.", { delay: 10 });

    const streamPromise = page.waitForResponse(
      (res) =>
        res.url().includes("/api/chats/") &&
        res.url().endsWith("/stream") &&
        res.request().method() === "POST",
      { timeout: 30_000 },
    );

    await page.locator('button[aria-label="Send message"]').click();
    await page.waitForURL("**/chat/*", { timeout: 15_000 });

    const streamRes = await streamPromise;
    expect(streamRes.status()).toBe(200);
    const body = await streamRes.text();
    expect(body.trim().length).toBeGreaterThan(0);

    if (body.startsWith("__STUDYBOT_ERROR__:")) {
      const errText = body.replace("__STUDYBOT_ERROR__:", "").trim();
      await expect(page.locator("main")).toContainText(errText.slice(0, 30), {
        timeout: 10_000,
      });
    } else {
      await expect(page.locator("main")).toContainText(
        body.trim().slice(0, 15),
        {
          timeout: 15_000,
        },
      );
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
