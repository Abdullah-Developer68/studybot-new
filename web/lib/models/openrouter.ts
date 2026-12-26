import "server-only";
import { z } from "zod";
import { sortEfforts } from "./providers";

const OPENROUTER_API = "https://openrouter.ai/api/v1";

const modelSchema = z.object({
  id: z.string(),
  name: z.string(),
  // Unix seconds
  created: z.number(),
  // USD per token, sent as text
  pricing: z.object({
    prompt: z.coerce.number(),
    completion: z.coerce.number(),
  }),
  architecture: z.object({ input_modalities: z.array(z.string()) }),
  reasoning: z
    .object({
      mandatory: z.boolean().nullish(),
      supported_efforts: z.array(z.string()).nullish(),
      default_effort: z.string().nullish(),
    })
    .nullish(),
});

type RawModel = z.infer<typeof modelSchema>;

export type OpenRouterModel = ReturnType<typeof toOpenRouterModel>;

function toOpenRouterModel(raw: RawModel) {
  const efforts = sortEfforts(raw.reasoning?.supported_efforts ?? []);
  return {
    id: raw.id,
    // "Meta: Muse Ember 1.1" becomes "Muse Ember 1.1"
    name: raw.name.replace(/^[^:]+:\s*/, ""),
    releasedAt: new Date(raw.created * 1000),
    promptPrice: raw.pricing.prompt,
    completionPrice: raw.pricing.completion,
    inputModalities: raw.architecture.input_modalities,
    supportsReasoning: raw.reasoning != null,
    reasoningEfforts: efforts,
    defaultReasoningEffort:
      efforts.find((effort) => effort === raw.reasoning?.default_effort) ??
      null,
    reasoningMandatory: raw.reasoning?.mandatory ?? false,
  };
}

async function getJson(path: string) {
  const res = await fetch(`${OPENROUTER_API}${path}`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) throw new Error(`OpenRouter ${path} returned ${res.status}`);
  return res.json();
}

// Current details of one model, straight from OpenRouter
export async function fetchOpenRouterModel(
  id: string,
): Promise<OpenRouterModel> {
  let raw: RawModel | undefined;
  try {
    const body = await getJson(`/model/${id}`);
    raw = z.object({ data: modelSchema }).parse(body).data;
  } catch {
    // Fall back to the full list
    const { data } = z
      .object({ data: z.array(z.unknown()) })
      .parse(await getJson("/models"));
    const match = data.find((item) => (item as { id?: unknown })?.id === id);
    raw = modelSchema.parse(match);
  }
  if (raw.id !== id) {
    throw new Error(`OpenRouter sent ${raw.id} instead of ${id}`);
  }
  return toOpenRouterModel(raw);
}
