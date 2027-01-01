import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import {
  consumeStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type ToolSet,
} from "ai";
import { after } from "next/server";
import { z } from "zod";
import { withSession } from "@/lib/api-auth";
import { apiError } from "@/lib/api-error";
import { contextPercent, textOf } from "@/lib/chat/history";
import { MAX_MESSAGE_CHARS, MAX_OUTPUT_TOKENS } from "@/lib/chat/limits";
import { SYSTEM_PROMPT } from "@/lib/chat/prompt";
import {
  cancelReply,
  finishReply,
  saveUsedEffort,
  startReply,
} from "@/lib/chat/store";
import { creditsForCost } from "@/lib/credit-cost";
import { env } from "@/lib/env";
import {
  getModel,
  isModelLockedForTier,
  persistHeal,
  reasoningConfig,
} from "@/lib/models/access";
import { wrapWithReasoningHeal } from "@/lib/models/heal";
import { REASONING_EFFORTS, resolveEffort } from "@/lib/models/providers";
import { getUserPlan } from "@/lib/plans";
import { checkLimit, limiters } from "@/lib/rate-limit";
import type { ChatMessage } from "@/types/chat";

export const maxDuration = 300;
// Ends before maxDuration, so there is time left to save and settle
const REPLY_TIMEOUT_MS = 270_000;

const bodySchema = z.object({
  chatId: z.uuid(),
  message: z.object({
    id: z.uuid(),
    parts: z
      .array(z.object({ type: z.literal("text"), text: z.string() }))
      .min(1)
      .max(10),
  }),
  modelId: z.string().min(1).max(200),
  reasoningEffort: z.enum(REASONING_EFFORTS).nullish(),
});

const openrouter = createOpenRouter({
  apiKey: env.OPENROUTER_API_KEY,
  compatibility: "strict",
});

export const POST = withSession(async (req, _ctx, { user }) => {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return apiError(400, "BAD_REQUEST", "This message could not be read.");
  }
  const { chatId, message, modelId } = parsed.data;
  const requestedEffort = parsed.data.reasoningEffort ?? null;

  const text = textOf(message.parts);
  if (!text) return apiError(400, "BAD_REQUEST", "Write a message first.");
  if (text.length > MAX_MESSAGE_CHARS) {
    return apiError(400, "BAD_REQUEST", "This message is too long.");
  }

  // Plan and model are read live, never from the session cookie
  const [plan, model] = await Promise.all([
    getUserPlan(user.id),
    getModel(modelId),
  ]);

  const limited = await checkLimit(
    plan.tier === "free" ? limiters.aiFree : limiters.aiPaid,
    user.id,
  );
  if (limited) return limited;

  if (!model) {
    return apiError(404, "MODEL_NOT_FOUND", "This model is not available.");
  }
  if (isModelLockedForTier(model, plan.tier)) {
    return apiError(
      403,
      "MODEL_LOCKED",
      "Upgrade your plan to use this model.",
    );
  }
  const config = reasoningConfig(model);
  const resolved = resolveEffort(config, plan.tier, requestedEffort);
  if (resolved === "locked") {
    return apiError(
      403,
      "REASONING_LOCKED",
      "Upgrade your plan to use this reasoning level.",
    );
  }

  const replyId = crypto.randomUUID();
  const started = await startReply({
    userId: user.id,
    plan,
    chatId,
    userMessage: message,
    replyId,
    modelId,
    effort: resolved.effort,
    reserve: model.reserveCredits,
  });
  switch (started.status) {
    case "not_found":
      return apiError(404, "NOT_FOUND", "This chat does not exist.");
    case "already_answered":
      return apiError(
        409,
        "ALREADY_ANSWERED",
        "This message already has a reply, or one is being written.",
      );
    case "locked":
      return apiError(
        403,
        "MODEL_LOCKED",
        "Upgrade your plan to use this model.",
      );
    case "no_credits":
      return apiError(
        402,
        "INSUFFICIENT_CREDITS",
        "You don't have enough credits for this message.",
      );
  }

  let usedEffort = resolved.effort;
  let healSaved: Promise<void> = Promise.resolve();
  let usd: number | undefined;

  let contextChars = started.history.reduce(
    (total, item) => total + item.content.length,
    0,
  );

  // Resolves once the reply is saved, so the server stays up until then
  const saved = Promise.withResolvers<void>();
  after(() => saved.promise);

  const result = streamText({
    model: wrapWithReasoningHeal(
      openrouter(modelId, { usage: { include: true } }),
      {
        modelId,
        tier: plan.tier,
        config,
        effort: resolved.effort,
        onShifted: (effort, fresh) => {
          usedEffort = effort;
          if (!fresh) return;
          healSaved = persistHeal(modelId, fresh).catch((error) =>
            console.error(`[models] Could not heal ${modelId}:`, error),
          );
        },
      },
    ),
    instructions: SYSTEM_PROMPT,
    messages: started.history,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    timeout: { totalMs: REPLY_TIMEOUT_MS },
    onStepEnd: ({ providerMetadata, text: reply }) => {
      contextChars += reply.length;
      const usage = providerMetadata?.openrouter?.usage as
        { cost?: number } | undefined;
      if (usage?.cost !== undefined) usd = (usd ?? 0) + usage.cost;
    },
    onError: ({ error }) => console.error("[chat] Model call failed:", error),
  });

  const stream = toUIMessageStream<ToolSet, ChatMessage>({
    stream: result.stream,
    generateMessageId: () => replyId,
    originalMessages: [{ ...message, role: "user" }],
    sendReasoning: false,
    messageMetadata: ({ part }) => {
      if (part.type !== "finish") return undefined;
      return {
        modelName: model.name,
        requestedEffort: requestedEffort ?? resolved.effort,
        usedEffort,
        creditsUsed: creditsForCost(usd ?? 0),
        contextUsed: contextPercent(contextChars),
      };
    },
    onError: () => "The model could not answer. Please try again.",
    onEnd: async ({ responseMessage, outcome, isAborted, finishReason }) => {
      try {
        const failed =
          isAborted ||
          outcome.status === "failed" ||
          finishReason === undefined ||
          finishReason === "error";
        if (failed) {
          await cancelReply(user.id, replyId);
          return;
        }
        if (usd === undefined) {
          console.error(`[chat] OpenRouter sent no cost for ${replyId}`);
        }
        await finishReply({
          userId: user.id,
          replyId,
          parts: responseMessage.parts,
          creditsUsed: creditsForCost(usd ?? 0),
        });
        // The new levels must be saved first, or the plan trigger refuses this
        await healSaved;
        if (usedEffort !== resolved.effort) {
          await saveUsedEffort(replyId, usedEffort);
        }
      } catch (error) {
        // The placeholder and its credits are cleaned up on the next message
        console.error(`[chat] Could not save reply ${replyId}:`, error);
      } finally {
        saved.resolve();
      }
    },
  });

  return createUIMessageStreamResponse({
    stream,
    // Reads the stream to the end even if the browser leaves,
    // so the reply is still saved and charged correctly
    consumeSseStream: consumeStream,
  });
});
