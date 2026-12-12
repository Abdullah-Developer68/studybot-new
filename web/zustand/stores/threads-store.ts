import { create } from "zustand";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import type { Thread, ThreadGroup } from "@/types/chat";

type ThreadsStore = {
  threads: Thread[];
  searchQuery: string;
  actions: {
    threadsLoaded: (threads: Thread[]) => void;
    threadCreated: (thread: Thread) => void;
    threadUpdated: (thread: Thread) => void;
    threadDeleted: (id: string) => void;
    searchQueryChanged: (query: string) => void;
  };
};

// Group flat threads by pinned state and recency
function groupThreads(threads: Thread[]): ThreadGroup[] {
  const pinned: Thread[] = [];
  const today: Thread[] = [];
  const lastWeek: Thread[] = [];
  const older: Thread[] = [];

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  for (const t of threads) {
    if (t.pinnedAt) {
      pinned.push(t);
      continue;
    }
    const ts = t.updatedAt ? new Date(t.updatedAt).getTime() : now;
    const age = now - ts;
    if (age < dayMs) today.push(t);
    else if (age < 7 * dayMs) lastWeek.push(t);
    else older.push(t);
  }

  const groups: ThreadGroup[] = [];
  if (pinned.length > 0) groups.push({ label: "Pinned", threads: pinned });
  if (today.length > 0) groups.push({ label: "Today", threads: today });
  if (lastWeek.length > 0)
    groups.push({ label: "Previous 7 days", threads: lastWeek });
  if (older.length > 0) groups.push({ label: "Older", threads: older });
  return groups;
}

const useThreadsStore = create<ThreadsStore>()((set) => ({
  threads: [],
  searchQuery: "",
  actions: {
    threadsLoaded: (threads) => set({ threads }),
    threadCreated: (thread) =>
      set((s) => ({
        threads: [thread, ...s.threads.filter((t) => t.id !== thread.id)],
      })),
    threadUpdated: (thread) =>
      set((s) => ({
        threads: s.threads.map((t) =>
          t.id === thread.id ? { ...t, ...thread } : t,
        ),
      })),
    threadDeleted: (id) =>
      set((s) => ({ threads: s.threads.filter((t) => t.id !== id) })),
    searchQueryChanged: (query) => set({ searchQuery: query }),
  },
}));

export const useThreadSearchQuery = () => useThreadsStore((s) => s.searchQuery);
export const useThreadsActions = () => useThreadsStore((s) => s.actions);

export const useThread = (id: string) =>
  useThreadsStore((s) => s.threads.find((t) => t.id === id));

export const useThreadTitle = (id: string) =>
  useThreadsStore((s) => s.threads.find((t) => t.id === id)?.title);

export const useIsThreadActive = (id: string) => useActiveChatId() === id;

export function useActiveThreadTitle() {
  const activeChatId = useActiveChatId();
  return useThreadsStore((s) =>
    activeChatId
      ? s.threads.find((t) => t.id === activeChatId)?.title
      : undefined,
  );
}

export const useHasThreads = () => useThreadsStore((s) => s.threads.length > 0);

export function useVisibleThreadGroups() {
  const threads = useThreadsStore((s) => s.threads);
  const query = useThreadSearchQuery();
  const q = query.trim().toLowerCase();
  const filtered = q
    ? threads.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.course?.toLowerCase().includes(q) ?? false),
      )
    : threads;
  return groupThreads(filtered);
}
