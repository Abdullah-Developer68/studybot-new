"use client";

import Link from "next/link";
import {
  CheckIcon,
  ChevronRightIcon,
  DownloadIcon,
  Loader2Icon,
  MenuIcon,
  ShareIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import {
  useActiveAssignment,
  useAssignmentSaveState,
  useAssignmentsActions,
} from "@/zustand/stores/assignments-store";
import { useExportActions } from "@/zustand/stores/export-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { useSaveNow } from "./use-assignment-saving";

function SaveBadge() {
  const saveState = useAssignmentSaveState();
  const saveNow = useSaveNow();

  if (saveState === "error") {
    return (
      <button
        type="button"
        onClick={() => void saveNow()}
        className="inline-flex shrink-0 items-center rounded-full bg-destructive/10 px-2 py-0.5 text-[11.5px] font-medium text-destructive hover:bg-destructive/20"
      >
        <span className="hidden sm:inline">Save failed ·&nbsp;</span>Retry
      </button>
    );
  }
  return (
    <span className="hidden shrink-0 items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-muted-foreground md:inline-flex">
      {saveState === "saving" && (
        <Loader2Icon className="size-3 animate-spin" />
      )}
      {saveState === "saved" && <CheckIcon className="size-3" />}
      {{ saving: "Saving", saved: "Saved", unsaved: "Unsaved" }[saveState]}
    </span>
  );
}

// Title, save state, sharing and export of the open assignment
export function EditorHeader() {
  const assignment = useActiveAssignment();
  const actions = useAssignmentsActions();
  const { sheetOpened, shareDialogOpened } = useUIActions();
  const { exportOpened } = useExportActions();
  const saveNow = useSaveNow();
  if (!assignment) return null;

  const share = async () => {
    actions.problemShown(null);
    if (!(await saveNow())) return;
    try {
      const { data } = await api.post<{ url: string }>("/share", {
        assignmentId: assignment.id,
      });
      shareDialogOpened(data.url, assignment.title);
    } catch (err) {
      actions.problemShown(
        apiErrorMessage(err, "Could not create a share link."),
      );
    }
  };

  const openExport = async () => {
    actions.problemShown(null);
    if (!(await saveNow())) return;
    exportOpened({
      kind: "assignment",
      id: assignment.id,
      title: assignment.title,
      course: assignment.course,
      templateId: assignment.templateId,
      importedFrom: assignment.importedFrom,
      fieldValues: assignment.fieldValues,
    });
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
          href="/assignments"
          className="hidden text-muted-foreground hover:text-foreground sm:inline"
        >
          Assignments
        </Link>
        <ChevronRightIcon className="hidden size-3.5 text-muted-foreground sm:inline" />
        <input
          value={assignment.title}
          onChange={(e) => actions.titleChanged(e.target.value)}
          maxLength={200}
          placeholder="Untitled assignment"
          aria-label="Assignment title"
          className="min-w-0 flex-1 truncate bg-transparent font-medium outline-none sm:max-w-[280px]"
        />
        <SaveBadge />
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
        onClick={share}
        aria-label="Share"
        className="h-8 gap-1.5 rounded-full border-input bg-card px-2.5 text-[13px] sm:px-3 dark:bg-card"
      >
        <ShareIcon className="size-3.5" strokeWidth={1.75} />
        <span className="hidden sm:inline">Share</span>
      </Button>
      <Button
        onClick={openExport}
        className="h-8 gap-1.5 rounded-full px-3.5 text-[13px]"
      >
        <DownloadIcon className="size-3.5" strokeWidth={1.75} />
        Export
      </Button>
    </header>
  );
}
