import { create } from "zustand";
import type {
  AiScanResult,
  AssignmentDetail,
  AssignmentDoc,
  AssignmentStatus,
  AssignmentSummary,
} from "@/types/assignment";

type SaveState = "saved" | "saving" | "unsaved" | "error";
type EditorPanel = null | "scan" | "humanize";

type AssignmentsStore = {
  items: AssignmentSummary[];
  active: AssignmentDetail | null;
  searchQuery: string;
  statusFilter: "all" | AssignmentStatus;
  courseFilter: string;
  sortBy: "updated" | "title" | "ai_score";
  saveState: SaveState;
  rightPanel: EditorPanel;
  isAiFloatOpen: boolean;
  selectedBlockId: string | null;
  ignoredBlockIds: string[];
  isScanning: boolean;
  isHumanizing: boolean;
  isAiEditing: boolean;
  lastHumanizeEngine: string | null;
  // Incremented when Humanizer or AI Edit replaces doc externally so Tiptap syncs
  externalDocVersion: number;
  undoStack: AssignmentDoc[];
  redoStack: AssignmentDoc[];
  actions: {
    assignmentsLoaded: (items: AssignmentSummary[]) => void;
    assignmentAdded: (item: AssignmentSummary) => void;
    assignmentRemoved: (id: string) => void;
    assignmentSummaryUpdated: (
      id: string,
      patch: Partial<AssignmentSummary>,
    ) => void;
    activeAssignmentLoaded: (detail: AssignmentDetail) => void;
    activeAssignmentCleared: () => void;
    docChanged: (doc: AssignmentDoc, pushUndo?: boolean) => void;
    titleChanged: (title: string) => void;
    courseChanged: (course: string) => void;
    statusChanged: (status: AssignmentStatus) => void;
    undoPerformed: () => void;
    redoPerformed: () => void;
    saveStateChanged: (state: SaveState) => void;
    panelOpened: (panel: EditorPanel) => void;
    aiFloatToggled: (open?: boolean) => void;
    blockSelected: (blockId: string | null) => void;
    paragraphIgnoredToggled: (blockId: string) => void;
    scanStarted: () => void;
    scanCompleted: (scan: AiScanResult) => void;
    scanFailed: () => void;
    humanizeStarted: () => void;
    humanizeCompleted: (doc: AssignmentDoc, engine: string) => void;
    humanizeFailed: () => void;
    aiEditStarted: () => void;
    aiEditCompleted: (doc: AssignmentDoc) => void;
    aiEditFailed: () => void;
    searchQueryChanged: (query: string) => void;
    statusFilterChanged: (status: "all" | AssignmentStatus) => void;
    courseFilterChanged: (course: string) => void;
    sortByChanged: (sort: "updated" | "title" | "ai_score") => void;
  };
};

function countWords(doc: AssignmentDoc) {
  let n = 0;
  for (const b of doc.blocks) {
    if (b.text.trim()) n += b.text.trim().split(/\s+/).length;
  }
  return n;
}

const useAssignmentsStore = create<AssignmentsStore>()((set) => ({
  items: [],
  active: null,
  searchQuery: "",
  statusFilter: "all",
  courseFilter: "all",
  sortBy: "updated",
  saveState: "saved",
  rightPanel: null,
  isAiFloatOpen: false,
  selectedBlockId: null,
  ignoredBlockIds: [],
  isScanning: false,
  isHumanizing: false,
  isAiEditing: false,
  lastHumanizeEngine: null,
  externalDocVersion: 0,
  undoStack: [],
  redoStack: [],
  actions: {
    assignmentsLoaded: (items) => set({ items }),
    assignmentAdded: (item) =>
      set((s) => ({
        items: [item, ...s.items.filter((x) => x.id !== item.id)],
      })),
    assignmentRemoved: (id) =>
      set((s) => ({
        items: s.items.filter((x) => x.id !== id),
        active: s.active?.id === id ? null : s.active,
      })),
    assignmentSummaryUpdated: (id, patch) =>
      set((s) => ({
        items: s.items.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        active: s.active?.id === id ? { ...s.active, ...patch } : s.active,
      })),
    activeAssignmentLoaded: (detail) =>
      set({
        active: detail,
        saveState: "saved",
        ignoredBlockIds: [],
        externalDocVersion: 0,
        undoStack: [],
        redoStack: [],
        selectedBlockId:
          detail.doc.blocks[1]?.id ?? detail.doc.blocks[0]?.id ?? null,
      }),
    activeAssignmentCleared: () =>
      set({
        active: null,
        rightPanel: null,
        isAiFloatOpen: false,
        selectedBlockId: null,
        ignoredBlockIds: [],
        externalDocVersion: 0,
        undoStack: [],
        redoStack: [],
      }),
    docChanged: (doc, pushUndo = true) =>
      set((s) => {
        if (!s.active) return s;
        const wordCount = countWords(doc);
        const undoStack = pushUndo
          ? [...s.undoStack.slice(-24), s.active.doc]
          : s.undoStack;
        return {
          active: { ...s.active, doc, wordCount },
          items: s.items.map((item) =>
            item.id === s.active!.id
              ? { ...item, wordCount, updatedAt: new Date().toISOString() }
              : item,
          ),
          saveState: "unsaved",
          undoStack,
          redoStack: pushUndo ? [] : s.redoStack,
        };
      }),
    titleChanged: (title) =>
      set((s) =>
        s.active
          ? {
              active: { ...s.active, title },
              items: s.items.map((item) =>
                item.id === s.active!.id ? { ...item, title } : item,
              ),
              saveState: "unsaved",
            }
          : s,
      ),
    courseChanged: (course) =>
      set((s) =>
        s.active
          ? {
              active: { ...s.active, course },
              items: s.items.map((item) =>
                item.id === s.active!.id ? { ...item, course } : item,
              ),
              saveState: "unsaved",
            }
          : s,
      ),
    statusChanged: (status) =>
      set((s) =>
        s.active
          ? {
              active: { ...s.active, status },
              items: s.items.map((item) =>
                item.id === s.active!.id ? { ...item, status } : item,
              ),
              saveState: "unsaved",
            }
          : s,
      ),
    undoPerformed: () =>
      set((s) => {
        if (!s.active || s.undoStack.length === 0) return s;
        const previous = s.undoStack[s.undoStack.length - 1];
        return {
          active: {
            ...s.active,
            doc: previous,
            wordCount: countWords(previous),
          },
          undoStack: s.undoStack.slice(0, -1),
          redoStack: [...s.redoStack, s.active.doc],
          saveState: "unsaved",
        };
      }),
    redoPerformed: () =>
      set((s) => {
        if (!s.active || s.redoStack.length === 0) return s;
        const next = s.redoStack[s.redoStack.length - 1];
        return {
          active: { ...s.active, doc: next, wordCount: countWords(next) },
          undoStack: [...s.undoStack, s.active.doc],
          redoStack: s.redoStack.slice(0, -1),
          saveState: "unsaved",
        };
      }),
    saveStateChanged: (saveState) => set({ saveState }),
    panelOpened: (rightPanel) => set({ rightPanel }),
    aiFloatToggled: (open) =>
      set((s) => ({
        isAiFloatOpen: open !== undefined ? open : !s.isAiFloatOpen,
      })),
    blockSelected: (selectedBlockId) => set({ selectedBlockId }),
    paragraphIgnoredToggled: (blockId) =>
      set((s) => ({
        ignoredBlockIds: s.ignoredBlockIds.includes(blockId)
          ? s.ignoredBlockIds.filter((id) => id !== blockId)
          : [...s.ignoredBlockIds, blockId],
      })),
    scanStarted: () => set({ isScanning: true, rightPanel: "scan" }),
    scanCompleted: (scan) =>
      set((s) =>
        s.active
          ? {
              isScanning: false,
              rightPanel: "scan",
              active: {
                ...s.active,
                aiScore: Math.round(scan.aiPct),
                latestScan: scan,
              },
              items: s.items.map((item) =>
                item.id === s.active!.id
                  ? { ...item, aiScore: Math.round(scan.aiPct) }
                  : item,
              ),
            }
          : { isScanning: false },
      ),
    scanFailed: () => set({ isScanning: false }),
    humanizeStarted: () => set({ isHumanizing: true }),
    humanizeCompleted: (doc, engine) =>
      set((s) =>
        s.active
          ? {
              isHumanizing: false,
              lastHumanizeEngine: engine,
              externalDocVersion: s.externalDocVersion + 1,
              undoStack: [...s.undoStack.slice(-24), s.active.doc],
              active: {
                ...s.active,
                doc,
                wordCount: countWords(doc),
              },
              saveState: "saved",
            }
          : { isHumanizing: false },
      ),
    humanizeFailed: () => set({ isHumanizing: false }),
    aiEditStarted: () => set({ isAiEditing: true }),
    aiEditCompleted: (doc) =>
      set((s) =>
        s.active
          ? {
              isAiEditing: false,
              isAiFloatOpen: false,
              externalDocVersion: s.externalDocVersion + 1,
              undoStack: [...s.undoStack.slice(-24), s.active.doc],
              active: {
                ...s.active,
                doc,
                wordCount: countWords(doc),
              },
              saveState: "saved",
            }
          : { isAiEditing: false },
      ),
    aiEditFailed: () => set({ isAiEditing: false }),
    searchQueryChanged: (searchQuery) => set({ searchQuery }),
    statusFilterChanged: (statusFilter) => set({ statusFilter }),
    courseFilterChanged: (courseFilter) => set({ courseFilter }),
    sortByChanged: (sortBy) => set({ sortBy }),
  },
}));

export const useAssignments = () => useAssignmentsStore((s) => s.items);
export const useActiveAssignment = () => useAssignmentsStore((s) => s.active);
export const useAssignmentSearchQuery = () =>
  useAssignmentsStore((s) => s.searchQuery);
export const useAssignmentStatusFilter = () =>
  useAssignmentsStore((s) => s.statusFilter);
export const useAssignmentCourseFilter = () =>
  useAssignmentsStore((s) => s.courseFilter);
export const useAssignmentSortBy = () => useAssignmentsStore((s) => s.sortBy);
export const useAssignmentSaveState = () =>
  useAssignmentsStore((s) => s.saveState);
export const useEditorRightPanel = () =>
  useAssignmentsStore((s) => s.rightPanel);
export const useIsAiFloatOpen = () =>
  useAssignmentsStore((s) => s.isAiFloatOpen);
export const useSelectedBlockId = () =>
  useAssignmentsStore((s) => s.selectedBlockId);
export const useIgnoredBlockIds = () =>
  useAssignmentsStore((s) => s.ignoredBlockIds);
export const useIsScanning = () => useAssignmentsStore((s) => s.isScanning);
export const useIsHumanizing = () => useAssignmentsStore((s) => s.isHumanizing);
export const useIsAiEditing = () => useAssignmentsStore((s) => s.isAiEditing);
export const useLastHumanizeEngine = () =>
  useAssignmentsStore((s) => s.lastHumanizeEngine);
export const useExternalDocVersion = () =>
  useAssignmentsStore((s) => s.externalDocVersion);
export const useCanUndo = () =>
  useAssignmentsStore((s) => s.undoStack.length > 0);
export const useCanRedo = () =>
  useAssignmentsStore((s) => s.redoStack.length > 0);
export const useAssignmentsActions = () =>
  useAssignmentsStore((s) => s.actions);
