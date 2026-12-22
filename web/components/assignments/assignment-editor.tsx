"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type Editor, type JSONContent, useEditor } from "@tiptap/react";
import { Loader2Icon, XIcon } from "lucide-react";
import { editorExtensions } from "@/components/editor/extensions";
import { Paper } from "@/components/editor/paper";
import { PdfPreview } from "@/components/editor/pdf-preview";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import {
  docMarkdown,
  jsonToMarkdown,
  markdownToJson,
} from "@/lib/editor/markdown-doc";
import { setupFromDoc, styleOfSetup } from "@/lib/export/page-setup";
import { NON_PARAGRAPH_NODES, tiptapJsonToBlocks } from "@/lib/tiptap-doc";
import type { AssignmentDetail, AssignmentDoc } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentError,
  useAssignmentSaveState,
  useAssignmentsActions,
  useEditorRightPanel,
  useExternalDocVersion,
  useIsAiEditing,
  useIsApplyingTemplate,
  useIsHumanizing,
  useIsPreviewOpen,
} from "@/zustand/stores/assignments-store";
import {
  useEditorActions,
  usePictureError,
} from "@/zustand/stores/editor-store";
import { AiEditCard } from "./ai-edit-card";
import { AiHighlightExtension, aiHighlightPluginKey } from "./ai-highlight";
import { EditorHeader } from "./editor-header";
import { EditorToolbar } from "./editor-toolbar";
import { HeaderFooterDialog } from "./header-footer-dialog";
import { HumanizerPanel } from "./humanizer-panel";
import { ScanResultsPanel } from "./scan-results-panel";
import { sendAssignment, useSaveAssignment } from "./use-assignment-saving";

const AUTOSAVE_MS = 900;

// Which paragraph the caret is in, with the same ids as the document's blocks
function paragraphAtCaret(editor: Editor): string | null {
  const { $from } = editor.state.selection;
  const at = $from.depth ? $from.before(1) : $from.pos;
  let index = 0;
  let id: string | null = null;
  editor.state.doc.forEach((node, offset) => {
    if (NON_PARAGRAPH_NODES.has(node.type.name)) return;
    if (offset === at) id = `p-${index}`;
    index += 1;
  });
  return id;
}

function Notice({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div
      role="alert"
      className="mx-auto mb-3 flex w-full max-w-[794px] items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded p-0.5 hover:bg-destructive/15"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}

// Says where the layout comes from when the screen can only come close to it
function LayoutNote() {
  const assignment = useActiveAssignment();
  if (!assignment) return null;
  const { templateHasFile, templateName, templateId, importedFrom } =
    assignment;
  const text = templateHasFile
    ? `The export uses the file of “${templateName}”, with its cover, header and footer. Preview shows the exact pages.`
    : importedFrom && !templateId
      ? `Text you don't change keeps the exact layout of your ${importedFrom === "pdf" ? "PDF" : "Word file"}. Preview shows the exact pages.`
      : null;
  if (!text) return null;
  return (
    <p className="mx-auto mb-3 w-full max-w-[794px] px-1 text-xs text-muted-foreground">
      {text}
    </p>
  );
}

// Writes the document as Markdown and shows it as normal formatted text on its page
export function AssignmentEditor({ assignmentId }: { assignmentId: string }) {
  const assignment = useActiveAssignment();
  const saveState = useAssignmentSaveState();
  const rightPanel = useEditorRightPanel();
  const isAiEditing = useIsAiEditing();
  const isHumanizing = useIsHumanizing();
  const isApplyingTemplate = useIsApplyingTemplate();
  const isPreviewOpen = useIsPreviewOpen();
  const externalDocVersion = useExternalDocVersion();
  const error = useAssignmentError();
  const pictureError = usePictureError();
  const actions = useAssignmentsActions();
  const editorActions = useEditorActions();
  const save = useSaveAssignment();

  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const docRef = useRef<AssignmentDoc | null>(null);
  // Text that still has to be saved when the student leaves
  const unsavedRef = useRef<AssignmentDetail | null>(null);
  const shownRef = useRef<{ id: string; version: number } | null>(null);
  const isBusy = isAiEditing || isHumanizing || isApplyingTemplate;

  useEffect(() => {
    docRef.current = assignment?.doc ?? null;
    unsavedRef.current = saveState === "saved" || isBusy ? null : assignment;
  }, [assignment, saveState, isBusy]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      ...editorExtensions({
        placeholder: "Start writing, or click AI in the toolbar for a draft…",
        pictures: {
          onStart: editorActions.pictureUploadStarted,
          onEnd: editorActions.pictureUploadEnded,
        },
      }),
      AiHighlightExtension.configure({ flagged: [] }),
    ],
    editorProps: {
      attributes: { class: "studybot-tiptap", "aria-label": "Document" },
    },
    onUpdate({ editor: e }) {
      if (!docRef.current) return;
      const json = e.getJSON() as JSONContent;
      const doc: AssignmentDoc = {
        ...docRef.current,
        markdown: jsonToMarkdown(json),
        blocks: tiptapJsonToBlocks(json),
      };
      docRef.current = doc;
      actions.docChanged(doc);
    },
    onSelectionUpdate({ editor: e }) {
      const id = paragraphAtCaret(e);
      if (id) actions.blockSelected(id);
    },
  });

  useEffect(() => {
    if (!editor) return;
    editorActions.editorOpened(editor);
    return editorActions.editorClosed;
  }, [editor, editorActions]);

  useEffect(() => {
    let active = true;
    shownRef.current = null;
    api
      .get<{ assignment: AssignmentDetail }>(`/assignments/${assignmentId}`)
      .then(({ data }) => {
        if (!active) return;
        setLoadError(null);
        actions.activeAssignmentLoaded(data.assignment);
      })
      .catch((err) => {
        if (active)
          setLoadError(apiErrorMessage(err, "Could not load this assignment."));
      });
    return () => {
      active = false;
      const unsaved = unsavedRef.current;
      unsavedRef.current = null;
      if (unsaved) void sendAssignment(unsaved).catch(() => {});
      actions.activeAssignmentCleared();
    };
  }, [assignmentId, actions, reloadKey]);

  // Shows the document after loading, and again when AI or a template changed it
  useEffect(() => {
    if (!editor || !assignment || assignment.id !== assignmentId) return;
    const shown = shownRef.current;
    if (shown?.id === assignment.id && shown.version === externalDocVersion)
      return;
    shownRef.current = { id: assignment.id, version: externalDocVersion };
    editor
      .chain()
      // Undo stops at the document as it was opened
      .setMeta("addToHistory", !!shown)
      .setContent(markdownToJson(docMarkdown(assignment.doc)), {
        emitUpdate: false,
      })
      .run();
  }, [editor, assignment, assignmentId, externalDocVersion]);

  // Typing pauses while the server rewrites the text, so nothing gets lost
  useEffect(() => {
    editor?.setEditable(!isBusy, false);
  }, [editor, isBusy]);

  const { font, fontSize, lineSpacing, headerFooter } = assignment?.doc ?? {};
  const pageStyle = assignment?.pageStyle;
  const style = useMemo(() => {
    if (pageStyle) return pageStyle;
    if (!font || !fontSize || !lineSpacing) return null;
    return styleOfSetup(
      setupFromDoc({ font, fontSize, lineSpacing, headerFooter }),
    );
  }, [pageStyle, font, fontSize, lineSpacing, headerFooter]);
  const fileLayout = assignment?.fileLayout;
  useEffect(() => {
    if (style) editorActions.pageShown(style, fileLayout);
  }, [style, fileLayout, editorActions]);

  const flagged = assignment?.latestScan?.flaggedSentences;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(
      editor.state.tr.setMeta(aiHighlightPluginKey, flagged ?? []),
    );
  }, [editor, flagged]);

  useEffect(() => {
    if (!assignment || saveState !== "unsaved" || isBusy) return;
    const timer = setTimeout(() => void save(assignment), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [assignment, saveState, isBusy, save]);

  if (loadError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-sm font-medium text-foreground">{loadError}</p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => {
              setLoadError(null);
              setReloadKey((k) => k + 1);
            }}
          >
            Try again
          </Button>
          <Button asChild size="sm" className="rounded-full">
            <Link href="/assignments">Back to assignments</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!assignment || assignment.id !== assignmentId) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Loading assignment…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorHeader />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-muted/40 px-2 py-4 sm:px-6">
          {error && (
            <Notice text={error} onDismiss={() => actions.problemShown(null)} />
          )}
          {pictureError && (
            <Notice
              text={pictureError}
              onDismiss={editorActions.pictureErrorDismissed}
            />
          )}
          <EditorToolbar />
          {isPreviewOpen ? (
            <PdfPreview
              key={externalDocVersion}
              url={`/assignments/${assignment.id}/export?format=pdf&inline=1&v=${externalDocVersion}`}
            />
          ) : (
            <>
              <LayoutNote />
              <Paper />
              <div className="h-28 shrink-0" />
              <AiEditCard />
            </>
          )}
        </div>
        {rightPanel === "scan" && <ScanResultsPanel />}
        {rightPanel === "humanize" && <HumanizerPanel />}
      </div>
      <HeaderFooterDialog />
    </div>
  );
}
