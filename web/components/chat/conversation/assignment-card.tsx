"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ChevronDownIcon,
  DownloadIcon,
  Loader2Icon,
  PencilLineIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { AssignmentDetail } from "@/types/assignment";
import { useMessage } from "@/zustand/stores/conversation-store";
import { useExportActions } from "@/zustand/stores/export-store";
import { AnswerText } from "./answer-text";

// An assignment written with the "@Assignment" command
export function AssignmentCard({ id }: { id: string }) {
  const message = useMessage(id);
  const { exportOpened } = useExportActions();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (message?.role !== "assistant" || !message.assignment) return null;
  const { assignment } = message;

  // It may have been edited in Write since, so the export starts from what is saved now
  const openExport = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const { data } = await api.get<{ assignment: AssignmentDetail }>(
        `/assignments/${assignment.id}`,
      );
      const { title, course, templateId, importedFrom, fieldValues } =
        data.assignment;
      exportOpened({
        kind: "assignment",
        id: assignment.id,
        title,
        course,
        templateId,
        importedFrom,
        fieldValues,
      });
    } catch (err) {
      setError(apiErrorMessage(err, "The assignment could not be opened."));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <article
      aria-label={assignment.title}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
          <PencilLineIcon className="size-4" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1 basis-40 leading-snug">
          <p className="truncate text-sm font-medium">{assignment.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {assignment.templateName ?? "No template"} ·{" "}
            {assignment.wordCount.toLocaleString("en-GB")} words
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={isLoading}
            onClick={openExport}
            className="gap-1.5 rounded-full"
          >
            {isLoading ? (
              <Loader2Icon className="size-3.5 animate-spin" />
            ) : (
              <DownloadIcon className="size-3.5" strokeWidth={1.75} />
            )}
            Export
          </Button>
          <Button asChild size="sm" className="gap-1.5 rounded-full">
            <Link href={`/assignments/${assignment.id}`}>Open in Write</Link>
          </Button>
        </div>
      </header>

      {(message.isCutOff || error) && (
        <p
          role="status"
          className={cn(
            "border-b border-border px-4 py-2 text-xs",
            error ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {error ??
            "The model stopped early, so the end may be missing. Regenerate it or finish it in Write."}
        </p>
      )}

      <div className="relative px-4 pt-3 sm:px-5">
        <div className={cn("overflow-hidden", !isExpanded && "max-h-72")}>
          <AnswerText text={message.text} className="pb-3" />
        </div>
        {!isExpanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-card to-transparent" />
        )}
      </div>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-center gap-1.5 border-t border-border py-2 text-xs text-muted-foreground hover:text-foreground"
      >
        <ChevronDownIcon
          className={cn("size-3.5", isExpanded && "rotate-180")}
          strokeWidth={1.75}
        />
        {isExpanded ? "Show less" : "Show the whole text"}
      </button>
    </article>
  );
}
