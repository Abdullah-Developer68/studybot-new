import assert from "node:assert/strict";
import { test } from "node:test";
import { APICallError, simulateReadableStream, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { wrapWithReasoningHeal } from "@/lib/models/heal";
import type { OpenRouterModel } from "@/lib/models/openrouter";
import type { ReasoningConfig } from "@/lib/models/providers";
import type { ReasoningEffort } from "@/types/model";
import type { PlanTier } from "@/types/plan";

const config: ReasoningConfig = {
  reasoningEfforts: ["low", "medium", "high", "xhigh"],
  freeReasoningEfforts: ["low", "medium"],
  defaultReasoningEffort: "medium",
};

const upstream = (reasoningEfforts: ReasoningEffort[]) =>
  ({
    id: "lab/model",
    reasoningEfforts,
    defaultReasoningEffort: null,
    reasoningMandatory: true,
  }) as OpenRouterModel;

const badRequest = (message: string, errorType?: string) =>
  new APICallError({
    message,
    url: "https://openrouter.ai",
    requestBodyValues: {},
    statusCode: 400,
    responseBody: message,
    data: { error: { message, metadata: { error_type: errorType } } },
  });

// Runs one reply where the model refuses some efforts, and records every call
async function run({
  effort,
  refuse,
  error,
  fresh,
  tier = "lite",
}: {
  effort: ReasoningEffort;
  refuse: ReasoningEffort[];
  error: APICallError;
  fresh: ReasoningEffort[];
  tier?: PlanTier;
}) {
  const sent: unknown[] = [];
  const shifts: { effort: unknown; saved: boolean }[] = [];
  let lookups = 0;

  const model = new MockLanguageModelV4({
    doStream: async ({ providerOptions }) => {
      const reasoning = providerOptions?.openrouter?.reasoning as
        { effort: ReasoningEffort } | undefined;
      sent.push(reasoning?.effort ?? null);
      if (reasoning && refuse.includes(reasoning.effort)) throw error;
      return {
        stream: simulateReadableStream({
          chunks: [
            { type: "text-start" as const, id: "1" },
            { type: "text-delta" as const, id: "1", delta: "ok" },
            { type: "text-end" as const, id: "1" },
            {
              type: "finish" as const,
              finishReason: { unified: "stop" as const, raw: undefined },
              usage: {
                inputTokens: {
                  total: 1,
                  noCache: 1,
                  cacheRead: 0,
                  cacheWrite: 0,
                },
                outputTokens: { total: 1, text: 1, reasoning: 0 },
              },
            },
          ],
        }),
      };
    },
  });

  const errors: unknown[] = [];
  const result = streamText({
    model: wrapWithReasoningHeal(model, {
      modelId: "lab/model",
      tier,
      config,
      effort,
      onShifted: (used, saved) =>
        shifts.push({ effort: used, saved: saved !== null }),
      lookup: async () => {
        lookups += 1;
        return upstream(fresh);
      },
    }),
    prompt: "hi",
    onError: ({ error }) => void errors.push(error),
  });
  let text = "";
  for await (const delta of result.textStream) text += delta;
  return { sent, shifts, lookups, text, errors };
}

test("a normal reply never looks up OpenRouter", async () => {
  const reply = await run({
    effort: "high",
    refuse: [],
    error: badRequest("x"),
    fresh: [],
  });
  assert.deepEqual(reply.sent, ["high"]);
  assert.equal(reply.lookups, 0);
  assert.deepEqual(reply.shifts, []);
  assert.equal(reply.text, "ok");
});

test("a removed effort is shifted, retried once and saved", async () => {
  const reply = await run({
    effort: "xhigh",
    refuse: ["xhigh"],
    error: badRequest("invalid effort"),
    fresh: ["low", "medium", "high"],
  });
  assert.deepEqual(reply.sent, ["xhigh", "high"]);
  assert.equal(reply.lookups, 1);
  assert.deepEqual(reply.shifts, [{ effort: "high", saved: true }]);
  assert.equal(reply.text, "ok");
});

test("free users stay on free efforts after a heal", async () => {
  const reply = await run({
    effort: "medium",
    refuse: ["medium"],
    error: badRequest("invalid effort"),
    fresh: ["low", "high", "max"],
    tier: "free",
  });
  assert.deepEqual(reply.sent, ["medium", "low"]);
});

test("an effort that is still listed is skipped but not saved", async () => {
  const reply = await run({
    effort: "high",
    refuse: ["high"],
    error: badRequest("reasoning.effort is not supported"),
    fresh: ["low", "medium", "high"],
  });
  assert.deepEqual(reply.sent, ["high", "medium"]);
  assert.deepEqual(reply.shifts, [{ effort: "medium", saved: false }]);
});

test("other 400s are not retried", async () => {
  const tooLong = await run({
    effort: "high",
    refuse: ["high"],
    error: badRequest("too long", "context_length_exceeded"),
    fresh: ["low"],
  });
  assert.deepEqual(tooLong.sent, ["high"]);
  assert.equal(tooLong.lookups, 0);
  assert.equal(tooLong.errors.length, 1);

  const unrelated = await run({
    effort: "high",
    refuse: ["high"],
    error: badRequest("bad image"),
    fresh: ["low", "high"],
  });
  assert.deepEqual(unrelated.sent, ["high"]);
  assert.equal(unrelated.errors.length, 1);
});

test("it gives up after one retry", async () => {
  const reply = await run({
    effort: "xhigh",
    refuse: ["xhigh", "high", "medium", "low"],
    error: badRequest("invalid effort"),
    fresh: ["low", "medium", "high"],
  });
  assert.deepEqual(reply.sent, ["xhigh", "high"]);
  assert.deepEqual(reply.shifts, []);
  assert.equal(reply.errors.length, 1);
});
