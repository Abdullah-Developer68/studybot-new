import { expect, test } from "@playwright/test";

test.describe("Public and Workspace Pages Navigation", () => {
  test("public pages load with zero console, page, or network errors", async ({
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

    for (const route of ["/", "/pricing", "/sign-in"]) {
      await page.goto(route, { waitUntil: "networkidle" });
      await page.waitForTimeout(500);
      await expect(page.locator("body")).not.toBeEmpty();
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test("authenticated workspace routes render cleanly with free OpenRouter models", async ({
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

    // Sign in with demo account
    await page.goto("/sign-in", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Demo Account/i }).click();
    await page.waitForURL("**/chat**", { timeout: 20_000 });

    // Assignments library + editor
    await page.goto("/assignments", { waitUntil: "networkidle" });
    await expect(page.getByText(/Assignments/i).first()).toBeVisible();

    const firstAssignment = page.locator('a[href^="/assignments/"]').first();
    if ((await firstAssignment.count()) > 0) {
      await firstAssignment.click();
      await page.waitForURL("**/assignments/*", { timeout: 15_000 });
      await page.waitForTimeout(800);
      await expect(page.locator(".ProseMirror")).toBeVisible({
        timeout: 15_000,
      });
    }

    // Templates gallery
    await page.goto("/templates", { waitUntil: "networkidle" });
    await expect(page.getByText(/Templates/i).first()).toBeVisible();

    // Settings screen aligned with free OpenRouter models
    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByText(/Settings/i).first()).toBeVisible();
    await expect(page.getByText("GPT-6 Luna")).toHaveCount(0);

    // Pricing while signed in
    await page.goto("/pricing", { waitUntil: "networkidle" });
    await expect(page.getByText(/Pricing|Plan/i).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
});
