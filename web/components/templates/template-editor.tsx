"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { type JSONContent, useEditor } from "@tiptap/react";
import {
  CheckIcon,
  ChevronRightIcon,
  Loader2Icon,
  MenuIcon,
  XIcon,
} from "lucide-react";
import { editorExtensions } from "@/components/editor/extensions";
import {
  FormattingTools,
  InsertMenu,
} from "@/components/editor/formatting-toolbar";
import { Paper } from "@/components/editor/paper";
import { PdfPreview } from "@/components/editor/pdf-preview";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { jsonToMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import { separateFieldLines } from "@/lib/export/front-matter";
import { setupFromTemplate, styleOfSetup } from "@/lib/export/page-setup";
import type { TemplateDetail } from "@/types/template";
import {
  useEditorActions,
  usePictureError,
} from "@/zustand/stores/editor-store";
import {
  useIsTemplatePreviewOpen,
  useIsTemplateSaved,
  useIsTemplateSaving,
  useOpenTemplate,
  useOpenTemplateVersion,
  useTemplateEditorActions,
  useTemplateEditorError,
} from "@/zustand/stores/template-editor-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { TemplateFieldChips } from "./template-field";
import { TemplateSidebar } from "./template-sidebar";
import { useSaveTemplate } from "./use-save-template";

function fieldKeysIn(node: JSONContent): string[] {
  if (node.type === "templateField") return [String(node.attrs?.key)];
  return (node.content ?? []).flatMap(fieldKeysIn);
}

function TemplateHeader() {
  const template = useOpenTemplate();
  const isSaved = useIsTemplateSaved();
  const isSaving = useIsTemplateSaving();
  const isPreviewOpen = useIsTemplatePreviewOpen();
  const { nameTyped, previewToggled } = useTemplateEditorActions();
  const { sheetOpened } = useUIActions();
  const save = useSaveTemplate();
  if (!template) return null;

  const togglePreview = async () => {
    // Text of an uploaded template is written into its file before it can be shown
    if (!isPreviewOpen && template.hasFile && !isSaved && !(await save()))
      return;
    previewToggled();
  };

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-5">
      <Button
        variant="ghost"
        size="icon-lg"
        className="sm:hidden"
        aria-label="Open sidebar"
        onClick={sheetOpened}
      >
        <MenuIcon className="size-5" strokeWidth={1.75} />
      </Button>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        <Link
          href="/templates"
          className="hidden text-muted-foreground hover:text-foreground sm:inline"
        >
          Templates
        </Link>
        <ChevronRightIcon className="hidden size-3.5 text-muted-foreground sm:inline" />
        <input
          value={template.name}
          onChange={(e) => nameTyped(e.target.value)}
          maxLength={120}
          aria-label="Template name"
          className="min-w-0 flex-1 truncate bg-transparent font-medium outline-none sm:max-w-[260px]"
        />
        <span className="hidden items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-muted-foreground md:inline-flex">
          {isSaved && <CheckIcon className="size-3" />}
          {isSaved ? "Saved" : "Unsaved"}
        </span>
      </div>
      <ThemeToggle className="hidden sm:flex" />
      <ThemeToggle variant="icon" className="sm:hidden" />
      <Button
        variant={isPreviewOpen ? "secondary" : "outline"}
        onClick={togglePreview}
        disabled={isSaving}
        className="h-8 rounded-full border-input px-3.5 text-[13px]"
      >
        {isPreviewOpen ? "Edit" : "Preview"}
      </Button>
      <Button
        onClick={() => void save()}
        disabled={isSaving}
        className="h-8 rounded-full px-4 text-[13px]"
      >
        {isSaving ? "Saving…" : "Save"}
        <span className="hidden sm:inline">{isSaving ? "" : " template"}</span>
      </Button>
    </header>
  );
}

function TemplatePreview() {
  const template = useOpenTemplate();
  const { id, hasFile, body, pageSetup, fields } = template ?? {};
  const request = useMemo(
    () =>
      hasFile ? {} : { draft: { markdown: body?.markdown, pageSetup, fields } },
    [hasFile, body, pageSetup, fields],
  );
  if (!id) return null;
  return <PdfPreview url={`/templates/${id}/preview`} body={request} />;
}

function ErrorNote() {
  const error = useTemplateEditorError();
  const pictureError = usePictureError();
  const { errorDismissed } = useTemplateEditorActions();
  const { pictureErrorDismissed } = useEditorActions();
  const text = error ?? pictureError;
  if (!text) return null;
  return (
    <div
      role="alert"
      className="mx-auto mb-4 flex w-full max-w-[794px] items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <span>{text}</span>
      <button
        type="button"
        onClick={error ? errorDismissed : pictureErrorDismissed}
        aria-label="Dismiss"
        className="shrink-0 rounded p-0.5 hover:bg-destructive/15"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}

// Edits a template as formatted text on its page. It is saved as Markdown.
export function TemplateEditor({ templateId }: { templateId: string }) {
  const template = useOpenTemplate();
  const version = useOpenTemplateVersion();
  const isPreviewOpen = useIsTemplatePreviewOpen();
  const isSaving = useIsTemplateSaving();
  const actions = useTemplateEditorActions();
  const editorActions = useEditorActions();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const shownRef = useRef(0);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: editorExtensions({
      placeholder: "Write the sections of this template…",
      templateFields: TemplateFieldChips,
      pictures: {
        onStart: editorActions.pictureUploadStarted,
        onEnd: editorActions.pictureUploadEnded,
      },
    }),
    editorProps: {
      attributes: { class: "studybot-tiptap", "aria-label": "Template" },
    },
    onUpdate({ editor: e }) {
      const json = e.getJSON() as JSONContent;
      actions.textChanged(
        jsonToMarkdown(json, { templateFields: true }),
        fieldKeysIn(json),
      );
    },
  });

  useEffect(() => {
    if (!editor) return;
    editorActions.editorOpened(editor);
    return editorActions.editorClosed;
  }, [editor, editorActions]);

  useEffect(() => {
    let active = true;
    api
      .get<{ template: TemplateDetail }>(`/templates/${templateId}`)
      .then(({ data }) => {
        if (!active) return;
        setLoadError(null);
        actions.templateOpened(data.template);
      })
      .catch((err) => {
        if (active)
          setLoadError(apiErrorMessage(err, "Could not load this template."));
      });
    return () => {
      active = false;
      actions.templateClosed();
    };
  }, [templateId, actions, reloadKey]);

  useEffect(() => {
    if (!editor || !template || shownRef.current === version) return;
    shownRef.current = version;
    editor
      .chain()
      .setMeta("addToHistory", false)
      .setContent(
        markdownToJson(separateFieldLines(template.body.markdown), {
          templateFields: true,
        }),
        { emitUpdate: false },
      )
      .run();
  }, [editor, template, version]);

  const { pageStyle, pageSetup } = template ?? {};
  const style = useMemo(
    () =>
      pageStyle ??
      (pageSetup ? styleOfSetup(setupFromTemplate(pageSetup)) : null),
    [pageStyle, pageSetup],
  );
  useEffect(() => {
    if (style) editorActions.pageShown(style);
  }, [style, editorActions]);

  useEffect(() => {
    editor?.setEditable(!isSaving, false);
  }, [editor, isSaving]);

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
            <Link href="/templates">Back to templates</Link>
          </Button>
        </div>
      </div>
    );
  }
  if (!template) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Loading template…
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TemplateHeader />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-muted/40 px-2 py-4 sm:px-6">
          <ErrorNote />
          {isPreviewOpen ? (
            <TemplatePreview />
          ) : (
            <>
              <div className="sticky -top-4 z-20 mx-auto mb-4 flex w-full max-w-[794px] shrink-0 items-center gap-1 overflow-x-auto rounded-xl border border-border bg-card/95 px-2 py-1 shadow-xs backdrop-blur-xs [scrollbar-width:none] [&>*]:shrink-0">
                <FormattingTools />
                <span className="min-w-2 flex-1" />
                <InsertMenu />
              </div>
              <Paper />
              <div className="h-10 shrink-0" />
            </>
          )}
        </div>
        <TemplateSidebar />
      </div>
    </div>
  );
}
