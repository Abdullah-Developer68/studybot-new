import { create } from "zustand";
import type { User } from "@/types/user";

type UserStore = {
  // Null until the session has loaded
  user: User | null;
  actions: {
    sessionLoaded: (user: User) => void;
    signedOut: () => void;
  };
};

// Store
const useUserStore = create<UserStore>()((set) => ({
  user: null,
  actions: {
    sessionLoaded: (user) => set({ user }),
    signedOut: () => set({ user: null }),
  },
}));

// Helpers
const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0]];
  return letters.map((word) => word?.[0]?.toUpperCase() ?? "").join("");
};

// State selectors
export const useUserName = () => useUserStore((s) => s.user?.name);
export const useUserEmail = () => useUserStore((s) => s.user?.email);

// Actions
export const useUserActions = () => useUserStore((s) => s.actions);

// Computed selectors
export const useFirstName = () =>
  useUserStore((s) => s.user?.name.trim().split(/\s+/)[0]);
export const useUserInitials = () =>
  useUserStore((s) => (s.user ? initialsOf(s.user.name) : ""));
export const usePlanLabel = () =>
  useUserStore((s) =>
    s.user ? s.user.plan[0].toUpperCase() + s.user.plan.slice(1) : "",
  );
