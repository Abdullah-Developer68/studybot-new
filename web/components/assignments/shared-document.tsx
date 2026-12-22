"use client";

import { useEffect } from "react";
import { useEditor } from "@tiptap/react";
import { editorExtensions } from "@/components/editor/extensions";
import { Paper } from "@/components/editor/paper";
import { markdownToJson } from "@/lib/editor/markdown-doc";
import { setupFromDoc, styleOfSetup } from "@/lib/export/page-setup";
import type { SharedAssignment } from "@/types/assignment";
import { useEditorActions } from "@/zustand/stores/editor-store";

// Read-only page of an assignment behind a share link
export function SharedDocument({
  assignment,
}: {
  assignment: SharedAssignment;
}) {
  const { editorOpened, editorClosed, pageShown } = useEditorActions();
  const editor = useEditor({
    immediatelyRender: false,
    editable: false,
    extensions: editorExtensions({}),
    content: markdownToJson(assignment.doc.markdown ?? ""),
    editorProps: { attributes: { class: "studybot-tiptap" } },
  });

  useEffect(() => {
    if (!editor) return;
    editorOpened(editor);
    pageShown(
      assignment.pageStyle ?? styleOfSetup(setupFromDoc(assignment.doc)),
      assignment.fileLayout,
    );
    return editorClosed;
  }, [editor, assignment, editorOpened, editorClosed, pageShown]);

  return <Paper />;
}
