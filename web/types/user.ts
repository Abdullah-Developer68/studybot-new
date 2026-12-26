import type { PlanTier } from "./plan";

export type User = {
  name: string;
  email: string;
  plan: PlanTier;
};
