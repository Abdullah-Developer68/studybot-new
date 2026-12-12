import { create } from "zustand";
import { DEFAULT_FREE_MODEL_ID } from "@/components/chat/data";
import type {
  BillingInterval,
  PlanTier,
  User,
  UserSettingsData,
} from "@/types/user";

const fallbackUser: User = {
  id: "",
  name: "Student",
  firstName: "Student",
  email: "",
  emailVerified: false,
  initials: "ST",
  plan: "Pro",
  planTier: "pro",
  billingInterval: "year",
  creditsUsed: 0,
  creditsLimit: 2000,
  creditsBalance: 2000,
};

const fallbackSettings: UserSettingsData = {
  theme: "system",
  compactSidebar: false,
  defaultModelId: DEFAULT_FREE_MODEL_ID,
  defaultTemplateId: null,
  humanizerDefaults: {
    tone: "university",
    strength: "balanced",
    keepCitations: true,
  },
  exportDefaults: {
    defaultFormat: "docx",
    includePageNumbers: true,
  },
  notifications: {
    scanComplete: true,
    creditAlerts: true,
    productUpdates: false,
  },
  privacy: {
    zeroDataRetention: true,
    noTraining: true,
    saveHistory: true,
  },
};

type UserStore = {
  user: User;
  settings: UserSettingsData;
  hydrated: boolean;
  actions: {
    workspaceHydrated: (user: User, settings: UserSettingsData) => void;
    profileUpdated: (name: string) => void;
    settingsUpdated: (patch: Partial<UserSettingsData>) => void;
    planChanged: (
      planTier: PlanTier,
      billingInterval: BillingInterval,
      creditsLimit: number,
    ) => void;
    creditsSpent: (amount: number) => void;
    signedOut: () => void;
  };
};

const PLAN_LABELS: Record<PlanTier, string> = {
  free: "Free",
  pro: "Pro",
  max: "Max",
};

function makeInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const useUserStore = create<UserStore>()((set) => ({
  user: fallbackUser,
  settings: fallbackSettings,
  hydrated: false,
  actions: {
    workspaceHydrated: (user, settings) =>
      set({ user, settings, hydrated: true }),
    profileUpdated: (name) =>
      set((s) => ({
        user: {
          ...s.user,
          name,
          firstName: name.split(/\s+/)[0] || name,
          initials: makeInitials(name),
        },
      })),
    settingsUpdated: (patch) =>
      set((s) => ({ settings: { ...s.settings, ...patch } })),
    planChanged: (planTier, billingInterval, creditsLimit) =>
      set((s) => ({
        user: {
          ...s.user,
          planTier,
          billingInterval,
          plan: PLAN_LABELS[planTier],
          creditsLimit,
          creditsBalance: s.user.creditsBalance + creditsLimit,
        },
      })),
    creditsSpent: (amount) =>
      set((s) => ({
        user: {
          ...s.user,
          creditsUsed: s.user.creditsUsed + amount,
          creditsBalance: Math.max(0, s.user.creditsBalance - amount),
        },
      })),
    signedOut: () =>
      set({ user: fallbackUser, settings: fallbackSettings, hydrated: false }),
  },
}));

export const useUser = () => useUserStore((s) => s.user);
export const useUserSettings = () => useUserStore((s) => s.settings);
export const useIsWorkspaceHydrated = () => useUserStore((s) => s.hydrated);
export const useUserActions = () => useUserStore((s) => s.actions);
