import { create } from "zustand";
import {
  models as allModels,
  providers as allProviders,
} from "@/components/chat/data";
import type { Model, PickerFilter, Provider } from "@/types/model";

type ModelsStore = {
  models: Model[];
  providers: Provider[];
  selectedModelId: string;
  isPickerOpen: boolean;
  pickerQuery: string;
  pickerFilter: PickerFilter;
  actions: {
    pickerOpened: () => void;
    pickerClosed: () => void;
    modelSelected: (id: string) => void;
    pickerSearched: (query: string) => void;
    pickerFilterChosen: (filter: PickerFilter) => void;
  };
};

// Store
const useModelsStore = create<ModelsStore>()((set) => ({
  models: allModels,
  providers: allProviders,
  selectedModelId: "gpt-6-luna",
  isPickerOpen: false,
  pickerQuery: "",
  pickerFilter: "favourites",
  actions: {
    // Reset search on open so the list does not jump while closing
    pickerOpened: () =>
      set({ isPickerOpen: true, pickerQuery: "", pickerFilter: "favourites" }),
    pickerClosed: () => set({ isPickerOpen: false }),
    modelSelected: (id) => set({ selectedModelId: id, isPickerOpen: false }),
    pickerSearched: (query) => set({ pickerQuery: query }),
    pickerFilterChosen: (filter) =>
      set({ pickerFilter: filter, pickerQuery: "" }),
  },
}));

// Helpers
const labelOf = (filter: PickerFilter, providers: Provider[]) =>
  filter === "favourites"
    ? "Favourites"
    : (providers.find((p) => p.id === filter)?.name ?? filter);

// State selectors
export const useProviders = () => useModelsStore((s) => s.providers);
export const useIsPickerOpen = () => useModelsStore((s) => s.isPickerOpen);
export const usePickerQuery = () => useModelsStore((s) => s.pickerQuery);

// Actions
export const useModelsActions = () => useModelsStore((s) => s.actions);

// Computed selectors
export const useModel = (id: string) =>
  useModelsStore((s) => s.models.find((m) => m.id === id));
export const useSelectedModel = () =>
  useModelsStore(
    (s) => s.models.find((m) => m.id === s.selectedModelId) ?? s.models[0],
  );
export const useIsModelSelected = (id: string) =>
  useModelsStore((s) => s.selectedModelId === id);
export const useIsPickerFilterActive = (filter: PickerFilter) =>
  useModelsStore((s) => s.pickerFilter === filter && !s.pickerQuery.trim());
export const usePickerFilterLabel = (filter: PickerFilter) =>
  useModelsStore((s) => labelOf(filter, s.providers));
export const usePickerHeading = () =>
  useModelsStore((s) =>
    s.pickerQuery.trim() ? "Results" : labelOf(s.pickerFilter, s.providers),
  );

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
