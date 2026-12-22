"use client";

import Image from "next/image";
import { CheckIcon, DownloadIcon, Loader2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { TemplateFieldItem } from "@/types/template";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import {
  useExportActions,
  useExportError,
  useExportFormat,
  useExportStatus,
  useExportTarget,
  useExportTemplateId,
  useExportTitle,
  useExportValues,
} from "@/zustand/stores/export-store";
import { useTemplates } from "@/zustand/stores/templates-store";

const FORMATS = [
  {
    id: "pdf",
    label: "PDF",
    note: "Ready to hand in",
    icon: "/icons/files/pdf.svg",
  },
  {
    id: "docx",
    label: "Word",
    note: "Can be edited",
    icon: "/icons/files/word.svg",
  },
] as const;

// Title and name are known, so only the rest is asked for
const KNOWN = new Set(["assignment_title", "student_name", "course"]);

function saveFile(bytes: ArrayBuffer, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function TemplatePicker() {
  const target = useExportTarget();
  const templates = useTemplates();
  const templateId = useExportTemplateId();
  const { templatePicked } = useExportActions();
  if (!target) return null;

  const options = [
    {
      id: null,
      name: target.importedFrom ? "Original file" : "No template",
      note: target.importedFrom
        ? "Same layout as the file you opened"
        : "Plain pages with page numbers",
    },
    ...[...templates]
      .sort(
        (a, b) =>
          Number(b.id === target.templateId) -
            Number(a.id === target.templateId) ||
          Number(!!b.userId) - Number(!!a.userId),
      )
      .map((t) => ({ id: t.id, name: t.name, note: t.description ?? "" })),
  ];

  return (
    <div
      role="radiogroup"
      aria-label="Template"
      className="flex max-h-56 flex-col gap-1 overflow-y-auto rounded-lg border border-border p-1"
    >
      {options.map((option) => {
        const isPicked = option.id === templateId;
        return (
          <button
            key={option.id ?? "none"}
            type="button"
            role="radio"
            aria-checked={isPicked}
            onClick={() => templatePicked(option.id)}
            className={cn(
              "flex items-center gap-2 rounded-md px-2.5 py-2 text-left hover:bg-muted/60",
              isPicked && "bg-muted",
            )}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {option.name}
              </span>
              {option.note && (
                <span className="block truncate text-xs text-muted-foreground">
                  {option.note}
                </span>
              )}
            </span>
            {isPicked && (
              <CheckIcon className="size-4 shrink-0" strokeWidth={1.75} />
            )}
          </button>
        );
      })}
    </div>
  );
}

function FieldInput({
  id,
  label,
  placeholder,
}: Record<"id" | "label" | "placeholder", string>) {
  const values = useExportValues();
  const { valueTyped } = useExportActions();
  return (
    <div>
      <Label htmlFor={`export-${id}`} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={`export-${id}`}
        value={values[id] ?? ""}
        maxLength={300}
        placeholder={placeholder}
        onChange={(e) => valueTyped(id, e.target.value)}
        className="mt-1 h-9 text-sm"
      />
    </div>
  );
}

const hint = (field: TemplateFieldItem) =>
  field.fillFrom === "due_date"
    ? "Today, when left empty"
    : "Left out when empty";

function ExportForm() {
  const target = useExportTarget();
  const format = useExportFormat();
  const templateId = useExportTemplateId();
  const title = useExportTitle();
  const values = useExportValues();
  const status = useExportStatus();
  const error = useExportError();
  const templates = useTemplates();
  const actions = useExportActions();
  const { fieldValuesSaved } = useAssignmentsActions();
  if (!target) return null;

  const template = templates.find((t) => t.id === templateId) ?? null;
  const isMessage = target.kind === "message";
  // In a built-in template the fields are already part of the document's text
  const asksFields =
    !!template &&
    (isMessage || template.hasFile || template.id !== target.templateId);
  const fields = asksFields
    ? template.fields.filter((f) => !KNOWN.has(f.fillFrom))
    : [];
  const asksCourse =
    isMessage && !!template?.fields.some((f) => f.fillFrom === "course");
  const isWorking = status === "working";

  const download = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isWorking) return;
    actions.exportStarted();
    const typed = Object.fromEntries(
      fields.flatMap(({ key }) =>
        values[key]?.trim() ? [[key, values[key].trim()]] : [],
      ),
    );
    const options = { responseType: "arraybuffer", timeout: 180_000 } as const;
    try {
      let bytes: ArrayBuffer;
      if (isMessage) {
        const { data } = await api.post<ArrayBuffer>(
          `/messages/${target.id}/export`,
          {
            format,
            templateId,
            title: title.trim() || undefined,
            course: asksCourse ? values.course?.trim() || null : undefined,
            values: typed,
          },
          options,
        );
        bytes = data;
      } else {
        if (fields.length) {
          const known = target.fieldValues ?? {};
          const cleared = Object.fromEntries(fields.map((f) => [f.key, ""]));
          const fieldValues = { ...known, ...cleared, ...typed };
          await api.patch(`/assignments/${target.id}`, { fieldValues });
          fieldValuesSaved(fieldValues);
        }
        const { data } = await api.get<ArrayBuffer>(
          `/assignments/${target.id}/export?format=${format}&template=${templateId ?? "none"}`,
          options,
        );
        bytes = data;
      }
      const name = (title.trim() || target.title || "assignment").replace(
        /[\\/:*?"<>|]+/g,
        " ",
      );
      saveFile(
        bytes,
        `${name}.${format}`,
        format === "pdf" ? "application/pdf" : "application/octet-stream",
      );
      actions.exportFinished();
    } catch (err) {
      actions.exportFailed(
        apiErrorMessage(
          err,
          "The file could not be created. Please try again.",
        ),
      );
    }
  };

  return (
    <form onSubmit={download} className="flex min-w-0 flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="File type"
        className="grid grid-cols-2 gap-2"
      >
        {FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={format === f.id}
            onClick={() => actions.formatPicked(f.id)}
            className={cn(
              "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left",
              format === f.id
                ? "border-foreground bg-muted/50"
                : "border-border hover:bg-muted/40",
            )}
          >
            <Image
              src={f.icon}
              alt=""
              width={22}
              height={22}
              className="size-[22px]"
            />
            <span>
              <span className="block text-[13px] font-medium">{f.label}</span>
              <span className="block text-xs text-muted-foreground">
                {f.note}
              </span>
            </span>
          </button>
        ))}
      </div>

      <div>
        <p className="mb-1.5 text-xs text-muted-foreground">Template</p>
        <TemplatePicker />
      </div>

      {(isMessage || fields.length > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {isMessage && (
            <div className="sm:col-span-2">
              <Label
                htmlFor="export-title"
                className="text-xs text-muted-foreground"
              >
                Title
              </Label>
              <Input
                id="export-title"
                value={title}
                maxLength={200}
                onChange={(e) => actions.titleTyped(e.target.value)}
                className="mt-1 h-9 text-sm"
              />
            </div>
          )}
          {asksCourse && (
            <FieldInput
              id="course"
              label="Course"
              placeholder="Left out when empty"
            />
          )}
          {fields.map((f) => (
            <FieldInput
              key={f.id}
              id={f.key}
              label={f.label}
              placeholder={hint(f)}
            />
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-full"
          onClick={actions.exportClosed}
        >
          {status === "done" ? "Close" : "Cancel"}
        </Button>
        <Button
          type="submit"
          disabled={isWorking}
          className="gap-1.5 rounded-full"
        >
          {isWorking ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : status === "done" ? (
            <CheckIcon className="size-4" strokeWidth={1.75} />
          ) : (
            <DownloadIcon className="size-4" strokeWidth={1.75} />
          )}
          {isWorking
            ? "Creating file…"
            : status === "done"
              ? "Download again"
              : "Download"}
        </Button>
      </div>
    </form>
  );
}

// Downloads an assignment or a chat message as PDF or Word, laid out like the chosen template
export function ExportDialog() {
  const target = useExportTarget();
  const { exportClosed } = useExportActions();
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && exportClosed()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[480px]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-base font-medium">
            Export {target?.kind === "message" ? "this answer" : "assignment"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            The file gets the pages, fonts, header and footer of the template
            you pick.
          </DialogDescription>
        </DialogHeader>
        <ExportForm />
      </DialogContent>
    </Dialog>
  );
}
