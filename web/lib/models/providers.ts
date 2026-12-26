import "server-only";
import type { PlanTier } from "@/types/plan";
import type { Provider, ReasoningEffort } from "@/types/model";

export const ALLOWED_PROVIDERS = [
  "openai",
  "anthropic",
  "gemini",
  "deepseek",
  "meta",
] as const;

// Order of the provider rail in the model picker
export const PROVIDERS: Provider[] = [
  { id: "openai", name: "OpenAI" },
  { id: "anthropic", name: "Anthropic" },
  { id: "gemini", name: "Google Gemini" },
  { id: "meta", name: "Meta" },
  { id: "deepseek", name: "DeepSeek" },
];

// Lowest to highest
export const REASONING_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const satisfies readonly ReasoningEffort[];

const FREE_DEFAULT_EFFORT: ReasoningEffort = "medium";

// Reasoning columns of a models row
export type ReasoningConfig = {
  reasoningEfforts: ReasoningEffort[];
  freeReasoningEfforts: ReasoningEffort[];
  defaultReasoningEffort: ReasoningEffort | null;
};

const rank = (effort: ReasoningEffort) => REASONING_EFFORTS.indexOf(effort);

// Keeps known efforts only, lowest first
export function sortEfforts(efforts: readonly string[]): ReasoningEffort[] {
  return REASONING_EFFORTS.filter((effort) => efforts.includes(effort));
}

// Moves an effort the model does not have to the nearest one it does:
// the next level down, or the next level up when nothing is below.
export function clampReasoningEffort(
  requested: ReasoningEffort,
  allowed: readonly ReasoningEffort[],
): ReasoningEffort | null {
  if (allowed.length === 0) return null;
  if (allowed.includes(requested)) return requested;

  const sorted = sortEfforts(allowed);
  // Turning reasoning off is never a silent fallback
  const thinking = sorted.filter((effort) => effort !== "none");
  const options = thinking.length > 0 ? thinking : sorted;
  return (
    options.findLast((effort) => rank(effort) < rank(requested)) ?? options[0]
  );
}

export function allowedEfforts(model: ReasoningConfig, tier: PlanTier) {
  return tier === "free" ? model.freeReasoningEfforts : model.reasoningEfforts;
}

// Effort used when the user has not picked one
export function defaultEffort(
  model: ReasoningConfig,
  tier: PlanTier,
): ReasoningEffort | null {
  const preferred =
    tier === "free"
      ? FREE_DEFAULT_EFFORT
      : (model.defaultReasoningEffort ?? FREE_DEFAULT_EFFORT);
  return clampReasoningEffort(preferred, allowedEfforts(model, tier));
}

// Effort to run with, or "locked" when it needs a paid plan
export function resolveEffort(
  model: ReasoningConfig,
  tier: PlanTier,
  requested: ReasoningEffort | null,
): { effort: ReasoningEffort | null } | "locked" {
  if (requested === null) return { effort: defaultEffort(model, tier) };

  const allowed = allowedEfforts(model, tier);
  const needsPaidPlan =
    model.reasoningEfforts.includes(requested) && !allowed.includes(requested);
  if (needsPaidPlan) return "locked";

  return { effort: clampReasoningEffort(requested, allowed) };
}
