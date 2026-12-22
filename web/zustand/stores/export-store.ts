import { create } from "zustand";

type ExportFormat = "pdf" | "docx";

// What is being exported: an assignment or one chat message
export type ExportTarget = {
  kind: "assignment" | "message";
  id: string;
  title: string;
  course: string | null;
  templateId: string | null;
  // Imported assignments can be exported in the layout of their own file
  importedFrom?: "pdf" | "docx" | null;
  fieldValues?: Record<string, string>;
};

type ExportStore = {
  target: ExportTarget | null;
  format: ExportFormat;
  templateId: string | null;
  title: string;
  // Values of template fields only the student knows
  values: Record<string, string>;
  status: "idle" | "working" | "done";
  error: string | null;
  actions: {
    exportOpened: (target: ExportTarget, format?: ExportFormat) => void;
    exportClosed: () => void;
    formatPicked: (format: ExportFormat) => void;
    templatePicked: (templateId: string | null) => void;
    titleTyped: (title: string) => void;
    valueTyped: (key: string, value: string) => void;
    exportStarted: () => void;
    exportFinished: () => void;
    exportFailed: (error: string) => void;
  };
};

const useExportStore = create<ExportStore>()((set) => ({
  target: null,
  format: "pdf",
  templateId: null,
  title: "",
  values: {},
  status: "idle",
  error: null,
  actions: {
    exportOpened: (target, format) =>
      set((s) => ({
        target,
        format: format ?? s.format,
        templateId: target.templateId,
        title: target.title,
        // Instructor and university are usually the same as last time
        values: {
          ...s.values,
          ...target.fieldValues,
          ...(target.course ? { course: target.course } : {}),
        },
        status: "idle",
        error: null,
      })),
    exportClosed: () => set({ target: null }),
    formatPicked: (format) => set({ format, status: "idle", error: null }),
    templatePicked: (templateId) =>
      set({ templateId, status: "idle", error: null }),
    titleTyped: (title) => set({ title, status: "idle" }),
    valueTyped: (key, value) =>
      set((s) => ({ values: { ...s.values, [key]: value }, status: "idle" })),
    exportStarted: () => set({ status: "working", error: null }),
    exportFinished: () => set({ status: "done" }),
    exportFailed: (error) => set({ status: "idle", error }),
  },
}));

export const useExportTarget = () => useExportStore((s) => s.target);
export const useExportFormat = () => useExportStore((s) => s.format);
export const useExportTemplateId = () => useExportStore((s) => s.templateId);
export const useExportTitle = () => useExportStore((s) => s.title);
export const useExportValues = () => useExportStore((s) => s.values);
export const useExportStatus = () => useExportStore((s) => s.status);
export const useExportError = () => useExportStore((s) => s.error);
export const useExportActions = () => useExportStore((s) => s.actions);
