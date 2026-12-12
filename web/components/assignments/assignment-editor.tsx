"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import CharacterCount from "@tiptap/extension-character-count";
import TiptapImage from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { FontFamily, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { EditorContent, type JSONContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  AlignCenterIcon,
  AlignLeftIcon,
  AlignRightIcon,
  ArrowUpIcon,
  BoldIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  DownloadIcon,
  ImageIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  Loader2Icon,
  MenuIcon,
  PlusIcon,
  Redo2Icon,
  ScanSearchIcon,
  ShareIcon,
  SparklesIcon,
  TableIcon,
  UnderlineIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { blocksToTiptapJson, tiptapJsonToBlocks } from "@/lib/tiptap-doc";
import { cn } from "@/lib/utils";
import type {
  AiScanResult,
  AssignmentDetail,
  AssignmentDoc,
} from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentSaveState,
  useAssignmentsActions,
  useEditorRightPanel,
  useExternalDocVersion,
  useIsAiEditing,
  useIsAiFloatOpen,
  useIsScanning,
  useSelectedBlockId,
} from "@/zustand/stores/assignments-store";
import { useModels, useSelectedModel } from "@/zustand/stores/models-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { HumanizerPanel } from "./humanizer-panel";
import { ScanResultsPanel } from "./scan-results-panel";
import {
  AiHighlightExtension,
  PageBreak,
  aiHighlightPluginKey,
} from "./tiptap-extensions";

function countBlocksWords(doc: AssignmentDoc) {
  let words = 0;
  for (const b of doc.blocks ?? []) {
    if (b.text?.trim()) {
      words += b.text.trim().split(/\s+/).length;
    }
    if (b.rows) {
      for (const row of b.rows) {
        for (const cell of row) {
          if (cell.trim()) words += cell.trim().split(/\s+/).length;
        }
      }
    }
  }
  return words;
}

function initialTiptapContent(doc: AssignmentDoc): JSONContent {
  if (doc.tiptapJson && typeof doc.tiptapJson === "object") {
    return doc.tiptapJson as JSONContent;
  }
  return blocksToTiptapJson(doc.blocks ?? []);
}

// Assignment rich-text editor powered by Tiptap + ProseMirror AI highlight decorations
export function AssignmentEditor({ assignmentId }: { assignmentId: string }) {
  const assignment = useActiveAssignment();
  const saveState = useAssignmentSaveState();
  const rightPanel = useEditorRightPanel();
  const isAiFloatOpen = useIsAiFloatOpen();
  const selectedBlockId = useSelectedBlockId();
  const isScanning = useIsScanning();
  const isAiEditing = useIsAiEditing();
  const externalDocVersion = useExternalDocVersion();
  const actions = useAssignmentsActions();
  const { sheetOpened, shareDialogOpened } = useUIActions();
  const userActions = useUserActions();
  const models = useModels();
  const defaultModel = useSelectedModel();

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiScope, setAiScope] = useState<"document" | "block">("document");
  const [aiModelId, setAiModelId] = useState(defaultModel.id);
  const [headerFooterOpen, setHeaderFooterOpen] = useState(false);
  const [hfDraft, setHfDraft] = useState({
    headerLeft: "",
    headerRight: "1",
    footerLeft: "",
    footerRight: "",
  });

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const latestDocRef = useRef<AssignmentDoc | null>(null);
  const loadedAssignmentIdRef = useRef<string | null>(null);

  useEffect(() => {
    latestDocRef.current = assignment?.doc ?? null;
  }, [assignment?.doc]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      TextStyle,
      FontFamily,
      FontSize,
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      TiptapImage.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({
        placeholder:
          "Start writing your assignment here, or click AI in the toolbar to draft…",
      }),
      CharacterCount,
      PageBreak,
      AiHighlightExtension.configure({ flagged: [] }),
    ],
    content: "",
    editorProps: {
      attributes: {
        class: "studybot-tiptap",
      },
    },
    onUpdate({ editor: ed }) {
      const base = latestDocRef.current;
      if (!base) return;
      const json = ed.getJSON();
      const blocks = tiptapJsonToBlocks(json);
      const nextDoc: AssignmentDoc = {
        ...base,
        blocks,
        tiptapJson: json as Record<string, unknown>,
      };
      latestDocRef.current = nextDoc;
      actions.docChanged(nextDoc, false);
    },
    onSelectionUpdate({ editor: ed }) {
      // Track which paragraph index the cursor sits in for scoped AI editing
      const { $from } = ed.state.selection;
      let paraIndex = 0;
      let matchedId: string | null = null;
      ed.state.doc.forEach((node, offset) => {
        if (node.type.name === "paragraph") {
          const start = offset;
          const end = offset + node.nodeSize;
          if ($from.pos >= start && $from.pos <= end) {
            matchedId = `p-${paraIndex}`;
          }
          paraIndex += 1;
        }
      });
      if (matchedId) {
        actions.blockSelected(matchedId);
      }
    },
  });

  // Load assignment from REST API
  useEffect(() => {
    let active = true;
    loadedAssignmentIdRef.current = null;

    api
      .get<{ assignment: AssignmentDetail }>(`/assignments/${assignmentId}`)
      .then(({ data }) => {
        if (!active) return;
        const tiptapJson = initialTiptapContent(data.assignment.doc);
        const syncedBlocks = tiptapJsonToBlocks(tiptapJson);
        const normalizedDetail: AssignmentDetail = {
          ...data.assignment,
          doc: {
            ...data.assignment.doc,
            blocks: syncedBlocks,
            tiptapJson: tiptapJson as Record<string, unknown>,
          },
        };
        actions.activeAssignmentLoaded(normalizedDetail);
        if (data.assignment.doc.headerFooter) {
          setHfDraft({
            headerLeft: data.assignment.doc.headerFooter.headerLeft ?? "",
            headerRight: data.assignment.doc.headerFooter.headerRight ?? "1",
            footerLeft: data.assignment.doc.headerFooter.footerLeft ?? "",
            footerRight: data.assignment.doc.headerFooter.footerRight ?? "",
          });
        }
      });

    return () => {
      active = false;
      actions.activeAssignmentCleared();
    };
  }, [assignmentId, actions]);

  // Push initial document into Tiptap once both editor and assignment are ready
  useEffect(() => {
    if (!editor || !assignment || assignment.id !== assignmentId) return;
    if (loadedAssignmentIdRef.current === assignment.id) return;
    loadedAssignmentIdRef.current = assignment.id;
    editor.commands.setContent(initialTiptapContent(assignment.doc), {
      emitUpdate: false,
    });
  }, [editor, assignment, assignmentId]);

  // Sync external updates (Sapling Humanizer or Edit with AI) into the live Tiptap editor
  useEffect(() => {
    if (!editor || !assignment || externalDocVersion === 0) return;
    editor.commands.setContent(initialTiptapContent(assignment.doc), {
      emitUpdate: false,
    });
  }, [editor, assignment, externalDocVersion]);

  // Keep Sapling AI sentence-highlight decorations in sync without mutating document content
  const flaggedSentences = assignment?.latestScan?.flaggedSentences;
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const list = flaggedSentences ?? [];
    editor.view.dispatch(editor.state.tr.setMeta(aiHighlightPluginKey, list));
  }, [editor, flaggedSentences]);

  // Debounced autosave
  useEffect(() => {
    if (!assignment || saveState !== "unsaved") return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);

    saveTimerRef.current = setTimeout(async () => {
      actions.saveStateChanged("saving");
      try {
        await api.patch(`/assignments/${assignment.id}`, {
          title: assignment.title,
          course: assignment.course,
          status: assignment.status,
          doc: assignment.doc,
        });
        actions.saveStateChanged("saved");
      } catch {
        actions.saveStateChanged("error");
      }
    }, 900);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [assignment, saveState, actions]);

  if (!assignment || assignment.id !== assignmentId) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Loading assignment…
      </div>
    );
  }

  const doc = assignment.doc;
  const wordCount = countBlocksWords(doc);

  const currentStyleValue = editor?.isActive("heading", { level: 1 })
    ? "h1"
    : editor?.isActive("heading", { level: 2 })
      ? "h2"
      : editor?.isActive("heading", { level: 3 })
        ? "h3"
        : editor?.isActive("blockquote")
          ? "quote"
          : "paragraph";

  const applyBlockStyle = (val: string) => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (val === "h1") chain.setHeading({ level: 1 }).run();
    else if (val === "h2") chain.setHeading({ level: 2 }).run();
    else if (val === "h3") chain.setHeading({ level: 3 }).run();
    else if (val === "quote") chain.toggleBlockquote().run();
    else chain.setParagraph().run();
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !editor) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        editor
          .chain()
          .focus()
          .setImage({ src: reader.result, alt: file.name })
          .run();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    actions.scanStarted();
    try {
      const { data } = await api.post<{ scan: AiScanResult }>(
        `/assignments/${assignment.id}/scan`,
        { doc },
      );
      actions.scanCompleted(data.scan);
      userActions.creditsSpent(2);
    } catch {
      actions.scanFailed();
    }
  };

  const handleAiEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || isAiEditing) return;
    actions.aiEditStarted();
    try {
      const { data } = await api.post<{ doc: AssignmentDoc }>(
        `/assignments/${assignment.id}/ai-edit`,
        {
          prompt: aiPrompt.trim(),
          scope: aiScope,
          blockId:
            selectedBlockId ??
            doc.blocks.find((b) => b.type === "paragraph")?.id,
          modelId: aiModelId,
          doc,
        },
      );
      actions.aiEditCompleted(data.doc);
      userActions.creditsSpent(2);
      setAiPrompt("");
    } catch {
      actions.aiEditFailed();
    }
  };

  const handleShare = async () => {
    const { data } = await api.post<{ url: string }>("/share", {
      assignmentId: assignment.id,
    });
    shareDialogOpened(data.url, assignment.title);
  };

  const handleExport = (format: "docx" | "pdf") => {
    window.open(
      `/api/assignments/${assignment.id}/export?format=${format}`,
      "_blank",
    );
  };

  const selectedParaNum =
    selectedBlockId && selectedBlockId.startsWith("p-")
      ? Number(selectedBlockId.slice(2)) + 1
      : 1;

  const fontClass =
    doc.font === "Source Serif 4" ||
    doc.font === "Times New Roman" ||
    doc.font === "Georgia"
      ? "font-serif"
      : "font-sans";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageUpload}
        className="hidden"
      />

      {/* Top Bar */}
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
            href="/assignments"
            className="hidden text-muted-foreground hover:text-foreground sm:inline"
          >
            Assignments
          </Link>
          <ChevronRightIcon className="hidden size-3.5 text-muted-foreground sm:inline" />
          <input
            value={assignment.title}
            onChange={(e) => actions.titleChanged(e.target.value)}
            aria-label="Assignment title"
            className="min-w-0 flex-1 truncate bg-transparent font-medium outline-none sm:max-w-[280px]"
          />
          <span className="hidden items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-muted-foreground md:inline-flex">
            {saveState === "saving" ? (
              <>
                <Loader2Icon className="size-3 animate-spin" />
                Saving
              </>
            ) : saveState === "unsaved" ? (
              "Unsaved"
            ) : (
              <>
                <CheckIcon className="size-3" />
                Saved
              </>
            )}
          </span>
        </div>

        <span className="hidden font-mono text-xs text-muted-foreground lg:inline">
          {wordCount.toLocaleString()}
          {assignment.wordTarget
            ? ` / ${assignment.wordTarget.toLocaleString()}`
            : ""}{" "}
          words
        </span>

        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />

        <Button
          variant="outline"
          onClick={handleShare}
          className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] sm:inline-flex dark:bg-card"
        >
          <ShareIcon className="size-3.5" strokeWidth={1.75} />
          Share
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="h-8 gap-1.5 rounded-full px-3.5 text-[13px]">
              <DownloadIcon className="size-3.5" strokeWidth={1.75} />
              Export
              <ChevronDownIcon className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 p-1.5">
            <p className="px-2 py-1 text-xs font-medium text-muted-foreground">
              Export as
            </p>
            <DropdownMenuItem
              onClick={() => handleExport("docx")}
              className="gap-2.5 py-2"
            >
              <Image
                src="/icons/files/word.svg"
                alt="Word"
                width={22}
                height={22}
                className="size-[22px]"
              />
              <div>
                <p className="text-[13px] font-medium">Word document</p>
                <p className="text-[11.5px] text-muted-foreground">
                  .docx · editable, keeps styles
                </p>
              </div>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handleExport("pdf")}
              className="gap-2.5 py-2"
            >
              <Image
                src="/icons/files/pdf.svg"
                alt="PDF"
                width={22}
                height={22}
                className="size-[22px]"
              />
              <div>
                <p className="text-[13px] font-medium">PDF</p>
                <p className="text-[11.5px] text-muted-foreground">
                  .pdf · ready to submit
                </p>
              </div>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {/* Main workspace: Tiptap Canvas + Slide-over Scan / Humanizer Panel */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-background/50 px-3 py-4 sm:px-6">
          {/* Tiptap Formatting & Action Toolbar */}
          <div className="sticky top-0 z-10 mx-auto mb-4 flex w-full max-w-[780px] flex-wrap items-center gap-1 rounded-xl border border-border bg-card/95 px-2 py-1.5 shadow-xs backdrop-blur-xs">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={!editor?.can().undo()}
              onClick={() => editor?.chain().focus().undo().run()}
              aria-label="Undo"
            >
              <Undo2Icon className="size-4" strokeWidth={1.75} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={!editor?.can().redo()}
              onClick={() => editor?.chain().focus().redo().run()}
              aria-label="Redo"
            >
              <Redo2Icon className="size-4" strokeWidth={1.75} />
            </Button>

            <span className="mx-1 h-4 w-px bg-border" />

            <select
              aria-label="Text style"
              value={currentStyleValue}
              onChange={(e) => applyBlockStyle(e.target.value)}
              className="h-8 rounded-md bg-transparent px-2 text-xs font-medium outline-none hover:bg-muted"
            >
              <option value="paragraph">Text</option>
              <option value="h1">Title</option>
              <option value="h2">Heading</option>
              <option value="h3">Subheading</option>
              <option value="quote">Quote</option>
            </select>

            <select
              aria-label="Font family"
              value={doc.font}
              onChange={(e) => {
                const font = e.target.value;
                actions.docChanged({ ...doc, font }, false);
                editor?.chain().focus().setFontFamily(font).run();
              }}
              className="hidden h-8 rounded-md bg-transparent px-2 text-xs font-medium outline-none hover:bg-muted sm:inline-block"
            >
              <option value="Source Serif 4">Source Serif 4</option>
              <option value="Times New Roman">Times New Roman</option>
              <option value="Georgia">Georgia</option>
              <option value="Geist">Geist Sans</option>
            </select>

            <select
              aria-label="Font size"
              value={doc.fontSize}
              onChange={(e) => {
                const size = Number(e.target.value);
                actions.docChanged({ ...doc, fontSize: size }, false);
                editor?.chain().focus().setFontSize(`${size}pt`).run();
              }}
              className="hidden h-8 rounded-md bg-transparent px-1.5 text-xs font-medium outline-none hover:bg-muted md:inline-block"
            >
              {[10, 11, 12, 13, 14, 16].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>

            <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" />

            <Button
              variant={editor?.isActive("bold") ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() => editor?.chain().focus().toggleBold().run()}
              aria-label="Bold"
            >
              <BoldIcon className="size-3.5" strokeWidth={2} />
            </Button>
            <Button
              variant={editor?.isActive("italic") ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              aria-label="Italic"
            >
              <ItalicIcon className="size-3.5" strokeWidth={2} />
            </Button>
            <Button
              variant={editor?.isActive("underline") ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              aria-label="Underline"
            >
              <UnderlineIcon className="size-3.5" strokeWidth={2} />
            </Button>

            <span className="mx-1 hidden h-4 w-px bg-border md:inline-block" />

            <div className="hidden items-center gap-0.5 md:flex">
              {(
                [
                  { align: "left", Icon: AlignLeftIcon },
                  { align: "center", Icon: AlignCenterIcon },
                  { align: "right", Icon: AlignRightIcon },
                ] as const
              ).map(({ align, Icon }) => (
                <Button
                  key={align}
                  variant={
                    editor?.isActive({ textAlign: align })
                      ? "secondary"
                      : "ghost"
                  }
                  size="icon"
                  className="size-8"
                  onClick={() =>
                    editor?.chain().focus().setTextAlign(align).run()
                  }
                  aria-label={`Align ${align}`}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                </Button>
              ))}
              <Button
                variant={editor?.isActive("bulletList") ? "secondary" : "ghost"}
                size="icon"
                className="size-8"
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
                aria-label="Bullet list"
              >
                <ListIcon className="size-3.5" strokeWidth={1.75} />
              </Button>
              <Button
                variant={
                  editor?.isActive("orderedList") ? "secondary" : "ghost"
                }
                size="icon"
                className="size-8"
                onClick={() =>
                  editor?.chain().focus().toggleOrderedList().run()
                }
                aria-label="Numbered list"
              >
                <ListOrderedIcon className="size-3.5" strokeWidth={1.75} />
              </Button>
            </div>

            <span className="flex-1" />

            <Button
              variant={isAiFloatOpen ? "secondary" : "ghost"}
              size="sm"
              onClick={() => actions.aiFloatToggled()}
              className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-medium"
            >
              <SparklesIcon className="size-3.5" strokeWidth={1.75} />
              AI
            </Button>

            <Button
              variant={rightPanel === "scan" ? "secondary" : "ghost"}
              size="sm"
              disabled={isScanning}
              onClick={handleScan}
              className="h-8 gap-1.5 rounded-md px-2.5 text-xs font-medium"
            >
              {isScanning ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <ScanSearchIcon className="size-3.5" strokeWidth={1.75} />
              )}
              Scan
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 gap-1 rounded-md px-2.5 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
                >
                  <PlusIcon className="size-3.5" strokeWidth={2} />
                  Insert
                  <ChevronDownIcon className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={() =>
                    editor
                      ?.chain()
                      .focus()
                      .insertContent({
                        type: "heading",
                        attrs: { level: 2 },
                        content: [{ type: "text", text: "New section" }],
                      })
                      .run()
                  }
                >
                  Section heading
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    editor
                      ?.chain()
                      .focus()
                      .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                      .run()
                  }
                >
                  <TableIcon className="size-3.5" />
                  Table (3×3)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => imageInputRef.current?.click()}
                >
                  <ImageIcon className="size-3.5" />
                  Image
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => editor?.chain().focus().setPageBreak().run()}
                >
                  Page break
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setHeaderFooterOpen(true)}>
                  Header & footer
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Paper Canvas hosting live Tiptap EditorContent */}
          <div
            className={cn(
              "mx-auto mb-28 min-h-[760px] w-full max-w-[780px] rounded-xl border border-border bg-card px-6 py-10 shadow-xs sm:px-14 sm:py-12",
              fontClass,
            )}
            style={{ fontSize: `${Math.max(13, doc.fontSize + 4)}px` }}
          >
            {doc.headerFooter &&
              (doc.headerFooter.headerLeft || doc.headerFooter.headerRight) && (
                <div className="mb-6 flex justify-between border-b border-border/60 pb-2 font-sans text-[11px] text-muted-foreground">
                  <span>{doc.headerFooter.headerLeft}</span>
                  <span>{doc.headerFooter.headerRight}</span>
                </div>
              )}

            <input
              value={doc.metaLine}
              onChange={(e) =>
                actions.docChanged({ ...doc, metaLine: e.target.value }, false)
              }
              aria-label="Document metadata line"
              className="mb-6 w-full bg-transparent font-sans text-xs text-muted-foreground outline-none"
            />

            <EditorContent editor={editor} />

            {doc.headerFooter &&
              (doc.headerFooter.footerLeft || doc.headerFooter.footerRight) && (
                <div className="mt-10 flex justify-between border-t border-border/60 pt-2 font-sans text-[11px] text-muted-foreground">
                  <span>{doc.headerFooter.footerLeft}</span>
                  <span>{doc.headerFooter.footerRight}</span>
                </div>
              )}
          </div>

          {/* Floating Edit with AI Card (Figcraft 02h) */}
          {isAiFloatOpen && (
            <form
              onSubmit={handleAiEdit}
              className="sticky bottom-4 z-20 mx-auto w-full max-w-[680px] rounded-2xl border border-border bg-card p-4 shadow-[0_16px_40px_-12px_rgb(0_0_0/0.25)] dark:shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)]"
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  <SparklesIcon className="size-4" strokeWidth={1.75} />
                  Edit with AI
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground"
                  onClick={() => actions.aiFloatToggled(false)}
                  aria-label="Close AI edit"
                >
                  <XIcon className="size-4" />
                </Button>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiScope("document")}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    aiScope === "document"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted/50",
                  )}
                >
                  Whole document
                </button>
                <button
                  type="button"
                  onClick={() => setAiScope("block")}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium transition-colors",
                    aiScope === "block"
                      ? "bg-muted text-foreground"
                      : "text-muted-foreground hover:bg-muted/50",
                  )}
                >
                  Paragraph {selectedParaNum} selected
                </button>
              </div>

              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask AI to edit this document… (e.g. 'Tighten the thesis statement and add a counter-argument')"
                className="mt-3 w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />

              <div className="mt-2 flex items-center justify-between">
                <select
                  value={aiModelId}
                  onChange={(e) => setAiModelId(e.target.value)}
                  aria-label="AI model"
                  className="h-8 rounded-full bg-transparent px-2 text-xs text-muted-foreground outline-none hover:bg-muted"
                >
                  {models
                    .filter((m) => !m.locked)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <Button
                  type="submit"
                  size="icon"
                  disabled={!aiPrompt.trim() || isAiEditing}
                  className="rounded-full"
                  aria-label="Apply AI edit"
                >
                  {isAiEditing ? (
                    <Loader2Icon className="size-4 animate-spin" />
                  ) : (
                    <ArrowUpIcon className="size-4" strokeWidth={1.75} />
                  )}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Slide-over Scan / Humanizer Panel */}
        {rightPanel === "scan" && <ScanResultsPanel />}
        {rightPanel === "humanize" && <HumanizerPanel />}
      </div>

      {/* Header & Footer Dialog */}
      <Dialog open={headerFooterOpen} onOpenChange={setHeaderFooterOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Header & footer</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">
                  Header left
                </Label>
                <Input
                  value={hfDraft.headerLeft}
                  onChange={(e) =>
                    setHfDraft((s) => ({ ...s, headerLeft: e.target.value }))
                  }
                  placeholder="Running head"
                  className="mt-1 h-9 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">
                  Header right
                </Label>
                <Input
                  value={hfDraft.headerRight}
                  onChange={(e) =>
                    setHfDraft((s) => ({ ...s, headerRight: e.target.value }))
                  }
                  placeholder="Page number"
                  className="mt-1 h-9 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">
                  Footer left
                </Label>
                <Input
                  value={hfDraft.footerLeft}
                  onChange={(e) =>
                    setHfDraft((s) => ({ ...s, footerLeft: e.target.value }))
                  }
                  placeholder="Student ID"
                  className="mt-1 h-9 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">
                  Footer right
                </Label>
                <Input
                  value={hfDraft.footerRight}
                  onChange={(e) =>
                    setHfDraft((s) => ({ ...s, footerRight: e.target.value }))
                  }
                  placeholder="Course code"
                  className="mt-1 h-9 text-sm"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => setHeaderFooterOpen(false)}
            >
              Cancel
            </Button>
            <Button
              className="rounded-full"
              onClick={() => {
                actions.docChanged(
                  {
                    ...doc,
                    headerFooter: {
                      headerLeft: hfDraft.headerLeft,
                      headerCenter: "",
                      headerRight: hfDraft.headerRight,
                      footerLeft: hfDraft.footerLeft,
                      footerCenter: "",
                      footerRight: hfDraft.footerRight,
                      differentFirstPage: false,
                      differentOddEven: false,
                      showPageNumbers: true,
                      startNumber: 1,
                    },
                  },
                  false,
                );
                setHeaderFooterOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
