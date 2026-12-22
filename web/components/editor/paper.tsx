"use client";

import { useEffect } from "react";
import { EditorContent } from "@tiptap/react";
import { pageCss, runningParts } from "@/lib/editor/page-css";
import { cn } from "@/lib/utils";
import {
  useFileLayout,
  useOpenEditor,
  usePageStyle,
} from "@/zustand/stores/editor-store";
import { documentFonts } from "./fonts";
import { showFileLayout } from "./look-plugin";

const SCOPE = "doc-paper";

function RunningLine({
  line,
  isFooter,
}: {
  line?: string;
  isFooter?: boolean;
}) {
  const parts = runningParts(line);
  if (!parts.length) return null;
  return (
    <div
      aria-hidden
      className={cn("doc-running", isFooter ? "bottom-5" : "top-5")}
    >
      {[0, 1, 2].map((i) => (
        <span key={i}>{parts[i] ?? ""}</span>
      ))}
    </div>
  );
}

// The page of the open document, with the fonts, margins and gaps its export will have.
// Paper is white in dark mode too, because that is how the file looks.
export function Paper() {
  const editor = useOpenEditor();
  const style = usePageStyle();
  const layout = useFileLayout();

  useEffect(() => {
    if (editor && !editor.isDestroyed) showFileLayout(editor.view, layout);
  }, [editor, layout]);

  if (!editor || !style) return null;
  return (
    <div className={cn(SCOPE, documentFonts)}>
      <style>{pageCss(SCOPE, style)}</style>
      <RunningLine line={style.header} />
      <EditorContent editor={editor} />
      <RunningLine line={style.footer} isFooter />
    </div>
  );
}
