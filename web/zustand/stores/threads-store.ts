import { create } from "zustand";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { threadGroups } from "@/components/chat/data";
import type { ThreadGroup } from "@/types/chat";

type ThreadsStore = {
  groups: ThreadGroup[];
  searchQuery: string;
  actions: {
    searchQueryChanged: (query: string) => void;
  };
};

// Store
const useThreadsStore = create<ThreadsStore>()((set) => ({
  groups: threadGroups,
  searchQuery: "",
  actions: {
    searchQueryChanged: (query) => set({ searchQuery: query }),
  },
}));

// Helpers
const titleOf = (groups: ThreadGroup[], id: string | null) =>
  id === null
    ? undefined
    : groups.flatMap((g) => g.threads).find((t) => t.id === id)?.title;

// State selectors
export const useThreadSearchQuery = () => useThreadsStore((s) => s.searchQuery);

// Actions
export const useThreadsActions = () => useThreadsStore((s) => s.actions);

// Computed selectors
export const useThreadTitle = (id: string) =>
  useThreadsStore((s) => titleOf(s.groups, id));

// The open chat comes from the URL, so these combine it with the store
export const useIsThreadActive = (id: string) => useActiveChatId() === id;
export function useActiveThreadTitle() {
  const activeChatId = useActiveChatId();
  return useThreadsStore((s) => titleOf(s.groups, activeChatId));
}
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
