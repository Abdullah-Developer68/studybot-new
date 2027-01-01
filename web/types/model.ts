// Providers come from GET /api/models, so any id is possible here
export type ProviderId = string;

export type Provider = {
  id: ProviderId;
  name: string;
};

export type ReasoningEffort =
  "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export type ReasoningOption = {
  level: ReasoningEffort;
  locked: boolean;
};

export type Model = {
  id: string;
  name: string;
  provider: ProviderId;
  favourite: boolean;
  // Needs a higher plan
  locked: boolean;
  isDefault: boolean;
  // Lowest effort first; empty when the model has no levels
  reasoningOptions: ReasoningOption[];
  defaultReasoningEffort: ReasoningEffort | null;
  reasoningMandatory: boolean;
};

// Reply of GET /api/models
export type ModelsResponse = {
  providers: Provider[];
  models: Model[];
  defaultModelId: string | null;
};

export type PickerFilter = "favourites" | ProviderId;
