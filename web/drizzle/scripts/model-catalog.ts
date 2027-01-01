import type { ALLOWED_PROVIDERS } from "@/lib/models/providers";
import type { PlanTier } from "@/types/plan";

type CatalogEntry = {
  // OpenRouter slug
  id: string;
  provider: (typeof ALLOWED_PROVIDERS)[number];
  minPlan: PlanTier;
  // Only when OpenRouter's name is not fit to show
  name?: string;
};

// Models picked by hand from OpenRouter. Prices, names, release dates and
// reasoning levels are read from OpenRouter when the seed script runs.
// Lite gets the fast and mid-tier models, Pro adds the flagships.
export const MODEL_CATALOG: CatalogEntry[] = [
  { id: "meta/muse-ember-1.1", provider: "meta", minPlan: "free" },
  { id: "meta/muse-glimmer-1.5", provider: "meta", minPlan: "lite" },
  { id: "meta/muse-spark-1.3", provider: "meta", minPlan: "lite" },
  { id: "meta/muse-wonder", provider: "meta", minPlan: "pro" },

  { id: "openai/gpt-6-luna", provider: "openai", minPlan: "lite" },
  { id: "openai/gpt-6.1-terra", provider: "openai", minPlan: "lite" },
  { id: "openai/gpt-6.2-sol", provider: "openai", minPlan: "lite" },
  { id: "openai/gpt-6.3-astra", provider: "openai", minPlan: "pro" },

  { id: "anthropic/claude-haiku-5.5", provider: "anthropic", minPlan: "lite" },
  { id: "anthropic/claude-sonnet-5.6", provider: "anthropic", minPlan: "lite" },
  { id: "anthropic/claude-opus-5.6", provider: "anthropic", minPlan: "pro" },
  { id: "anthropic/claude-fable-5.2", provider: "anthropic", minPlan: "pro" },

  { id: "google/gemini-3.8-flash", provider: "gemini", minPlan: "lite" },
  { id: "google/gemini-4-hydrogen", provider: "gemini", minPlan: "lite" },
  { id: "google/gemini-4-neon", provider: "gemini", minPlan: "pro" },
  { id: "google/gemini-4-carbon", provider: "gemini", minPlan: "pro" },

  {
    id: "deepseek/deepseek-v4.1-flash-1214",
    provider: "deepseek",
    minPlan: "lite",
    name: "DeepSeek V4.1 Flash",
  },
  {
    id: "deepseek/deepseek-v4-pro-0813",
    provider: "deepseek",
    minPlan: "lite",
    name: "DeepSeek V4 Pro",
  },
];

// Levels free users can pick on the default model
export const FREE_EFFORTS = ["low", "medium"];
