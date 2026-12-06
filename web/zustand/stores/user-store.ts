import { create } from "zustand";
import { user as placeholderUser } from "@/components/chat/data";
import type { User } from "@/types/user";

type UserStore = {
  user: User;
};

// Store
const useUserStore = create<UserStore>()(() => ({
  user: placeholderUser,
}));

// State selectors
export const useUser = () => useUserStore((s) => s.user);
