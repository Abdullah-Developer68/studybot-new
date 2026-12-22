import { create } from "zustand";
import { isContentTag } from "@/lib/editor/content-tag";
import { fieldLabel } from "@/lib/editor/document-schema";
import type {
  TemplateDetail,
  TemplateFieldItem,
  TemplateFieldSource,
  TemplatePageSetup,
} from "@/types/template";

// The template open in the editor, with changes that may not be saved yet
type TemplateEditorStore = {
  template: TemplateDetail | null;
  selectedFieldKey: string | null;
  isSaved: boolean;
  isSaving: boolean;
  isPreviewOpen: boolean;
  error: string | null;
  // Goes up when the text has to be shown again, such as after loading
  version: number;
  actions: {
    templateOpened: (template: TemplateDetail) => void;
    templateClosed: () => void;
    nameTyped: (name: string) => void;
    defaultToggled: () => void;
    textChanged: (markdown: string, fieldKeys: string[]) => void;
    pageSetupChanged: (patch: Partial<TemplatePageSetup>) => void;
    fieldSelected: (key: string | null) => void;
    fieldChanged: (key: string, patch: Partial<TemplateFieldItem>) => void;
    fieldRemoved: (key: string) => void;
    saveStarted: () => void;
    saveFinished: (sent: TemplateDetail, saved: TemplateDetail) => void;
    saveFailed: (error: string) => void;
    errorDismissed: () => void;
    previewToggled: () => void;
  };
};

const SOURCES: Record<string, TemplateFieldSource> = {
  title: "assignment_title",
  paper_title: "assignment_title",
  assignment_title: "assignment_title",
  name: "student_name",
  student_name: "student_name",
  course: "course",
  instructor: "instructor",
  university: "university",
  date: "due_date",
  due_date: "due_date",
};

const newField = (key: string, position: number): TemplateFieldItem => ({
  id: key,
  key,
  label: fieldLabel(key),
  fillFrom: SOURCES[key.toLowerCase()] ?? "custom",
  required: false,
  position,
});

const useTemplateEditorStore = create<TemplateEditorStore>()((set) => {
  const change = (
    update: (template: TemplateDetail) => Partial<TemplateDetail>,
  ) =>
    set((s) =>
      s.template
        ? { template: { ...s.template, ...update(s.template) }, isSaved: false }
        : s,
    );
  return {
    template: null,
    selectedFieldKey: null,
    isSaved: true,
    isSaving: false,
    isPreviewOpen: false,
    error: null,
    version: 0,
    actions: {
      templateOpened: (template) =>
        set((s) => ({
          template,
          selectedFieldKey: template.fields[0]?.key ?? null,
          isSaved: true,
          isPreviewOpen: false,
          error: null,
          version: s.version + 1,
        })),
      templateClosed: () =>
        set({ template: null, isPreviewOpen: false, error: null }),
      nameTyped: (name) => change(() => ({ name })),
      defaultToggled: () => change((t) => ({ isDefault: !t.isDefault })),
      // Fields typed or pasted into the text join the list
      textChanged: (markdown, fieldKeys) =>
        change((t) => {
          const known = new Set(t.fields.map((f) => f.key));
          const added = [...new Set(fieldKeys)].filter(
            (key) => !known.has(key) && !isContentTag(key),
          );
          return {
            body: { ...t.body, markdown },
            fields: [
              ...t.fields,
              ...added.map((key, i) => newField(key, t.fields.length + i)),
            ],
          };
        }),
      pageSetupChanged: (patch) =>
        change((t) => ({ pageSetup: { ...t.pageSetup, ...patch } })),
      fieldSelected: (selectedFieldKey) => set({ selectedFieldKey }),
      fieldChanged: (key, patch) =>
        change((t) => ({
          fields: t.fields.map((f) => (f.key === key ? { ...f, ...patch } : f)),
        })),
      fieldRemoved: (key) => {
        change((t) => ({ fields: t.fields.filter((f) => f.key !== key) }));
        set((s) => ({ selectedFieldKey: s.template?.fields[0]?.key ?? null }));
      },
      saveStarted: () => set({ isSaving: true, error: null }),
      // Changes made while saving are kept and still need saving
      saveFinished: (sent, saved) =>
        set((s) => {
          if (!s.template) return { isSaving: false };
          const isCurrent = s.template === sent;
          return {
            isSaving: false,
            isSaved: isCurrent,
            template: isCurrent
              ? {
                  ...saved,
                  body: { ...saved.body, markdown: s.template.body.markdown },
                }
              : { ...s.template, id: saved.id, userId: saved.userId },
          };
        }),
      saveFailed: (error) => set({ isSaving: false, error }),
      errorDismissed: () => set({ error: null }),
      previewToggled: () => set((s) => ({ isPreviewOpen: !s.isPreviewOpen })),
    },
  };
});

export const useOpenTemplate = () => useTemplateEditorStore((s) => s.template);
export const useOpenTemplateVersion = () =>
  useTemplateEditorStore((s) => s.version);
export const useSelectedFieldKey = () =>
  useTemplateEditorStore((s) => s.selectedFieldKey);
export const useTemplateFieldLabel = (key: string) =>
  useTemplateEditorStore(
    (s) =>
      s.template?.fields.find((f) => f.key === key)?.label || fieldLabel(key),
  );
export const useIsTemplateSaved = () =>
  useTemplateEditorStore((s) => s.isSaved);
export const useIsTemplateSaving = () =>
  useTemplateEditorStore((s) => s.isSaving);
export const useIsTemplatePreviewOpen = () =>
  useTemplateEditorStore((s) => s.isPreviewOpen);
export const useTemplateEditorError = () =>
  useTemplateEditorStore((s) => s.error);
export const useTemplateEditorActions = () =>
  useTemplateEditorStore((s) => s.actions);
