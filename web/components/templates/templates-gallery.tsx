"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  EllipsisIcon,
  FilePlus2Icon,
  LayoutGridIcon,
  ListIcon,
  Loader2Icon,
  MenuIcon,
  PencilLineIcon,
  PlusIcon,
  StarIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { TEMPLATE_ACCEPT } from "@/lib/file-kinds";
import { cn } from "@/lib/utils";
import type { AssignmentSummary } from "@/types/assignment";
import type { TemplateCategory, TemplateItem } from "@/types/template";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import {
  useIsTemplateCreateOpen,
  useIsTemplateGuideOpen,
  useIsTemplateUploadOpen,
  useTemplateCategoryFilter,
  useTemplates,
  useTemplatesActions,
  useTemplateSearchQuery,
  useTemplateSortBy,
  useTemplateStarredOnly,
  useTemplateViewMode,
} from "@/zustand/stores/templates-store";
import { useUIActions } from "@/zustand/stores/ui-store";

const CATEGORIES: Array<{ key: "all" | TemplateCategory; label: string }> = [
  { key: "all", label: "All" },
  { key: "essay", label: "Essays" },
  { key: "lab_report", label: "Lab reports" },
  { key: "report", label: "Reports" },
  { key: "cover_page", label: "Cover pages" },
];

const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  essay: "Essays",
  lab_report: "Lab reports",
  report: "Reports",
  cover_page: "Cover pages",
};

// Miniature document page wireframe thumbnail matching Figcraft 03 Templates
function TemplateThumbnail({ category }: { category: TemplateCategory }) {
  return (
    <div className="mx-auto flex h-[156px] w-[124px] flex-col gap-2 rounded-md border border-border/80 bg-card p-3.5 shadow-xs">
      {category === "cover_page" ? (
        <div className="my-auto flex flex-col items-center gap-2">
          <span className="h-1.5 w-14 rounded-full bg-muted-foreground/45" />
          <span className="h-1 w-10 rounded-full bg-muted-foreground/25" />
          <span className="h-1 w-8 rounded-full bg-muted-foreground/20" />
        </div>
      ) : category === "lab_report" ? (
        <>
          <span className="h-1.5 w-14 rounded-full bg-muted-foreground/45" />
          <span className="h-1 w-full rounded-full bg-muted-foreground/20" />
          <span className="h-1 w-4/5 rounded-full bg-muted-foreground/20" />
          <div className="mt-1 grid grid-cols-3 gap-px border border-border bg-border">
            {Array.from({ length: 6 }).map((_, i) => (
              <span key={i} className="h-3 bg-card" />
            ))}
          </div>
          <span className="mt-auto h-1.5 w-10 rounded-full bg-muted-foreground/35" />
        </>
      ) : (
        <>
          <span className="mx-auto mt-1 h-1.5 w-16 rounded-full bg-muted-foreground/45" />
          <span className="mx-auto h-1 w-10 rounded-full bg-muted-foreground/25" />
          <span className="mt-2 h-1 w-full rounded-full bg-muted-foreground/20" />
          <span className="h-1 w-11/12 rounded-full bg-muted-foreground/20" />
          <span className="h-1 w-4/5 rounded-full bg-muted-foreground/20" />
          <span className="mt-1 h-1 w-full rounded-full bg-muted-foreground/15" />
          <span className="h-1 w-3/4 rounded-full bg-muted-foreground/15" />
        </>
      )}
    </div>
  );
}

const MAX_TEMPLATE_FILE_BYTES = 10 * 1024 * 1024;

function getApiErrorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.error?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

// Templates gallery matching Figcraft 03 Templates & 08 All templates
export function TemplatesGallery() {
  const router = useRouter();
  const templates = useTemplates();
  const query = useTemplateSearchQuery().trim().toLowerCase();
  const categoryFilter = useTemplateCategoryFilter();
  const starredOnly = useTemplateStarredOnly();
  const sortBy = useTemplateSortBy();
  const viewMode = useTemplateViewMode();
  const isUploadOpen = useIsTemplateUploadOpen();
  const isCreateOpen = useIsTemplateCreateOpen();
  const isGuideOpen = useIsTemplateGuideOpen();
  const actions = useTemplatesActions();
  const { assignmentAdded } = useAssignmentsActions();
  const { sheetOpened } = useUIActions();

  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState<TemplateCategory>("essay");
  const [submitting, setSubmitting] = useState(false);
  const [usingTemplateId, setUsingTemplateId] = useState<string | null>(null);
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [uploadCategory, setUploadCategory] =
    useState<TemplateCategory>("essay");
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const baseList = starredOnly ? templates.filter((t) => t.starred) : templates;
  const counts = {
    all: baseList.length,
    essay: baseList.filter((t) => t.category === "essay").length,
    lab_report: baseList.filter((t) => t.category === "lab_report").length,
    report: baseList.filter((t) => t.category === "report").length,
    cover_page: baseList.filter((t) => t.category === "cover_page").length,
  };

  const visible = baseList
    .filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter)
        return false;
      if (
        query &&
        !t.name.toLowerCase().includes(query) &&
        !(t.description?.toLowerCase().includes(query) ?? false)
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      if (sortBy === "popular") return b.usageCount - a.usageCount;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

  const handleUseTemplate = async (tpl: TemplateItem) => {
    if (usingTemplateId) return;
    setGalleryError(null);
    setUsingTemplateId(tpl.id);
    try {
      const { data } = await api.post<{ assignment: AssignmentSummary }>(
        "/assignments",
        {
          title: `New ${tpl.name.split("—")[0].trim() || "assignment"}`,
          templateId: tpl.id,
        },
      );
      assignmentAdded(data.assignment);
      router.push(`/assignments/${data.assignment.id}`);
    } catch (err) {
      setGalleryError(
        getApiErrorMessage(err, "Could not start an assignment from template."),
      );
    } finally {
      setUsingTemplateId(null);
    }
  };

  const handleToggleStar = async (tpl: TemplateItem) => {
    setGalleryError(null);
    try {
      const { data } = await api.patch<{ template: TemplateItem }>(
        `/templates/${tpl.id}`,
        { starred: !tpl.starred },
      );
      actions.templateUpdated(data.template);
    } catch (err) {
      setGalleryError(getApiErrorMessage(err, "Could not update template."));
    }
  };

  const handleSetDefault = async (tpl: TemplateItem) => {
    setGalleryError(null);
    try {
      const { data } = await api.patch<{ template: TemplateItem }>(
        `/templates/${tpl.id}`,
        { isDefault: true },
      );
      actions.templateUpdated(data.template);
    } catch (err) {
      setGalleryError(
        getApiErrorMessage(err, "Could not set default template."),
      );
    }
  };

  const handleDelete = async (tpl: TemplateItem) => {
    setGalleryError(null);
    try {
      await api.delete(`/templates/${tpl.id}`);
      actions.templateRemoved(tpl.id);
    } catch (err) {
      setGalleryError(getApiErrorMessage(err, "Could not delete template."));
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || submitting) return;
    setDialogError(null);
    setSubmitting(true);
    try {
      const { data } = await api.post<{ template: TemplateItem }>(
        "/templates",
        {
          name: newName.trim(),
          description: newDesc.trim() || "Custom document template",
          category: newCategory,
        },
      );
      actions.templateAdded(data.template);
      actions.createDialogChanged(false);
      setNewName("");
      setNewDesc("");
      router.push(`/templates/${data.template.id}`);
    } catch (err) {
      setDialogError(getApiErrorMessage(err, "Could not create template."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || submitting) return;
    if (file.size > MAX_TEMPLATE_FILE_BYTES) {
      setDialogError("File is larger than 10 MB. Choose a smaller file.");
      return;
    }
    setDialogError(null);
    setSubmitting(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("category", uploadCategory);
      const { data } = await api.post<{ template: TemplateItem }>(
        "/templates/upload",
        form,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      actions.templateAdded(data.template);
      actions.uploadDialogChanged(false);
      router.push(`/templates/${data.template.id}`);
    } catch (err) {
      setDialogError(
        getApiErrorMessage(err, "Could not convert that file into a template."),
      );
    } finally {
      setSubmitting(false);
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
          {starredOnly ? "Starred templates" : "Templates"}
        </h1>

        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] sm:inline-flex dark:bg-card"
            >
              Sort: {sortBy === "recent" ? "Recently used" : "Most used"}
              <ChevronDownIcon className="size-3.5" strokeWidth={1.75} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => actions.sortByChanged("recent")}>
              Recently used
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => actions.sortByChanged("popular")}>
              Most used
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setDialogError(null);
            actions.uploadDialogChanged(true);
          }}
          className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] md:inline-flex dark:bg-card"
        >
          <UploadIcon className="size-3.5" strokeWidth={1.75} />
          Upload
        </Button>

        <div className="flex overflow-hidden rounded-md border border-input bg-card">
          <button
            type="button"
            onClick={() => actions.viewModeChanged("grid")}
            aria-label="Grid view"
            className={cn(
              "flex size-8 items-center justify-center text-muted-foreground hover:text-foreground",
              viewMode === "grid" && "bg-muted text-foreground",
            )}
          >
            <LayoutGridIcon className="size-4" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={() => actions.viewModeChanged("list")}
            aria-label="List view"
            className={cn(
              "flex size-8 items-center justify-center border-l border-input text-muted-foreground hover:text-foreground",
              viewMode === "list" && "bg-muted text-foreground",
            )}
          >
            <ListIcon className="size-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6">
          {galleryError && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span>{galleryError}</span>
              <button
                type="button"
                onClick={() => setGalleryError(null)}
                aria-label="Dismiss error"
                className="shrink-0 rounded p-0.5 hover:bg-destructive/15"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center rounded-lg border border-border bg-background p-0.5">
              {CATEGORIES.map((cat) => {
                const active = categoryFilter === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => actions.categoryFilterChanged(cat.key)}
                    className={cn(
                      "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] transition-colors",
                      active
                        ? "bg-card font-medium text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {cat.label}
                    <span className="text-xs text-muted-foreground">
                      {counts[cat.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => actions.guideDialogChanged(true)}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-blue-600 hover:underline dark:text-blue-400"
            >
              How templates work
              <ChevronRightIcon className="size-3.5" />
            </button>
          </div>

          {viewMode === "grid" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {/* Create new template card */}
              <button
                type="button"
                onClick={() => {
                  setDialogError(null);
                  actions.createDialogChanged(true);
                }}
                className="flex min-h-[280px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-card/50 p-6 text-muted-foreground transition-colors hover:border-foreground/40 hover:bg-muted/40 hover:text-foreground"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-muted">
                  <PlusIcon className="size-5" strokeWidth={1.75} />
                </span>
                <span className="text-xs font-medium">New template</span>
              </button>

              {visible.length === 0 && (
                <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground sm:col-span-1 lg:col-span-3">
                  <p>No templates match your current filter.</p>
                </div>
              )}

              {visible.map((tpl) => (
                <div
                  key={tpl.id}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-sm",
                    tpl.isDefault ? "border-foreground" : "border-border",
                  )}
                >
                  <div className="relative bg-background/70 px-4 pt-5 pb-4">
                    {tpl.isDefault && (
                      <Badge className="absolute top-3 left-3 h-6 gap-1 rounded-full bg-primary px-2.5 text-[11px] text-primary-foreground">
                        <StarIcon className="size-3 fill-current" />
                        Default
                      </Badge>
                    )}
                    <Link
                      href={`/templates/${tpl.id}`}
                      className="absolute top-3 right-3 inline-flex h-7 items-center gap-1 rounded-full border border-border bg-card px-2.5 text-xs font-medium opacity-0 shadow-xs transition-opacity group-hover:opacity-100"
                    >
                      <PencilLineIcon className="size-3" strokeWidth={1.75} />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleUseTemplate(tpl)}
                      className="block w-full"
                    >
                      <TemplateThumbnail category={tpl.category} />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleUseTemplate(tpl)}
                        className="text-left text-[14px] leading-snug font-semibold hover:underline"
                      >
                        {tpl.name}
                      </button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-6 shrink-0 text-muted-foreground"
                            aria-label="Template options"
                          >
                            <EllipsisIcon className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuItem
                            onClick={() => handleUseTemplate(tpl)}
                          >
                            <FilePlus2Icon className="size-4" />
                            Use template
                          </DropdownMenuItem>
                          <DropdownMenuItem asChild>
                            <Link href={`/templates/${tpl.id}`}>
                              <PencilLineIcon className="size-4" />
                              Edit template
                            </Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleToggleStar(tpl)}
                          >
                            <StarIcon className="size-4" />
                            {tpl.starred ? "Unstar" : "Star"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleSetDefault(tpl)}
                          >
                            Set as default
                          </DropdownMenuItem>
                          {tpl.userId && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onClick={() => handleDelete(tpl)}
                              >
                                <Trash2Icon className="size-4" />
                                Delete
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                      {tpl.description}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
                        {tpl.fields.length} fields
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                        {CATEGORY_LABELS[tpl.category]}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
              {visible.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 px-4 py-12 text-center text-sm text-muted-foreground">
                  <p>No templates match your current filter.</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setDialogError(null);
                      actions.createDialogChanged(true);
                    }}
                    className="h-8 gap-1.5 rounded-full px-3 text-xs"
                  >
                    <PlusIcon className="size-3.5" />
                    New template
                  </Button>
                </div>
              ) : (
                visible.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={Boolean(usingTemplateId)}
                          onClick={() => handleUseTemplate(tpl)}
                          className="truncate text-sm font-medium hover:underline disabled:opacity-60"
                        >
                          {tpl.name}
                        </button>
                        {tpl.isDefault && (
                          <Badge className="h-5 rounded-full px-2 text-[10.5px]">
                            Default
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {tpl.description}
                      </p>
                    </div>
                    <span className="hidden text-xs text-muted-foreground sm:inline">
                      {tpl.fields.length} fields ·{" "}
                      {CATEGORY_LABELS[tpl.category]}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="h-8 rounded-full px-3 text-xs"
                      >
                        <Link href={`/templates/${tpl.id}`}>Edit</Link>
                      </Button>
                      <Button
                        size="sm"
                        disabled={Boolean(usingTemplateId)}
                        onClick={() => handleUseTemplate(tpl)}
                        className="h-8 rounded-full px-3 text-xs"
                      >
                        {usingTemplateId === tpl.id ? "Opening…" : "Use"}
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Template Dialog */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setDialogError(null);
          actions.createDialogChanged(open);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>New template</DialogTitle>
            <DialogDescription>
              Start from a blank Markdown layout with fillable fields.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={handleCreateTemplate}
            className="flex flex-col gap-3.5"
          >
            {dialogError && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {dialogError}
              </p>
            )}
            <div>
              <Label className="text-xs text-muted-foreground">Name</Label>
              <Input
                required
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. History essay — Dr. Rahman"
                className="mt-1 h-9"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Category</Label>
              <select
                value={newCategory}
                onChange={(e) =>
                  setNewCategory(e.target.value as TemplateCategory)
                }
                className="mt-1 h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm outline-none"
              >
                <option value="essay">Essays</option>
                <option value="lab_report">Lab reports</option>
                <option value="report">Reports</option>
                <option value="cover_page">Cover pages</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">
                Description
              </Label>
              <Input
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short summary of layout and citations"
                className="mt-1 h-9"
              />
            </div>
            <DialogFooter className="mt-2">
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => actions.createDialogChanged(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="rounded-full"
              >
                {submitting ? "Creating…" : "Create template"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Upload Template Dialog */}
      <Dialog
        open={isUploadOpen}
        onOpenChange={(open) => {
          setDialogError(null);
          actions.uploadDialogChanged(open);
        }}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Upload template</DialogTitle>
            <DialogDescription>
              Upload a Word, PDF, OpenDocument, RTF, Markdown or text file. Type{" "}
              {"{{content}}"} where the assignment should go and fields like{" "}
              {"{{paper_title}}"} or {"{{student_name}}"} anywhere else.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-2">
            {dialogError && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {dialogError}
              </p>
            )}
            <div>
              <Label className="text-xs text-muted-foreground">Category</Label>
              <select
                value={uploadCategory}
                onChange={(e) =>
                  setUploadCategory(e.target.value as TemplateCategory)
                }
                className="mt-1 h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm outline-none"
              >
                <option value="essay">Essays</option>
                <option value="lab_report">Lab reports</option>
                <option value="report">Reports</option>
                <option value="cover_page">Cover pages</option>
              </select>
            </div>
            <input
              ref={uploadInputRef}
              type="file"
              accept={TEMPLATE_ACCEPT}
              onChange={handleUploadFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => uploadInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-input bg-background/50 p-8 text-center hover:border-foreground/40 hover:bg-muted/40"
            >
              {submitting ? (
                <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
              ) : (
                <UploadIcon className="size-6 text-muted-foreground" />
              )}
              <p className="text-sm font-medium">
                {submitting ? "Converting file…" : "Click to choose a file"}
              </p>
              <p className="text-xs text-muted-foreground">
                DOCX, PDF, ODT, RTF, MD, TXT and more, up to 10 MB
              </p>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* How Templates Work Dialog */}
      <Dialog open={isGuideOpen} onOpenChange={actions.guideDialogChanged}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle>How templates work</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              Templates store your course formatting, headings, page setup, and
              auto-filled placeholder fields like{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs text-foreground">
                {"{{paper_title}}"}
              </code>{" "}
              and{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs text-foreground">
                {"{{student_name}}"}
              </code>
              .
            </p>
            <p>
              Click any template to start a pre-formatted assignment in Write,
              or reference it from the{" "}
              <strong className="text-foreground">+</strong> menu in Chat so
              StudyBot drafts straight into your template.
            </p>
          </div>
          <DialogFooter>
            <Button
              className="rounded-full"
              onClick={() => actions.guideDialogChanged(false)}
            >
              Got it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
