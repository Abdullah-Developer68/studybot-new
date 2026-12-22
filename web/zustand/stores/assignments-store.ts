import { create } from "zustand";
import { countDocWords } from "@/lib/word-count";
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
  isPreviewOpen: boolean;
  isApplyingTemplate: boolean;
  isHeaderFooterOpen: boolean;
  // Something that went wrong with the open assignment
  error: string | null;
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
    docChanged: (doc: AssignmentDoc) => void;
    titleChanged: (title: string) => void;
    courseChanged: (course: string) => void;
    statusChanged: (status: AssignmentStatus) => void;
    saveStateChanged: (state: SaveState) => void;
    saveCompleted: (saved: AssignmentDetail) => void;
    templateChangeStarted: () => void;
    templateChangeFailed: (error: string) => void;
    templateApplied: (detail: AssignmentDetail) => void;
    problemShown: (error: string | null) => void;
    headerFooterToggled: (open: boolean) => void;
    fieldValuesSaved: (values: Record<string, string>) => void;
    previewToggled: (open: boolean) => void;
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
  isPreviewOpen: false,
  isApplyingTemplate: false,
  isHeaderFooterOpen: false,
  error: null,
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
        isPreviewOpen: false,
        isApplyingTemplate: false,
        isHeaderFooterOpen: false,
        error: null,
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
        isPreviewOpen: false,
        isApplyingTemplate: false,
        isHeaderFooterOpen: false,
        error: null,
      }),
    docChanged: (doc) =>
      set((s) => {
        if (!s.active) return s;
        const wordCount = countDocWords(doc);
        return {
          active: { ...s.active, doc, wordCount },
          items: s.items.map((item) =>
            item.id === s.active!.id
              ? { ...item, wordCount, updatedAt: new Date().toISOString() }
              : item,
          ),
          saveState: "unsaved",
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
    saveStateChanged: (saveState) => set({ saveState }),
    // Typing goes on while a save is on its way; those changes still need one
    saveCompleted: (saved) =>
      set((s) => {
        const isCurrent =
          s.active?.doc === saved.doc &&
          s.active.title === saved.title &&
          s.active.course === saved.course &&
          s.active.status === saved.status;
        return { saveState: isCurrent || !s.active ? "saved" : "unsaved" };
      }),
    templateChangeStarted: () => set({ isApplyingTemplate: true, error: null }),
    templateChangeFailed: (error) => set({ isApplyingTemplate: false, error }),
    // The title may have been edited while the server was busy
    templateApplied: (detail) =>
      set((s) =>
        s.active?.id === detail.id
          ? {
              active: {
                ...detail,
                title: s.active.title,
                course: s.active.course,
                status: s.active.status,
              },
              isApplyingTemplate: false,
              externalDocVersion: s.externalDocVersion + 1,
              items: s.items.map((item) =>
                item.id === detail.id
                  ? {
                      ...item,
                      templateId: detail.templateId,
                      templateName: detail.templateName,
                      wordCount: detail.wordCount,
                    }
                  : item,
              ),
            }
          : { isApplyingTemplate: false },
      ),
    problemShown: (error) => set({ error }),
    headerFooterToggled: (isHeaderFooterOpen) => set({ isHeaderFooterOpen }),
    fieldValuesSaved: (fieldValues) =>
      set((s) => (s.active ? { active: { ...s.active, fieldValues } } : s)),
    previewToggled: (isPreviewOpen) => set({ isPreviewOpen }),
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
                mixedScore: Math.round(scan.mixedPct),
                latestScan: scan,
              },
              items: s.items.map((item) =>
                item.id === s.active!.id
                  ? {
                      ...item,
                      aiScore: Math.round(scan.aiPct),
                      mixedScore: Math.round(scan.mixedPct),
                    }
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
              active: {
                ...s.active,
                doc,
                wordCount: countDocWords(doc),
              },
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
              active: {
                ...s.active,
                doc,
                wordCount: countDocWords(doc),
              },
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
export const useIsPreviewOpen = () =>
  useAssignmentsStore((s) => s.isPreviewOpen);
export const useIsApplyingTemplate = () =>
  useAssignmentsStore((s) => s.isApplyingTemplate);
export const useAssignmentError = () => useAssignmentsStore((s) => s.error);
export const useIsHeaderFooterOpen = () =>
  useAssignmentsStore((s) => s.isHeaderFooterOpen);
export const useAssignmentsActions = () =>
  useAssignmentsStore((s) => s.actions);
