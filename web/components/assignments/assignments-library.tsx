"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDownIcon,
  EllipsisVerticalIcon,
  FileUpIcon,
  Loader2Icon,
  MenuIcon,
  PencilLineIcon,
  PlusIcon,
  ShareIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMounted } from "@/hooks/use-media-query";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { TEMPLATE_ACCEPT } from "@/lib/file-kinds";
import { cn } from "@/lib/utils";
import type { AssignmentStatus, AssignmentSummary } from "@/types/assignment";
import {
  useAssignmentCourseFilter,
  useAssignments,
  useAssignmentsActions,
  useAssignmentSearchQuery,
  useAssignmentSortBy,
  useAssignmentStatusFilter,
} from "@/zustand/stores/assignments-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { AiScoreRing } from "./ai-score-ring";

const STATUS_TABS: Array<{ key: "all" | AssignmentStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "in_progress", label: "In progress" },
  { key: "draft", label: "Drafts" },
  { key: "submitted", label: "Submitted" },
];

const PAGE_SIZE = 9;

function statusBadge(status: AssignmentStatus) {
  if (status === "submitted") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium">
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Submitted
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium">
        <span className="size-1.5 rounded-full bg-foreground" />
        In progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
      <span className="size-1.5 rounded-full bg-muted-foreground" />
      Draft
    </span>
  );
}

function formatDate(iso: string, mounted: boolean) {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return "—";
  if (mounted) {
    const diffMs = Date.now() - ts;
    if (diffMs >= 0) {
      const mins = Math.max(1, Math.floor(diffMs / 60000));
      if (mins < 60) return `${mins} min ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs}h ago`;
      const days = Math.floor(hrs / 24);
      if (days === 1) return "Yesterday";
    }
  }
  return new Date(ts).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

// Assignments library table matching Figcraft 07 Assignments
export function AssignmentsLibrary() {
  const router = useRouter();
  const mounted = useMounted();
  const items = useAssignments();
  const query = useAssignmentSearchQuery().trim().toLowerCase();
  const statusFilter = useAssignmentStatusFilter();
  const courseFilter = useAssignmentCourseFilter();
  const sortBy = useAssignmentSortBy();
  const actions = useAssignmentsActions();
  const { sheetOpened, shareDialogOpened } = useUIActions();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const courses = Array.from(
    new Set(items.map((i) => i.course).filter(Boolean) as string[]),
  );

  const counts = {
    all: items.length,
    in_progress: items.filter((i) => i.status === "in_progress").length,
    draft: items.filter((i) => i.status === "draft").length,
    submitted: items.filter((i) => i.status === "submitted").length,
  };

  const filtered = items
    .filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (courseFilter !== "all" && item.course !== courseFilter) return false;
      if (
        query &&
        !item.title.toLowerCase().includes(query) &&
        !(item.course?.toLowerCase().includes(query) ?? false)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title);
      if (sortBy === "ai_score") return (b.aiScore ?? -1) - (a.aiScore ?? -1);
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );

  const handleNew = async () => {
    if (creating) return;
    setError(null);
    setCreating(true);
    try {
      const { data } = await api.post<{ assignment: AssignmentSummary }>(
        "/assignments",
        { title: "Untitled assignment" },
      );
      actions.assignmentAdded(data.assignment);
      router.push(`/assignments/${data.assignment.id}`);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not create a new assignment."));
    } finally {
      setCreating(false);
    }
  };

  // Opens a Word file or PDF with its layout kept
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || isImporting) return;
    setError(null);
    setIsImporting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post<{ assignment: AssignmentSummary }>(
        "/assignments/import",
        form,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      actions.assignmentAdded(data.assignment);
      router.push(`/assignments/${data.assignment.id}`);
    } catch (err) {
      setError(apiErrorMessage(err, "This file could not be opened."));
    } finally {
      setIsImporting(false);
    }
  };

  const handleShare = async (item: AssignmentSummary) => {
    setError(null);
    try {
      const { data } = await api.post<{ url: string }>("/share", {
        assignmentId: item.id,
      });
      shareDialogOpened(data.url, item.title);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not create a share link."));
    }
  };

  const handleDelete = async (id: string) => {
    if (deletingId === id) return;
    setError(null);
    setDeletingId(id);
    try {
      await api.delete(`/assignments/${id}`);
      actions.assignmentRemoved(id);
    } catch (err) {
      setError(apiErrorMessage(err, "Could not delete assignment."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-3 sm:px-5">
        <Button
          variant="ghost"
          size="icon-lg"
          className="sm:hidden"
          aria-label="Open sidebar"
          onClick={sheetOpened}
        >
          <MenuIcon className="size-5" strokeWidth={1.75} />
        </Button>

        <h1 className="flex-1 text-[15px] font-medium sm:text-sm">
          Assignments
        </h1>

        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] sm:inline-flex dark:bg-card"
            >
              Sort:{" "}
              {sortBy === "updated"
                ? "Last edited"
                : sortBy === "title"
                  ? "Name"
                  : "AI score"}
              <ChevronDownIcon className="size-3.5" strokeWidth={1.75} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                actions.sortByChanged("updated");
                setPage(1);
              }}
            >
              Last edited
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                actions.sortByChanged("title");
                setPage(1);
              }}
            >
              Name
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                actions.sortByChanged("ai_score");
                setPage(1);
              }}
            >
              AI score
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <input
          ref={fileRef}
          type="file"
          accept={TEMPLATE_ACCEPT}
          onChange={handleImport}
          aria-label="Open a file"
          className="hidden"
        />
        <Button
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={isImporting}
          aria-label="Open a file"
          className="h-8 gap-1.5 rounded-full border-input bg-card px-2.5 text-[13px] sm:px-3 dark:bg-card"
        >
          {isImporting ? (
            <Loader2Icon className="size-3.5 animate-spin" />
          ) : (
            <FileUpIcon className="size-3.5" strokeWidth={1.75} />
          )}
          <span className="hidden sm:inline">
            {isImporting ? "Opening…" : "Open a file"}
          </span>
        </Button>
        <Button
          onClick={handleNew}
          disabled={creating}
          className="h-8 gap-1.5 rounded-full px-3.5 text-[13px]"
        >
          <PlusIcon className="size-3.5" strokeWidth={1.75} />
          {creating ? "Creating…" : "New assignment"}
        </Button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-0.5 hover:bg-destructive/15"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center rounded-lg border border-border bg-background p-0.5">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      actions.statusFilterChanged(tab.key);
                      setPage(1);
                    }}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] transition-colors",
                      active
                        ? "bg-card font-medium text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                    <span className="text-xs text-muted-foreground">
                      {counts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <div className="hidden items-center gap-3 md:flex">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-red-600" />
                  AI
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-amber-500" />
                  Mixed
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-600" />
                  Human
                </span>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className="h-8 gap-1.5 rounded-full border-input bg-card px-3 text-xs text-foreground dark:bg-card"
                  >
                    Course:{" "}
                    {courseFilter === "all" ? "All courses" : courseFilter}
                    <ChevronDownIcon className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      actions.courseFilterChanged("all");
                      setPage(1);
                    }}
                  >
                    All courses
                  </DropdownMenuItem>
                  {courses.map((c) => (
                    <DropdownMenuItem
                      key={c}
                      onClick={() => {
                        actions.courseFilterChanged(c);
                        setPage(1);
                      }}
                    >
                      {c}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-[13.5px]">
                <thead>
                  <tr className="border-b border-border bg-background/60 text-left text-xs font-medium text-muted-foreground">
                    <th className="py-3 pr-3 pl-4 font-medium">Assignment</th>
                    <th className="px-3 py-3 font-medium">Course</th>
                    <th className="px-3 py-3 font-medium">Template</th>
                    <th className="px-3 py-3 font-medium">AI score</th>
                    <th className="px-3 py-3 font-medium">Words</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Last edited</th>
                    <th className="w-10 pr-3 pl-1" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pageItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-12 text-center text-sm text-muted-foreground"
                      >
                        No assignments match your filters.
                      </td>
                    </tr>
                  ) : (
                    pageItems.map((item) => (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-muted/40"
                      >
                        <td className="py-3 pr-3 pl-4">
                          <Link
                            href={`/assignments/${item.id}`}
                            className="flex items-center gap-2.5 font-medium text-foreground hover:underline"
                          >
                            <Image
                              src={
                                item.fileFormat === "pdf"
                                  ? "/icons/files/pdf.svg"
                                  : "/icons/files/word.svg"
                              }
                              alt={item.fileFormat}
                              width={22}
                              height={22}
                              className="size-[22px] shrink-0"
                            />
                            <span className="max-w-[230px] truncate">
                              {item.title}
                            </span>
                          </Link>
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          {item.course || "—"}
                        </td>
                        <td className="px-3 py-3 text-muted-foreground">
                          <span className="block max-w-[180px] truncate">
                            {item.templateName || "Blank document"}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          {item.aiScore !== null ? (
                            <span className="inline-flex items-center gap-2 font-mono text-xs font-medium">
                              <AiScoreRing
                                aiPct={item.aiScore}
                                mixedPct={item.mixedScore ?? 0}
                                size={22}
                                strokeWidth={3}
                              />
                              {item.aiScore}%
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              Not scanned
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-muted-foreground">
                          {item.wordCount.toLocaleString()}
                        </td>
                        <td className="px-3 py-3">
                          {statusBadge(item.status)}
                        </td>
                        <td className="px-3 py-3 text-xs text-muted-foreground">
                          {formatDate(item.updatedAt, mounted)}
                        </td>
                        <td className="pr-3 pl-1 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground"
                                aria-label="Row actions"
                              >
                                <EllipsisVerticalIcon className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              <DropdownMenuItem
                                onClick={() =>
                                  router.push(`/assignments/${item.id}`)
                                }
                              >
                                <PencilLineIcon className="size-4" />
                                Open editor
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleShare(item)}
                              >
                                <ShareIcon className="size-4" />
                                Share
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                disabled={deletingId === item.id}
                                onClick={() => handleDelete(item.id)}
                              >
                                <Trash2Icon className="size-4" />
                                {deletingId === item.id
                                  ? "Deleting…"
                                  : "Delete"}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-muted-foreground">
              <span>
                Showing {pageItems.length} of {filtered.length}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-7 rounded-md px-3 text-xs"
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 rounded-md px-3 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
