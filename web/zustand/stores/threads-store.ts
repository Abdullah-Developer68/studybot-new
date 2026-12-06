import { create } from "zustand";
import { threadGroups } from "@/components/chat/data";
import type { ThreadGroup } from "@/types/chat";

type ThreadsStore = {
  groups: ThreadGroup[];
  // null when on the new-chat screen
  activeThreadId: string | null;
  searchQuery: string;
  actions: {
    threadSelected: (id: string) => void;
    newChatStarted: () => void;
    searchQueryChanged: (query: string) => void;
  };
};

// Store
const useThreadsStore = create<ThreadsStore>()((set) => ({
  groups: threadGroups,
  activeThreadId: "t1",
  searchQuery: "",
  actions: {
    threadSelected: (id) => set({ activeThreadId: id }),
    newChatStarted: () => set({ activeThreadId: null }),
    searchQueryChanged: (query) => set({ searchQuery: query }),
  },
}));

// Helpers
const titleOf = (groups: ThreadGroup[], id: string | null) =>
  id === null
    ? undefined
    : groups.flatMap((g) => g.threads).find((t) => t.id === id)?.title;

// State selectors
export const useActiveThreadId = () => useThreadsStore((s) => s.activeThreadId);
export const useThreadSearchQuery = () => useThreadsStore((s) => s.searchQuery);

// Actions
export const useThreadsActions = () => useThreadsStore((s) => s.actions);

// Computed selectors
export const useIsThreadActive = (id: string) =>
  useThreadsStore((s) => s.activeThreadId === id);
export const useThreadTitle = (id: string) =>
  useThreadsStore((s) => titleOf(s.groups, id));
export const useActiveThreadTitle = () =>
  useThreadsStore((s) => titleOf(s.groups, s.activeThreadId));
export const useHasThreads = () =>
  useThreadsStore((s) => s.groups.some((g) => g.threads.length > 0));

// Filters thread groups by search and drops empty ones
export function useVisibleThreadGroups() {
  const groups = useThreadsStore((s) => s.groups);
  const query = useThreadSearchQuery();
  const q = query.trim().toLowerCase();
  return groups
    .map((group) => ({
      ...group,
      threads: group.threads.filter((t) => t.title.toLowerCase().includes(q)),
    }))
    .filter((group) => group.threads.length > 0);
}
