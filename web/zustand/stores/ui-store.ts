import { create } from "zustand";
import { useMediaQuery } from "@/hooks/use-media-query";
import type { SidebarMode } from "@/types/ui";

type UIStore = {
  // Desktop: sidebar shrinks to the icon rail
  isSidebarCollapsed: boolean;
  // Tablet and phone: full sidebar opens as a sheet
  isSheetOpen: boolean;
  sidebarMode: SidebarMode;
  actions: {
    sidebarCollapsed: () => void;
    sidebarExpanded: () => void;
    sheetOpened: () => void;
    sheetClosed: () => void;
    sidebarModeChanged: (mode: SidebarMode) => void;
  };
};

// Store
const useUIStore = create<UIStore>()((set) => ({
  isSidebarCollapsed: false,
  isSheetOpen: false,
  sidebarMode: "chat",
  actions: {
    sidebarCollapsed: () => set({ isSidebarCollapsed: true }),
    sidebarExpanded: () => set({ isSidebarCollapsed: false }),
    sheetOpened: () => set({ isSheetOpen: true }),
    sheetClosed: () => set({ isSheetOpen: false }),
    sidebarModeChanged: (mode) => set({ sidebarMode: mode }),
  },
}));

// State selectors
export const useIsSidebarCollapsed = () =>
  useUIStore((s) => s.isSidebarCollapsed);
export const useIsSheetOpen = () => useUIStore((s) => s.isSheetOpen);
export const useSidebarMode = () => useUIStore((s) => s.sidebarMode);

// Actions
export const useUIActions = () => useUIStore((s) => s.actions);

// Computed selectors
// Expands the sidebar on desktop, or opens the sheet on smaller screens
export function useExpandSidebar() {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { sidebarExpanded, sheetOpened } = useUIActions();
  return isDesktop ? sidebarExpanded : sheetOpened;
}
