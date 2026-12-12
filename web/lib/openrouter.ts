import "server-only";
import { generateText } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// Live free-tier OpenRouter models that work reliably on $0 keys
export const FREE_FALLBACK_MODELS = [
  "openrouter/free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3.5-super-vl:free",
];

const MODEL_MAP: Record<string, string> = {
  "gpt-6-luna": "openrouter/free",
  "claude-sonnet-5-5": "nvidia/nemotron-3.5-super-vl:free",
  "claude-opus-5-5": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "gemini-3-8-flash": "nvidia/nemotron-3.5-lightning:free",
  "gemini-3-5-flash-lite": "nvidia/nemotron-3.5-lightning:free",
  "deepseek-v4": "openrouter/free",
  "grok-5": "openrouter/free",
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
    (modelId && modelId.includes("/") ? modelId : FREE_FALLBACK_MODELS[0]);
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

export function buildCandidateModels(
  modelId: string | null | undefined,
  webSearch = false,
) {
  const primary = resolveOpenRouterModelId(modelId, webSearch);
  return Array.from(new Set([primary, ...FREE_FALLBACK_MODELS]));
}

// Calls generateText across fallback models so upstream 429/502 errors never break features
export async function generateTextWithFallback(params: {
  modelId?: string | null;
  system: string;
  prompt?: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  maxOutputTokens?: number;
}) {
  const openrouter = getOpenRouter();
  const candidates = buildCandidateModels(params.modelId, false);
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      const result = params.messages
        ? await generateText({
            model: openrouter(candidate),
            system: params.system,
            messages: params.messages,
            maxOutputTokens: params.maxOutputTokens ?? 1400,
          })
        : await generateText({
            model: openrouter(candidate),
            system: params.system,
            prompt: params.prompt ?? "",
            maxOutputTokens: params.maxOutputTokens ?? 1400,
          });
      if (result.text.trim().length > 0) {
        return result.text.trim();
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error("All OpenRouter models failed to respond");
}
