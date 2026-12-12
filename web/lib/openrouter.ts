import "server-only";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Uses OpenRouter's free router and free-tier models by default so $0 keys work out of the box
export const FREE_FALLBACK_MODEL = "openrouter/free";

const MODEL_MAP: Record<string, string> = {
  "gpt-6-luna": "openrouter/free",
  "claude-sonnet-5-5": "google/gemma-4-31b-it:free",
  "claude-opus-5-5": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "gemini-3-8-flash": "google/gemma-4-26b-a4b-it:free",
  "gemini-3-5-flash-lite": "nvidia/nemotron-3.5-lightning:free",
  "deepseek-v4": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
  "grok-5": "meta/muse-ember-1.1:free",
};

export function getOpenRouter() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }
  return createOpenRouter({ apiKey });
}

// Resolves a StudyBot model id to a live OpenRouter model id
export function resolveOpenRouterModelId(
  modelId: string | null | undefined,
  webSearch = false,
) {
  const base =
    (modelId && MODEL_MAP[modelId]) ||
    (modelId && modelId.includes("/") ? modelId : FREE_FALLBACK_MODEL);
  if (
    webSearch &&
    !base.endsWith(":online") &&
    !base.endsWith(":free") &&
    base !== "openrouter/free"
  ) {
    return `${base}:online`;
  }
  return base;
}
