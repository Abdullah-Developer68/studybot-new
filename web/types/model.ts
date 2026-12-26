export type ProviderId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "meta"
  | "deepseek"
  | "mistral"
  | "qwen"
  | "grok";

export type Provider = {
  id: ProviderId;
  name: string;
};
// Its a placeholder capabilites will be shared by open router.
export type Capability = "images" | "reasoning" | "web";

export type ReasoningLevel = "low" | "medium" | "high" | "extra-high" | "max";

export type Model = {
  id: string;
  name: string;
  provider: ProviderId;
  description: string;
  // 1 = fewest credits, 3 = most
  cost: 1 | 2 | 3;
  favourite: boolean;
  capabilities: Capability[];
  reasoningLevels: ReasoningLevel[];
  defaultReasoning: ReasoningLevel;
  // Needs the Max plan
  locked?: boolean;
};

export type PickerFilter = "favourites" | ProviderId;
