export type PlanTier = "free" | "pro" | "max";
export type BillingInterval = "month" | "year";

export type UserSettingsData = {
  theme: "light" | "dark" | "system";
  compactSidebar: boolean;
  defaultModelId: string | null;
  defaultTemplateId: string | null;
  humanizerDefaults: {
    tone: string;
    strength: "quality" | "balanced" | "more_human";
    keepCitations: boolean;
  };
  exportDefaults: {
    defaultFormat: "docx" | "pdf";
    includePageNumbers: boolean;
  };
  notifications: {
    scanComplete: boolean;
    creditAlerts: boolean;
    productUpdates: boolean;
  };
  privacy: {
    zeroDataRetention: boolean;
    noTraining: boolean;
    saveHistory: boolean;
  };
};

export type User = {
  id: string;
  name: string;
  firstName: string;
  email: string;
  emailVerified: boolean;
  image?: string | null;
  initials: string;
  plan: string;
  planTier: PlanTier;
  billingInterval: BillingInterval;
  creditsUsed: number;
  creditsLimit: number;
  creditsBalance: number;
};
