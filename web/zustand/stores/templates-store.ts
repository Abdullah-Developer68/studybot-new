import { create } from "zustand";
import type { TemplateCategory, TemplateItem } from "@/types/template";

type TemplatesStore = {
  items: TemplateItem[];
  searchQuery: string;
  categoryFilter: "all" | TemplateCategory;
  starredOnly: boolean;
  sortBy: "recent" | "popular";
  viewMode: "grid" | "list";
  isUploadOpen: boolean;
  isCreateOpen: boolean;
  isGuideOpen: boolean;
  actions: {
    templatesLoaded: (items: TemplateItem[]) => void;
    templateAdded: (item: TemplateItem) => void;
    templateUpdated: (item: TemplateItem) => void;
    templateRemoved: (id: string) => void;
    searchQueryChanged: (query: string) => void;
    categoryFilterChanged: (category: "all" | TemplateCategory) => void;
    starredOnlyChanged: (starred: boolean) => void;
    sortByChanged: (sort: "recent" | "popular") => void;
    viewModeChanged: (mode: "grid" | "list") => void;
    uploadDialogChanged: (open: boolean) => void;
    createDialogChanged: (open: boolean) => void;
    guideDialogChanged: (open: boolean) => void;
  };
};

const useTemplatesStore = create<TemplatesStore>()((set) => ({
  items: [],
  searchQuery: "",
  categoryFilter: "all",
  starredOnly: false,
  sortBy: "recent",
  viewMode: "grid",
  isUploadOpen: false,
  isCreateOpen: false,
  isGuideOpen: false,
  actions: {
    templatesLoaded: (items) => set({ items }),
    templateAdded: (item) =>
      set((s) => ({
        items: [item, ...s.items.filter((t) => t.id !== item.id)],
      })),
    templateUpdated: (item) =>
      set((s) => ({
        items: s.items.map((t) => {
          if (t.id === item.id) return item;
          if (item.isDefault) return { ...t, isDefault: false };
          return t;
        }),
      })),
    templateRemoved: (id) =>
      set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
    searchQueryChanged: (searchQuery) => set({ searchQuery }),
    categoryFilterChanged: (categoryFilter) => set({ categoryFilter }),
    starredOnlyChanged: (starredOnly) => set({ starredOnly }),
    sortByChanged: (sortBy) => set({ sortBy }),
    viewModeChanged: (viewMode) => set({ viewMode }),
    uploadDialogChanged: (isUploadOpen) => set({ isUploadOpen }),
    createDialogChanged: (isCreateOpen) => set({ isCreateOpen }),
    guideDialogChanged: (isGuideOpen) => set({ isGuideOpen }),
  },
}));

export const useTemplates = () => useTemplatesStore((s) => s.items);
export const useTemplateSearchQuery = () =>
  useTemplatesStore((s) => s.searchQuery);
export const useTemplateCategoryFilter = () =>
  useTemplatesStore((s) => s.categoryFilter);
export const useTemplateStarredOnly = () =>
  useTemplatesStore((s) => s.starredOnly);
export const useTemplateSortBy = () => useTemplatesStore((s) => s.sortBy);
export const useTemplateViewMode = () => useTemplatesStore((s) => s.viewMode);
export const useIsTemplateUploadOpen = () =>
  useTemplatesStore((s) => s.isUploadOpen);
export const useIsTemplateCreateOpen = () =>
  useTemplatesStore((s) => s.isCreateOpen);
export const useIsTemplateGuideOpen = () =>
  useTemplatesStore((s) => s.isGuideOpen);
export const useTemplatesActions = () => useTemplatesStore((s) => s.actions);
