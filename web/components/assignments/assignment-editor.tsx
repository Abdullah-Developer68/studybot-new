"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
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
import { cn } from "@/lib/utils";
import type {
  AiScanResult,
  AssignmentDetail,
  AssignmentDoc,
  DocBlock,
  DocBlockType,
  SentenceScore,
} from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentSaveState,
  useAssignmentsActions,
  useCanRedo,
  useCanUndo,
  useEditorRightPanel,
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

// Renders a paragraph with inline sentence-level AI highlight spans (red >= 70%, amber 35-69%)
function HighlightedText({
  text,
  flagged,
}: {
  text: string;
  flagged: SentenceScore[];
}) {
  if (!flagged.length) return <>{text}</>;

  const ranges: Array<{ start: number; end: number; score: number }> = [];
  for (const item of flagged) {
    const snippet = item.sentence.trim();
    if (!snippet) continue;
    const idx = text.indexOf(snippet);
    if (idx >= 0) {
      ranges.push({ start: idx, end: idx + snippet.length, score: item.score });
    }
  }
  if (ranges.length === 0) return <>{text}</>;

  ranges.sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  ranges.forEach((r, i) => {
    if (r.start < cursor) return;
    if (r.start > cursor) {
      parts.push(<span key={`t-${i}`}>{text.slice(cursor, r.start)}</span>);
    }
    const isAi = r.score >= 70;
    parts.push(
      <mark
        key={`h-${i}`}
        title={`${r.score}% AI`}
        className={cn(
          "rounded-xs px-0.5 text-inherit",
          isAi
            ? "bg-red-500/15 underline decoration-red-400/70 decoration-2 underline-offset-4 dark:bg-red-500/25"
            : "bg-amber-500/15 underline decoration-amber-400/70 decoration-2 underline-offset-4 dark:bg-amber-500/25",
        )}
      >
        {text.slice(r.start, r.end)}
      </mark>,
    );
    cursor = r.end;
  });

  if (cursor < text.length) {
    parts.push(<span key="tail">{text.slice(cursor)}</span>);
  }
  return <>{parts}</>;
}

// Assignment rich document editor matching Figcraft 02, 02e, 02f, 02h, 02i
export function AssignmentEditor({ assignmentId }: { assignmentId: string }) {
  const assignment = useActiveAssignment();
  const saveState = useAssignmentSaveState();
  const rightPanel = useEditorRightPanel();
  const isAiFloatOpen = useIsAiFloatOpen();
  const selectedBlockId = useSelectedBlockId();
  const isScanning = useIsScanning();
  const isAiEditing = useIsAiEditing();
  const canUndo = useCanUndo();
  const canRedo = useCanRedo();
  const actions = useAssignmentsActions();
  const { sheetOpened, shareDialogOpened } = useUIActions();
  const userActions = useUserActions();
  const models = useModels();
  const defaultModel = useSelectedModel();

  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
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

  useEffect(() => {
    let active = true;
    api
      .get<{ assignment: AssignmentDetail }>(`/assignments/${assignmentId}`)
      .then(({ data }) => {
        if (!active) return;
        actions.activeAssignmentLoaded(data.assignment);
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

  // Debounced autosave whenever doc or metadata becomes unsaved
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
  const selectedBlock =
    doc.blocks.find((b) => b.id === selectedBlockId) ?? doc.blocks[0];
  const flaggedSentences = assignment.latestScan?.flaggedSentences ?? [];

  const updateBlock = (blockId: string, patch: Partial<DocBlock>) => {
    const nextDoc: AssignmentDoc = {
      ...doc,
      blocks: doc.blocks.map((b) =>
        b.id === blockId ? { ...b, ...patch } : b,
      ),
    };
    actions.docChanged(nextDoc, false);
  };

  const insertBlock = (type: DocBlockType) => {
    const newBlock: DocBlock =
      type === "table"
        ? {
            id: crypto.randomUUID(),
            type: "table",
            text: "",
            rows: [
              ["Column 1", "Column 2", "Column 3"],
              ["Data A", "Data B", "Data C"],
            ],
          }
        : type === "image"
          ? {
              id: crypto.randomUUID(),
              type: "image",
              text: "Figure 1: Diagram caption",
              imageAlt: "Inserted figure",
            }
          : type === "page_break"
            ? { id: crypto.randomUUID(), type: "page_break", text: "" }
            : {
                id: crypto.randomUUID(),
                type,
                text:
                  type === "heading"
                    ? "New section heading"
                    : "New paragraph text…",
              };

    const idx = doc.blocks.findIndex((b) => b.id === selectedBlockId);
    const nextBlocks = [...doc.blocks];
    nextBlocks.splice(idx >= 0 ? idx + 1 : nextBlocks.length, 0, newBlock);
    actions.docChanged({ ...doc, blocks: nextBlocks }, true);
    actions.blockSelected(newBlock.id);
    if (type !== "page_break" && type !== "table") {
      setEditingBlockId(newBlock.id);
    }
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
          blockId: selectedBlock?.id,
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

  const selectedParagraphNumber =
    doc.blocks
      .filter((b) => b.type === "paragraph")
      .findIndex((b) => b.id === selectedBlock?.id) + 1;

  const fontClass =
    doc.font === "Source Serif 4" ||
    doc.font === "Times New Roman" ||
    doc.font === "Georgia"
      ? "font-serif"
      : "font-sans";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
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
          {assignment.wordCount.toLocaleString()}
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

      {/* Main workspace: Document + optional Scan / Humanizer slide-over */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto bg-background/50 px-3 py-4 sm:px-6">
          {/* Formatting & Action Toolbar */}
          <div className="mx-auto mb-4 flex w-full max-w-[780px] flex-wrap items-center gap-1 rounded-xl border border-border bg-card px-2 py-1.5 shadow-xs">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={!canUndo}
              onClick={actions.undoPerformed}
              aria-label="Undo"
            >
              <Undo2Icon className="size-4" strokeWidth={1.75} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={!canRedo}
              onClick={actions.redoPerformed}
              aria-label="Redo"
            >
              <Redo2Icon className="size-4" strokeWidth={1.75} />
            </Button>

            <span className="mx-1 h-4 w-px bg-border" />

            <select
              aria-label="Text style"
              value={selectedBlock?.type ?? "paragraph"}
              onChange={(e) =>
                selectedBlock &&
                updateBlock(selectedBlock.id, {
                  type: e.target.value as DocBlockType,
                })
              }
              className="h-8 rounded-md bg-transparent px-2 text-xs font-medium outline-none hover:bg-muted"
            >
              <option value="paragraph">Text</option>
              <option value="title">Title</option>
              <option value="heading">Heading</option>
              <option value="bullet">Bullet</option>
              <option value="numbered">Numbered</option>
            </select>

            <select
              aria-label="Font family"
              value={doc.font}
              onChange={(e) =>
                actions.docChanged({ ...doc, font: e.target.value }, true)
              }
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
              onChange={(e) =>
                actions.docChanged(
                  { ...doc, fontSize: Number(e.target.value) },
                  true,
                )
              }
              className="hidden h-8 rounded-md bg-transparent px-1.5 text-xs font-medium outline-none hover:bg-muted md:inline-block"
            >
              {[10, 11, 12, 13, 14].map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>

            <span className="mx-1 hidden h-4 w-px bg-border sm:inline-block" />

            <Button
              variant={selectedBlock?.bold ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, { bold: !selectedBlock.bold })
              }
              aria-label="Bold"
            >
              <BoldIcon className="size-3.5" strokeWidth={2} />
            </Button>
            <Button
              variant={selectedBlock?.italic ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, { italic: !selectedBlock.italic })
              }
              aria-label="Italic"
            >
              <ItalicIcon className="size-3.5" strokeWidth={2} />
            </Button>
            <Button
              variant={selectedBlock?.underline ? "secondary" : "ghost"}
              size="icon"
              className="size-8"
              onClick={() =>
                selectedBlock &&
                updateBlock(selectedBlock.id, {
                  underline: !selectedBlock.underline,
                })
              }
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
                    selectedBlock?.align === align ? "secondary" : "ghost"
                  }
                  size="icon"
                  className="size-8"
                  onClick={() =>
                    selectedBlock && updateBlock(selectedBlock.id, { align })
                  }
                  aria-label={`Align ${align}`}
                >
                  <Icon className="size-3.5" strokeWidth={1.75} />
                </Button>
              ))}
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => insertBlock("bullet")}
                aria-label="Bullet list"
              >
                <ListIcon className="size-3.5" strokeWidth={1.75} />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => insertBlock("numbered")}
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
                <DropdownMenuItem onClick={() => insertBlock("heading")}>
                  Section heading
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => insertBlock("paragraph")}>
                  Paragraph
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => insertBlock("table")}>
                  <TableIcon className="size-3.5" />
                  Table
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => insertBlock("image")}>
                  <ImageIcon className="size-3.5" />
                  Figure placeholder
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => insertBlock("page_break")}>
                  Page break
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setHeaderFooterOpen(true)}>
                  Header & footer
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Paper Canvas */}
          <div
            className={cn(
              "mx-auto mb-28 min-h-[760px] w-full max-w-[780px] rounded-xl border border-border bg-card px-6 py-10 shadow-xs sm:px-14 sm:py-12",
              fontClass,
            )}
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

            <div className="flex flex-col gap-5">
              {doc.blocks.map((block) => {
                const isSelected = block.id === selectedBlockId;
                const isEditing = editingBlockId === block.id;

                if (block.type === "page_break") {
                  return (
                    <div
                      key={block.id}
                      onClick={() => actions.blockSelected(block.id)}
                      className="my-2 flex items-center gap-3 text-xs text-muted-foreground"
                    >
                      <span className="h-px flex-1 border-t border-dashed border-border" />
                      Page break
                      <span className="h-px flex-1 border-t border-dashed border-border" />
                    </div>
                  );
                }

                if (block.type === "table") {
                  return (
                    <div
                      key={block.id}
                      onClick={() => actions.blockSelected(block.id)}
                      className="overflow-x-auto rounded-md border border-border font-sans text-xs"
                    >
                      <table className="w-full border-collapse">
                        <tbody>
                          {(block.rows ?? []).map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className="border-t border-border first:border-t-0"
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="border-r border-border p-2 last:border-r-0"
                                >
                                  <input
                                    value={cell}
                                    onChange={(e) => {
                                      const nextRows = (block.rows ?? []).map(
                                        (r, ri) =>
                                          ri === rIdx
                                            ? r.map((c, ci) =>
                                                ci === cIdx
                                                  ? e.target.value
                                                  : c,
                                              )
                                            : r,
                                      );
                                      updateBlock(block.id, { rows: nextRows });
                                    }}
                                    className="w-full bg-transparent outline-none"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                }

                const textStyles = cn(
                  "w-full rounded-md px-1 py-0.5 transition-colors",
                  block.align === "center" && "text-center",
                  block.align === "right" && "text-right",
                  block.bold && "font-bold",
                  block.italic && "italic",
                  block.underline && "underline",
                  block.type === "title" &&
                    "text-[26px] leading-[1.25] font-bold tracking-tight",
                  block.type === "heading" &&
                    "mt-2 text-[17px] leading-snug font-semibold",
                  block.type === "paragraph" && "text-[15px] leading-[1.85]",
                  block.type === "bullet" &&
                    "pl-5 text-[15px] leading-[1.75] before:mr-2 before:content-['•']",
                  block.type === "numbered" &&
                    "pl-5 text-[15px] leading-[1.75]",
                  isSelected && !isEditing && "bg-muted/30",
                );

                return (
                  <div
                    key={block.id}
                    onClick={() => {
                      actions.blockSelected(block.id);
                      setEditingBlockId(block.id);
                    }}
                    className="group relative"
                  >
                    {isEditing ? (
                      <textarea
                        autoFocus
                        rows={Math.max(
                          2,
                          Math.ceil((block.text.length || 40) / 72),
                        )}
                        value={block.text}
                        onChange={(e) =>
                          updateBlock(block.id, { text: e.target.value })
                        }
                        onBlur={() => setEditingBlockId(null)}
                        className={cn(
                          textStyles,
                          "resize-none bg-muted/40 outline-none ring-1 ring-ring/40",
                        )}
                      />
                    ) : (
                      <div className={cn(textStyles, "cursor-text")}>
                        {block.type === "paragraph" ? (
                          <HighlightedText
                            text={block.text || "Click to write…"}
                            flagged={flaggedSentences}
                          />
                        ) : (
                          block.text || "Click to edit…"
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => insertBlock("paragraph")}
                className="mt-2 self-start rounded-md px-2 py-1 font-sans text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                + Add paragraph
              </button>
            </div>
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
                  {selectedParagraphNumber > 0
                    ? `Paragraph ${selectedParagraphNumber} selected`
                    : "Selected block"}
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
                  true,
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
