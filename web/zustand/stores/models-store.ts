import { create } from "zustand";
import {
  DEFAULT_FREE_MODEL_ID,
  PROVIDER_NAMES,
  models as fallbackModels,
  providers as fallbackProviders,
} from "@/components/chat/data";
import type { Model, PickerFilter, Provider, ProviderId } from "@/types/model";

type ModelsStore = {
  models: Model[];
  providers: Provider[];
  selectedModelId: string;
  isPickerOpen: boolean;
  pickerQuery: string;
  pickerFilter: PickerFilter;
  actions: {
    modelsLoaded: (models: Model[], defaultModelId?: string | null) => void;
    pickerOpened: () => void;
    pickerClosed: () => void;
    modelSelected: (id: string) => void;
    modelFavouriteToggled: (id: string, favourite: boolean) => void;
    pickerSearched: (query: string) => void;
    pickerFilterChosen: (filter: PickerFilter) => void;
  };
};

function deriveProviders(models: Model[]): Provider[] {
  const seen = new Set<ProviderId>();
  const list: Provider[] = [];
  for (const m of models) {
    if (seen.has(m.provider)) continue;
    seen.add(m.provider);
    list.push({
      id: m.provider,
      name: PROVIDER_NAMES[m.provider] ?? m.provider,
    });
  }
  return list.length > 0 ? list : fallbackProviders;
}

function pickSelectedModelId(
  models: Model[],
  preferredId: string | null | undefined,
  currentId: string,
) {
  const isUsable = (id: string | null | undefined) =>
    Boolean(id && models.some((m) => m.id === id && !m.locked));

  if (isUsable(preferredId)) return preferredId!;
  if (isUsable(currentId)) return currentId;
  return (
    models.find((m) => m.favourite && !m.locked)?.id ??
    models.find((m) => !m.locked)?.id ??
    models[0]?.id ??
    DEFAULT_FREE_MODEL_ID
  );
}

const useModelsStore = create<ModelsStore>()((set) => ({
  models: fallbackModels,
  providers: fallbackProviders,
  selectedModelId: DEFAULT_FREE_MODEL_ID,
  isPickerOpen: false,
  pickerQuery: "",
  pickerFilter: "favourites",
  actions: {
    modelsLoaded: (models, defaultModelId) =>
      set((s) => {
        const nextModels = models.length > 0 ? models : s.models;
        return {
          models: nextModels,
          providers: deriveProviders(nextModels),
          selectedModelId: pickSelectedModelId(
            nextModels,
            defaultModelId,
            s.selectedModelId,
          ),
        };
      }),
    pickerOpened: () =>
      set((s) => ({
        isPickerOpen: true,
        pickerQuery: "",
        pickerFilter: s.models.some((m) => m.favourite) ? "favourites" : "all",
      })),
    pickerClosed: () => set({ isPickerOpen: false }),
    modelSelected: (id) => set({ selectedModelId: id, isPickerOpen: false }),
    modelFavouriteToggled: (id, favourite) =>
      set((s) => ({
        models: s.models.map((m) => (m.id === id ? { ...m, favourite } : m)),
      })),
    pickerSearched: (query) => set({ pickerQuery: query }),
    pickerFilterChosen: (filter) =>
      set({ pickerFilter: filter, pickerQuery: "" }),
  },
}));

const labelOf = (filter: PickerFilter, providers: Provider[]) => {
  if (filter === "favourites") return "Favourites";
  if (filter === "all") return "All models";
  return providers.find((p) => p.id === filter)?.name ?? filter;
};

export const useModels = () => useModelsStore((s) => s.models);
export const useProviders = () => useModelsStore((s) => s.providers);
export const useIsPickerOpen = () => useModelsStore((s) => s.isPickerOpen);
export const usePickerQuery = () => useModelsStore((s) => s.pickerQuery);
export const usePickerFilter = () => useModelsStore((s) => s.pickerFilter);
export const useModelsActions = () => useModelsStore((s) => s.actions);

export const useModel = (id: string) =>
  useModelsStore((s) => s.models.find((m) => m.id === id));

export const useSelectedModel = () =>
  useModelsStore(
    (s) =>
      s.models.find((m) => m.id === s.selectedModelId) ??
      s.models[0] ??
      fallbackModels[0],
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

export function useVisibleModels() {
  const models = useModelsStore((s) => s.models);
  const query = usePickerQuery();
  const filter = useModelsStore((s) => s.pickerFilter);
  const q = query.trim().toLowerCase();
  return models.filter((m) => {
    if (q) {
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      );
    }
    if (filter === "all") return true;
    return filter === "favourites" ? m.favourite : m.provider === filter;
  });
}
