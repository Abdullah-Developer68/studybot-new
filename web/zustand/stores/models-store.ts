import { create } from "zustand";
import { api } from "@/lib/api-client";
import type {
  Model,
  ModelsResponse,
  PickerFilter,
  Provider,
  ReasoningEffort,
} from "@/types/model";

type ModelsStore = {
  models: Model[];
  providers: Provider[];
  status: "loading" | "ready" | "failed";
  selectedModelId: string | null;
  reasoningByModel: Partial<Record<string, ReasoningEffort>>;
  isPickerOpen: boolean;
  pickerQuery: string;
  pickerFilter: PickerFilter;
  actions: {
    // Loads the picker from the server, which decides what is locked
    modelsRequested: () => Promise<void>;
    pickerOpened: () => void;
    pickerClosed: () => void;
    modelSelected: (id: string) => void;
    reasoningLevelSelected: (level: ReasoningEffort) => void;
    favouriteToggled: (id: string) => Promise<void>;
    pickerSearched: (query: string) => void;
    pickerFilterChosen: (filter: PickerFilter) => void;
  };
};

// Helpers
const isUsable = (models: Model[], id: string | null) =>
  models.some((m) => m.id === id && !m.locked);

const withFavourite = (models: Model[], id: string, favourite: boolean) =>
  models.map((m) => (m.id === id ? { ...m, favourite } : m));

const selectedModelOf = (s: ModelsStore) =>
  s.models.find((m) => m.id === s.selectedModelId);

// The user's pick if it is still unlocked, otherwise the model's default
const selectedEffortOf = (s: ModelsStore) => {
  const model = selectedModelOf(s);
  if (!model) return null;
  const picked = s.reasoningByModel[model.id];
  const isPickable = model.reasoningOptions.some(
    (option) => option.level === picked && !option.locked,
  );
  return picked && isPickable ? picked : model.defaultReasoningEffort;
};

const labelOf = (filter: PickerFilter, providers: Provider[]) =>
  filter === "favourites"
    ? "Favourites"
    : (providers.find((p) => p.id === filter)?.name ?? filter);

// Store
const useModelsStore = create<ModelsStore>()((set, get) => ({
  models: [],
  providers: [],
  status: "loading",
  selectedModelId: null,
  reasoningByModel: {},
  isPickerOpen: false,
  pickerQuery: "",
  pickerFilter: "favourites",
  actions: {
    modelsRequested: async () => {
      try {
        const { data } = await api.get<ModelsResponse>("/models");
        set((s) => ({
          status: "ready",
          providers: data.providers,
          models: data.models,
          // Keep the current pick unless it is gone or now locked
          selectedModelId: isUsable(data.models, s.selectedModelId)
            ? s.selectedModelId
            : data.defaultModelId,
        }));
      } catch {
        set((s) => ({ status: s.models.length > 0 ? "ready" : "failed" }));
      }
    },
    // Reset search on open so the list does not jump while closing
    pickerOpened: () => {
      set({ isPickerOpen: true, pickerQuery: "", pickerFilter: "favourites" });
      if (get().status === "failed") void get().actions.modelsRequested();
    },
    pickerClosed: () => set({ isPickerOpen: false }),
    modelSelected: (id) =>
      set((s) => (isUsable(s.models, id) ? { selectedModelId: id } : s)),
    reasoningLevelSelected: (level) =>
      set((s) => {
        const model = selectedModelOf(s);
        const option = model?.reasoningOptions.find((o) => o.level === level);
        if (!model || !option || option.locked) return s;
        return {
          reasoningByModel: { ...s.reasoningByModel, [model.id]: level },
          isPickerOpen: false,
        };
      }),
    favouriteToggled: async (id) => {
      const model = get().models.find((m) => m.id === id);
      if (!model || model.locked) return;
      const favourite = !model.favourite;
      // Show the change at once and undo it if the server refuses
      set((s) => ({ models: withFavourite(s.models, id, favourite) }));
      try {
        await api.post("/models/favourites", { modelId: id, favourite });
      } catch {
        set((s) => ({ models: withFavourite(s.models, id, !favourite) }));
      }
    },
    pickerSearched: (query) => set({ pickerQuery: query }),
    pickerFilterChosen: (filter) =>
      set({ pickerFilter: filter, pickerQuery: "" }),
  },
}));

// State selectors
export const useProviders = () => useModelsStore((s) => s.providers);
export const useModelsStatus = () => useModelsStore((s) => s.status);
export const useIsPickerOpen = () => useModelsStore((s) => s.isPickerOpen);
export const usePickerQuery = () => useModelsStore((s) => s.pickerQuery);

// Actions
export const useModelsActions = () => useModelsStore((s) => s.actions);

// Computed selectors
export const useModel = (id: string) =>
  useModelsStore((s) => s.models.find((m) => m.id === id));
export const useSelectedModel = () => useModelsStore(selectedModelOf);
export const useSelectedReasoningLevel = () => useModelsStore(selectedEffortOf);
export const useIsModelSelected = (id: string) =>
  useModelsStore((s) => s.selectedModelId === id);
export const useIsPickerFilterActive = (filter: PickerFilter) =>
  useModelsStore((s) => s.pickerFilter === filter && !s.pickerQuery.trim());
export const usePickerFilterLabel = (filter: PickerFilter) =>
  useModelsStore((s) => labelOf(filter, s.providers));

// Returns models matching the search, or the active filter
export function useVisibleModels() {
  const models = useModelsStore((s) => s.models);
  const query = usePickerQuery();
  const filter = useModelsStore((s) => s.pickerFilter);
  const q = query.trim().toLowerCase();
  return models.filter((m) => {
    if (q) return m.name.toLowerCase().includes(q);
    return filter === "favourites" ? m.favourite : m.provider === filter;
  });
}

// Read by the chat store when a message is sent
export const getSelectedModel = () => {
  const s = useModelsStore.getState();
  return {
    modelId: s.selectedModelId,
    reasoningEffort: selectedEffortOf(s),
    modelsRequested: s.actions.modelsRequested,
  };
};
