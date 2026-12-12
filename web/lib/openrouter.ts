import "server-only";
import { generateText } from "ai";
import {
  createOpenRouter,
  type OpenRouterChatSettings,
} from "@openrouter/ai-sdk-provider";

type FreeLlmModelSpec = {
  id: string;
  openrouterId: string;
  provider: "nvidia" | "openrouter" | "liquid";
  name: string;
  description: string;
  costTier: 1 | 2 | 3;
  capabilities: Array<"images" | "reasoning" | "web">;
  defaultFav: boolean;
  mandatoryReasoning?: boolean;
};

// Verified live $0 / :free OpenRouter LLM models
export const FREE_LLM_MODELS: readonly FreeLlmModelSpec[] = [
  {
    id: "nemotron-3-5-super-vl",
    openrouterId: "nvidia/nemotron-3.5-super-vl:free",
    provider: "nvidia",
    name: "Nemotron 3.5 Super VL (Free)",
    description: "Fast multimodal default for study help, slides and essays",
    costTier: 1,
    capabilities: ["images", "reasoning"],
    defaultFav: true,
  },
  {
    id: "nemotron-3-5-lightning",
    openrouterId: "nvidia/nemotron-3.5-lightning:free",
    provider: "nvidia",
    name: "Nemotron 3.5 Lightning (Free)",
    description: "High-speed 1M-context model for notes and long PDFs",
    costTier: 1,
    capabilities: ["reasoning"],
    defaultFav: true,
  },
  {
    id: "nemotron-3-ultra",
    openrouterId: "nvidia/nemotron-3-ultra-550b-a55b:free",
    provider: "nvidia",
    name: "Nemotron 3 Ultra 550B (Free)",
    description: "Deep reasoning for coding, maths and research essays",
    costTier: 2,
    capabilities: ["reasoning"],
    defaultFav: true,
  },
  {
    id: "openrouter-free",
    openrouterId: "openrouter/free",
    provider: "openrouter",
    name: "OpenRouter Auto (Free)",
    description: "Automatically routes to an available free OpenRouter model",
    costTier: 1,
    capabilities: ["images", "reasoning"],
    defaultFav: true,
  },
  {
    id: "nemotron-3-nano-omni",
    openrouterId: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
    provider: "nvidia",
    name: "Nemotron 3 Nano Omni (Free)",
    description: "Multimodal reasoning across text, images and lecture media",
    costTier: 1,
    capabilities: ["images", "reasoning"],
    defaultFav: false,
    mandatoryReasoning: true,
  },
  {
    id: "lfm-3-1-7b",
    openrouterId: "liquid/lfm-3-1.7b:free",
    provider: "liquid",
    name: "Liquid LFM3 1.7B (Free)",
    description: "Lightweight model for quick checks and concise summaries",
    costTier: 1,
    capabilities: ["reasoning"],
    defaultFav: false,
    mandatoryReasoning: true,
  },
] as const;

export const DEFAULT_FREE_MODEL_ID = FREE_LLM_MODELS[0].id;
export const DEFAULT_FREE_OPENROUTER_MODEL = FREE_LLM_MODELS[0].openrouterId;

// Ordered fastest-first for automatic fallback across free LLM models
export const FREE_FALLBACK_MODELS: readonly string[] = FREE_LLM_MODELS.map(
  (m) => m.openrouterId,
);

// Verified live $0 / :free OpenRouter embedding models
export const FREE_EMBEDDING_MODELS = [
  "nvidia/nemotron-3.5-embed-1b:free",
  "nvidia/nemotron-3.5-embed-8b:free",
] as const;

export const DEFAULT_FREE_EMBEDDING_MODEL = FREE_EMBEDDING_MODELS[0];

const FREE_LLM_BY_SLUG = new Map<string, FreeLlmModelSpec>(
  FREE_LLM_MODELS.map((m) => [m.id, m]),
);

const FREE_LLM_BY_OPENROUTER_ID = new Map<string, FreeLlmModelSpec>(
  FREE_LLM_MODELS.map((m) => [m.openrouterId, m]),
);

const FREE_EMBEDDING_SET = new Set<string>(FREE_EMBEDDING_MODELS);

// Maps legacy placeholder model IDs to verified free OpenRouter models
const LEGACY_MODEL_ALIASES: Record<string, string> = {
  "gpt-6-luna": "nvidia/nemotron-3.5-super-vl:free",
  "claude-sonnet-5-5": "nvidia/nemotron-3.5-super-vl:free",
  "claude-opus-5-5": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "gemini-3-8-flash": "nvidia/nemotron-3.5-lightning:free",
  "gemini-3-5-flash-lite": "liquid/lfm-3-1.7b:free",
  "deepseek-v4": "nvidia/nemotron-3-ultra-550b-a55b:free",
  "grok-5": "openrouter/free",
};

export function isFreeOpenRouterModel(modelId: string): boolean {
  return FREE_LLM_BY_OPENROUTER_ID.has(modelId);
}

export function isFreeOpenRouterEmbeddingModel(modelId: string): boolean {
  return FREE_EMBEDDING_SET.has(modelId);
}

// Detects account-level OpenRouter free daily limit so fallback loops stop immediately
export function isOpenRouterDailyLimitError(err: unknown): boolean {
  const parts: string[] = [];
  if (err instanceof Error) parts.push(err.message);
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (typeof rec.responseBody === "string") parts.push(rec.responseBody);
    if (typeof rec.message === "string") parts.push(rec.message);
  }
  const combined = parts.join(" ");
  return (
    combined.includes("free-models-per-day") ||
    combined.includes("openrouter_free_tier_daily")
  );
}

export function getOpenRouter() {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }
  return createOpenRouter({ apiKey });
}

// Always resolves to a verified $0 / :free OpenRouter LLM id (never paid models or :online)
export function resolveOpenRouterModelId(
  modelId: string | null | undefined,
  webSearch = false,
): string {
  // Never append paid :online suffixes; keep all requests strictly on free models
  void webSearch;
  if (!modelId) return DEFAULT_FREE_OPENROUTER_MODEL;
  const trimmed = modelId.trim();
  const bySlug = FREE_LLM_BY_SLUG.get(trimmed);
  if (bySlug) return bySlug.openrouterId;
  if (FREE_LLM_BY_OPENROUTER_ID.has(trimmed)) return trimmed;
  if (LEGACY_MODEL_ALIASES[trimmed]) return LEGACY_MODEL_ALIASES[trimmed];
  return DEFAULT_FREE_OPENROUTER_MODEL;
}

export function resolveOpenRouterEmbeddingModelId(
  modelId: string | null | undefined,
): string {
  if (modelId && FREE_EMBEDDING_SET.has(modelId.trim())) {
    return modelId.trim();
  }
  return DEFAULT_FREE_EMBEDDING_MODEL;
}

// Disables verbose reasoning where supported so free models stream fast instead of hitting token limits
export function getOpenRouterModelOptions(
  openrouterId: string,
): OpenRouterChatSettings {
  const spec = FREE_LLM_BY_OPENROUTER_ID.get(openrouterId);
  if (spec?.mandatoryReasoning) {
    return { reasoning: { effort: "minimal" } };
  }
  return { reasoning: { enabled: false, effort: "none" } };
}

export function buildCandidateModels(
  modelId: string | null | undefined,
  webSearch = false,
): string[] {
  const primary = resolveOpenRouterModelId(modelId, webSearch);
  return Array.from(new Set([primary, ...FREE_FALLBACK_MODELS]));
}

// Calls generateText across verified free fallback models with bounded timeouts
export async function generateTextWithFallback(params: {
  modelId?: string | null;
  system: string;
  prompt?: string;
  messages?: Array<{ role: "user" | "assistant"; content: string }>;
  maxOutputTokens?: number;
  timeoutMs?: number;
}) {
  const openrouter = getOpenRouter();
  const candidates = buildCandidateModels(params.modelId, false);
  const timeoutMs = params.timeoutMs ?? 25_000;
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      const model = openrouter(candidate, getOpenRouterModelOptions(candidate));
      const result = params.messages
        ? await generateText({
            model,
            system: params.system,
            messages: params.messages,
            maxOutputTokens: params.maxOutputTokens ?? 2048,
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(timeoutMs),
          })
        : await generateText({
            model,
            system: params.system,
            prompt: params.prompt ?? "",
            maxOutputTokens: params.maxOutputTokens ?? 2048,
            maxRetries: 0,
            abortSignal: AbortSignal.timeout(timeoutMs),
          });
      if (result.text.trim().length > 0) {
        return result.text.trim();
      }
    } catch (err) {
      lastError = err;
      console.error(
        `[openrouter] generateText failed for ${candidate}:`,
        err instanceof Error ? err.message : err,
      );
      if (isOpenRouterDailyLimitError(err)) {
        break;
      }
    }
  }

  throw lastError ?? new Error("All free OpenRouter models failed to respond");
}

// Generates text embeddings using only verified $0 / :free OpenRouter embedding models
export async function embedTextsWithFallback(params: {
  input: string | string[];
  modelId?: string | null;
  timeoutMs?: number;
}): Promise<{ model: string; embeddings: number[][]; dimensions: number }> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured");
  }

  const primary = resolveOpenRouterEmbeddingModelId(params.modelId);
  const candidates = Array.from(new Set([primary, ...FREE_EMBEDDING_MODELS]));
  const timeoutMs = params.timeoutMs ?? 15_000;
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: candidate,
          input: params.input,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(
          `OpenRouter embeddings error (${res.status}): ${errText.slice(0, 200)}`,
        );
      }

      const body = (await res.json()) as {
        data?: Array<{ embedding?: number[]; index?: number }>;
      };
      const items = Array.isArray(body.data) ? body.data : [];
      const sorted = [...items].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      const embeddings = sorted
        .map((item) => item.embedding)
        .filter((vec): vec is number[] => Array.isArray(vec) && vec.length > 0);

      if (embeddings.length > 0) {
        return {
          model: candidate,
          embeddings,
          dimensions: embeddings[0].length,
        };
      }
    } catch (err) {
      lastError = err;
      console.error(
        `[openrouter] embeddings failed for ${candidate}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  throw lastError ?? new Error("All free OpenRouter embedding models failed");
}
