import { create } from "zustand";
import type {
  BillingPeriod,
  ComparedApp,
  EditorTab,
  JobId,
} from "@/types/landing";

type LandingStore = {
  isMenuOpen: boolean;
  activeJob: JobId;
  editorTab: EditorTab;
  billingPeriod: BillingPeriod;
  // Phones show one rival app at a time in the comparison table
  comparedApp: ComparedApp;
  actions: {
    menuToggled: () => void;
    menuClosed: () => void;
    // Runs when a job is scrolled to or clicked
    jobReached: (job: JobId) => void;
    editorTabPicked: (tab: EditorTab) => void;
    billingPeriodPicked: (period: BillingPeriod) => void;
    comparedAppPicked: (app: ComparedApp) => void;
  };
};

const useLandingStore = create<LandingStore>()((set) => ({
  isMenuOpen: false,
  activeJob: "chat",
  editorTab: "write",
  billingPeriod: "monthly",
  comparedApp: "chatApp",
  actions: {
    menuToggled: () => set((s) => ({ isMenuOpen: !s.isMenuOpen })),
    menuClosed: () => set({ isMenuOpen: false }),
    jobReached: (job) => set({ activeJob: job }),
    editorTabPicked: (tab) => set({ editorTab: tab }),
    billingPeriodPicked: (period) => set({ billingPeriod: period }),
    comparedAppPicked: (app) => set({ comparedApp: app }),
  },
}));

// State selectors
export const useIsLandingMenuOpen = () => useLandingStore((s) => s.isMenuOpen);
export const useActiveJob = () => useLandingStore((s) => s.activeJob);
export const useEditorTab = () => useLandingStore((s) => s.editorTab);
export const useBillingPeriod = () => useLandingStore((s) => s.billingPeriod);
export const useComparedApp = () => useLandingStore((s) => s.comparedApp);

// Actions
export const useLandingActions = () => useLandingStore((s) => s.actions);
