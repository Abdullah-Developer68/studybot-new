import type { Editor } from "@tiptap/react";
import { create } from "zustand";
import type { AssignmentDetail } from "@/types/assignment";
import type { PageStyle } from "@/types/layout";

type FileLayout = AssignmentDetail["fileLayout"];

// The document open on screen: its editor and how its page looks
type EditorStore = {
  editor: Editor | null;
  pageStyle: PageStyle | null;
  fileLayout: FileLayout;
  pictureUploads: number;
  pictureError: string | null;
  actions: {
    editorOpened: (editor: Editor) => void;
    editorClosed: () => void;
    pageShown: (style: PageStyle, layout?: FileLayout) => void;
    pictureUploadStarted: () => void;
    pictureUploadEnded: (error?: string) => void;
    pictureErrorDismissed: () => void;
  };
};

const useEditorStore = create<EditorStore>()((set) => ({
  editor: null,
  pageStyle: null,
  fileLayout: null,
  pictureUploads: 0,
  pictureError: null,
  actions: {
    editorOpened: (editor) => set({ editor }),
    editorClosed: () =>
      set({
        editor: null,
        pageStyle: null,
        fileLayout: null,
        pictureError: null,
      }),
    pageShown: (pageStyle, fileLayout = null) => set({ pageStyle, fileLayout }),
    pictureUploadStarted: () =>
      set((s) => ({
        pictureUploads: s.pictureUploads + 1,
        pictureError: null,
      })),
    pictureUploadEnded: (error) =>
      set((s) => ({
        pictureUploads: Math.max(0, s.pictureUploads - 1),
        pictureError: error ?? s.pictureError,
      })),
    pictureErrorDismissed: () => set({ pictureError: null }),
  },
}));

export const useOpenEditor = () => useEditorStore((s) => s.editor);
export const usePageStyle = () => useEditorStore((s) => s.pageStyle);
export const useFileLayout = () => useEditorStore((s) => s.fileLayout);
export const useIsUploadingPicture = () =>
  useEditorStore((s) => s.pictureUploads > 0);
export const usePictureError = () => useEditorStore((s) => s.pictureError);
export const useEditorActions = () => useEditorStore((s) => s.actions);
