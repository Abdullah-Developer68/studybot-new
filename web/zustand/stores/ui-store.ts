import { create } from "zustand";
import { useMediaQuery } from "@/hooks/use-media-query";

type UIStore = {
  isSidebarCollapsed: boolean;
  isSheetOpen: boolean;
  shareUrl: string | null;
  shareTitle: string | null;
  actions: {
    sidebarCollapsed: () => void;
    sidebarExpanded: () => void;
    sheetOpened: () => void;
    sheetClosed: () => void;
    shareDialogOpened: (url: string, title: string) => void;
    shareDialogClosed: () => void;
  };
};

const useUIStore = create<UIStore>()((set) => ({
  isSidebarCollapsed: false,
  isSheetOpen: false,
  shareUrl: null,
  shareTitle: null,
  actions: {
    sidebarCollapsed: () => set({ isSidebarCollapsed: true }),
    sidebarExpanded: () => set({ isSidebarCollapsed: false }),
    sheetOpened: () => set({ isSheetOpen: true }),
    sheetClosed: () => set({ isSheetOpen: false }),
    shareDialogOpened: (shareUrl, shareTitle) => set({ shareUrl, shareTitle }),
    shareDialogClosed: () => set({ shareUrl: null, shareTitle: null }),
  },
}));

export const useIsSidebarCollapsed = () =>
  useUIStore((s) => s.isSidebarCollapsed);
export const useIsSheetOpen = () => useUIStore((s) => s.isSheetOpen);
export const useShareUrl = () => useUIStore((s) => s.shareUrl);
export const useShareTitle = () => useUIStore((s) => s.shareTitle);
export const useUIActions = () => useUIStore((s) => s.actions);

export function useExpandSidebar() {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { sidebarExpanded, sheetOpened } = useUIActions();
  return isDesktop ? sidebarExpanded : sheetOpened;
}
