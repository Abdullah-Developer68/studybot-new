export type ProviderId =
  | "nvidia"
  | "openrouter"
  | "liquid"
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

export type Capability = "images" | "reasoning" | "web";

// Non-text inputs an OpenRouter model accepts (from its input_modalities)
export type ModelInput = "image" | "file" | "audio" | "video";

export type Model = {
  id: string;
  name: string;
  provider: ProviderId;
  description: string;
  // 1 = fewest credits, 3 = most
  cost: 1 | 2 | 3;
  favourite: boolean;
  capabilities: Capability[];
  // Needs the Max plan
  locked?: boolean;
};

export type PickerFilter = "favourites" | "all" | ProviderId;
