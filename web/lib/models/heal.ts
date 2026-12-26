import "server-only";
import { APICallError, wrapLanguageModel } from "ai";
import type { ReasoningEffort } from "@/types/model";
import type { PlanTier } from "@/types/plan";
import { fetchOpenRouterModel, type OpenRouterModel } from "./openrouter";
import { clampReasoningEffort, type ReasoningConfig } from "./providers";

// Taken from wrapLanguageModel, so the types always match the installed AI SDK
type WrapOptions = Parameters<typeof wrapLanguageModel>[0];
type WrappableModel = WrapOptions["model"];
type Middleware = Exclude<WrapOptions["middleware"], readonly unknown[]>;
type CallOptions = Parameters<
  NonNullable<Middleware["wrapStream"]>
>[0]["params"];

// 400s that have nothing to do with the reasoning level
const UNRELATED_ERRORS = new Set([
  "content_filter",
  "content_policy_violation",
  "context_length_exceeded",
  "insufficient_quota",
  "invalid_api_key",
  "max_tokens_exceeded",
  "moderation",
  "rate_limit_exceeded",
]);

// Free users keep their free levels, or the lowest one left if all were removed.
// Same rule as heal_model_reasoning() in the migrations.
function effortsAfterHeal(
  fresh: ReasoningEffort[],
  config: ReasoningConfig,
  tier: PlanTier,
) {
  if (tier !== "free") return fresh;
  const free = fresh.filter((e) => config.freeReasoningEfforts.includes(e));
  if (free.length > 0) return free;
  const lowest = fresh.find((e) => e !== "none") ?? fresh[0];
  return lowest ? [lowest] : [];
}

function errorType(error: APICallError) {
  const data = error.data as
    { error?: { metadata?: { error_type?: unknown } | null } } | undefined;
  return data?.error?.metadata?.error_type;
}

function mentionsReasoning(error: APICallError) {
  return /reasoning|effort/i.test(`${error.message} ${error.responseBody}`);
}

export type HealPlan =
  | { action: "rethrow" }
  | { action: "retry"; effort: ReasoningEffort | null; persist: boolean };

// Decides what to do after a 400, using fresh details from OpenRouter
export function planHeal(
  failed: ReasoningEffort,
  requested: ReasoningEffort,
  fresh: OpenRouterModel,
  config: ReasoningConfig,
  tier: PlanTier,
  errorMentionsReasoning: boolean,
): HealPlan {
  // The level was removed: move to the nearest one and save the new list
  if (!fresh.reasoningEfforts.includes(failed)) {
    const allowed = effortsAfterHeal(fresh.reasoningEfforts, config, tier);
    return {
      action: "retry",
      effort: clampReasoningEffort(requested, allowed),
      persist: true,
    };
  }

  // Still listed but refused: OpenRouter's list is behind, so do not save it
  if (errorMentionsReasoning) {
    const allowed = effortsAfterHeal(
      fresh.reasoningEfforts,
      config,
      tier,
    ).filter((effort) => effort !== failed);
    if (allowed.length === 0) return { action: "rethrow" };
    return {
      action: "retry",
      effort: clampReasoningEffort(requested, allowed),
      persist: false,
    };
  }

  return { action: "rethrow" };
}

// One lookup per model at a time, shared by every request on this server
const lookups = new Map<string, Promise<OpenRouterModel>>();

function freshModel(id: string) {
  const running = lookups.get(id);
  if (running) return running;
  const lookup = fetchOpenRouterModel(id).finally(() => lookups.delete(id));
  lookups.set(id, lookup);
  return lookup;
}

function withEffort(
  params: CallOptions,
  effort: ReasoningEffort | null,
): CallOptions {
  const openrouter = { ...params.providerOptions?.openrouter };
  if (effort) openrouter.reasoning = { effort };
  else delete openrouter.reasoning;
  return {
    ...params,
    providerOptions: { ...params.providerOptions, openrouter },
  };
}

type HealOptions = {
  modelId: string;
  tier: PlanTier;
  config: ReasoningConfig;
  // Effort after the normal clamp; null sends no reasoning option
  effort: ReasoningEffort | null;
  // Called once if the model had to run with another effort.
  // fresh is set when the new levels should be saved.
  onShifted: (
    effort: ReasoningEffort | null,
    fresh: OpenRouterModel | null,
  ) => void;
  lookup?: (id: string) => Promise<OpenRouterModel>;
};

// Adds the reasoning effort to every call. If OpenRouter refuses it with a 400
// before the reply starts, picks the nearest allowed effort and tries once more.
export function wrapWithReasoningHeal(
  model: WrappableModel,
  {
    modelId,
    tier,
    config,
    effort: startEffort,
    onShifted,
    lookup = freshModel,
  }: HealOptions,
) {
  // Remembered for later steps of the same reply
  let effort = startEffort;
  let retried = false;

  const middleware: Middleware = {
    specificationVersion: "v4",
    transformParams: async ({ params }) => withEffort(params, effort),
    wrapStream: async ({ doStream, params, model: inner }) => {
      try {
        return await doStream();
      } catch (error) {
        const canHeal =
          !retried &&
          effort !== null &&
          APICallError.isInstance(error) &&
          error.statusCode === 400 &&
          !UNRELATED_ERRORS.has(String(errorType(error)));
        if (!canHeal || effort === null) throw error;
        retried = true;

        const fresh = await lookup(modelId).catch(() => null);
        if (!fresh) throw error;

        const heal = planHeal(
          effort,
          startEffort ?? effort,
          fresh,
          config,
          tier,
          mentionsReasoning(error),
        );
        if (heal.action === "rethrow") throw error;

        effort = heal.effort;
        const result = await inner.doStream(withEffort(params, effort));
        onShifted(effort, heal.persist ? fresh : null);
        return result;
      }
    },
  };

  return wrapLanguageModel({ model, middleware });
}
