import { create } from "zustand";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { api } from "@/lib/api-client";
import type { Thread } from "@/types/chat";

type ThreadGroup = {
  label: string;
  threads: Thread[];
};

type ThreadsStore = {
  threads: Thread[];
  // When the list was loaded. Groups like "Today" are worked out from this,
  // because pages are prerendered and can not read the clock.
  loadedAt: Date | null;
  status: "loading" | "ready" | "failed";
  searchQuery: string;
  actions: {
    threadsRequested: () => Promise<void>;
    searchQueryChanged: (query: string) => void;
  };
};

// Store
const useThreadsStore = create<ThreadsStore>()((set) => ({
  threads: [],
  loadedAt: null,
  status: "loading",
  searchQuery: "",
  actions: {
    threadsRequested: async () => {
      try {
        const { data } = await api.get<Thread[]>("/chats");
        set({ threads: data, loadedAt: new Date(), status: "ready" });
      } catch {
        set((s) => ({ status: s.threads.length > 0 ? "ready" : "failed" }));
      }
    },
    searchQueryChanged: (query) => set({ searchQuery: query }),
  },
}));

// Helpers
const titleOf = (threads: Thread[], id: string | null) =>
  threads.find((t) => t.id === id)?.title;

// Today, Previous 7 days, then one group per month
function groupLabel(updatedAt: string, now: Date) {
  const date = new Date(updatedAt);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (date >= today) return "Today";
  const weekAgo = new Date(today);
  weekAgo.setDate(today.getDate() - 7);
  if (date >= weekAgo) return "Previous 7 days";
  return date.toLocaleDateString("en", {
    month: "long",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

// Threads arrive newest first, so the groups come out in order too
function groupThreads(threads: Thread[], now: Date): ThreadGroup[] {
  const groups = new Map<string, Thread[]>();
  for (const thread of threads) {
    const label = groupLabel(thread.updatedAt, now);
    groups.set(label, [...(groups.get(label) ?? []), thread]);
  }
  return [...groups].map(([label, items]) => ({ label, threads: items }));
}

// State selectors
export const useThreadSearchQuery = () => useThreadsStore((s) => s.searchQuery);
export const useThreadsStatus = () => useThreadsStore((s) => s.status);

// Actions
export const useThreadsActions = () => useThreadsStore((s) => s.actions);

// Used by the chat store once a message has been saved
export const refreshThreads = () =>
  useThreadsStore.getState().actions.threadsRequested();

// Computed selectors
export const useThreadTitle = (id: string) =>
  useThreadsStore((s) => titleOf(s.threads, id));

// The open chat comes from the URL, so these combine it with the store
export const useIsThreadActive = (id: string) => useActiveChatId() === id;
export function useActiveThreadTitle() {
  const activeChatId = useActiveChatId();
  return useThreadsStore((s) => titleOf(s.threads, activeChatId));
}
export const useHasThreads = () => useThreadsStore((s) => s.threads.length > 0);

// Filters chats by search, then groups them by day
export function useVisibleThreadGroups() {
  const threads = useThreadsStore((s) => s.threads);
  const loadedAt = useThreadsStore((s) => s.loadedAt);
  const q = useThreadSearchQuery().trim().toLowerCase();
  if (!loadedAt) return [];
  const matches = threads.filter((t) => t.title.toLowerCase().includes(q));
  return groupThreads(matches, loadedAt);
}
