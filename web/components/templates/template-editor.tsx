"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckIcon,
  ChevronRightIcon,
  Loader2Icon,
  MenuIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type {
  TemplateFieldItem,
  TemplateFieldSource,
  TemplateItem,
  TemplatePageSetup,
} from "@/types/template";
import { useTemplatesActions } from "@/zustand/stores/templates-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { useUser } from "@/zustand/stores/user-store";

const FILL_FROM_OPTIONS: Array<{ value: TemplateFieldSource; label: string }> =
  [
    { value: "assignment_title", label: "Assignment title" },
    { value: "student_name", label: "Student name" },
    { value: "university", label: "University" },
    { value: "course", label: "Course" },
    { value: "instructor", label: "Instructor" },
    { value: "due_date", label: "Due date" },
    { value: "custom", label: "Custom" },
  ];

// Full template editor matching Figcraft 09 Template editor
export function TemplateEditor({ templateId }: { templateId: string }) {
  const user = useUser();
  const { templateUpdated } = useTemplatesActions();
  const { sheetOpened } = useUIActions();

  const [template, setTemplate] = useState<TemplateItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(true);
  const [previewMode, setPreviewMode] = useState(false);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .get<{ template: TemplateItem }>(`/templates/${templateId}`)
      .then(({ data }) => {
        if (!active) return;
        setTemplate(data.template);
        setSelectedFieldKey(data.template.fields[0]?.key ?? null);
      });
    return () => {
      active = false;
    };
  }, [templateId]);

  if (!template || template.id !== templateId) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" />
        Loading template…
      </div>
    );
  }

  const selectedField =
    template.fields.find((f) => f.key === selectedFieldKey) ??
    template.fields[0] ??
    null;

  const updateLocal = (patch: Partial<TemplateItem>) => {
    setTemplate((prev) => (prev ? { ...prev, ...patch } : prev));
    setSavedNotice(false);
  };

  const updatePageSetup = (patch: Partial<TemplatePageSetup>) => {
    updateLocal({ pageSetup: { ...template.pageSetup, ...patch } });
  };

  const updateSelectedField = (patch: Partial<TemplateFieldItem>) => {
    if (!selectedField) return;
    updateLocal({
      fields: template.fields.map((f) =>
        f.key === selectedField.key ? { ...f, ...patch } : f,
      ),
    });
  };

  const addField = () => {
    const num = template.fields.length + 1;
    const key = `field_${num}`;
    const nextField: TemplateFieldItem = {
      id: crypto.randomUUID(),
      key,
      label: `Field ${num}`,
      fillFrom: "custom",
      required: false,
      position: template.fields.length,
    };
    updateLocal({
      fields: [...template.fields, nextField],
      body: {
        markdown: `${template.body.markdown}\n\n{{${key}}}`,
      },
    });
    setSelectedFieldKey(key);
  };

  const removeField = (key: string) => {
    const remaining = template.fields.filter((f) => f.key !== key);
    updateLocal({ fields: remaining });
    setSelectedFieldKey(remaining[0]?.key ?? null);
  };

  const saveTemplate = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { data } = await api.patch<{ template: TemplateItem }>(
        `/templates/${template.id}`,
        {
          name: template.name,
          description: template.description,
          category: template.category,
          body: template.body,
          pageSetup: template.pageSetup,
          isDefault: template.isDefault,
          fields: template.fields.map((f, idx) => ({
            key: f.key,
            label: f.label,
            fillFrom: f.fillFrom,
            required: f.required,
            position: idx,
          })),
        },
      );
      setTemplate(data.template);
      templateUpdated(data.template);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const renderPreviewMarkdown = (md: string) =>
    md
      .replace(/\{\{paper_title\}\}/g, "Causes of the First World War")
      .replace(/\{\{student_name\}\}/g, user.name || "Sara Malik")
      .replace(/\{\{university\}\}/g, "University of Manchester")
      .replace(/\{\{course\}\}/g, "HIST 102")
      .replace(/\{\{instructor\}\}/g, "Dr. A. Rahman")
      .replace(/\{\{due_date\}\}/g, "14 November 2026");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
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
            onChange={(e) => updateLocal({ name: e.target.value })}
            aria-label="Template name"
            className="min-w-0 flex-1 truncate bg-transparent font-medium outline-none sm:max-w-[260px]"
          />
          <span className="hidden items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11.5px] text-muted-foreground md:inline-flex">
            {savedNotice ? (
              <>
                <CheckIcon className="size-3" />
                Saved
              </>
            ) : (
              "Unsaved"
            )}
          </span>
        </div>

        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />

        <Button
          variant={previewMode ? "secondary" : "outline"}
          onClick={() => setPreviewMode((v) => !v)}
          className="h-8 rounded-full border-input px-3.5 text-[13px]"
        >
          {previewMode ? "Edit" : "Preview"}
        </Button>

        <Button
          onClick={saveTemplate}
          disabled={saving}
          className="h-8 rounded-full px-4 text-[13px]"
        >
          {saving ? "Saving…" : "Save template"}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Document Canvas */}
        <div className="min-h-0 flex-1 overflow-y-auto bg-background/50 p-4 sm:p-8">
          <div className="mx-auto flex min-h-[760px] w-full max-w-[740px] flex-col rounded-xl border border-border bg-card shadow-xs">
            {/* Header zone */}
            <div className="flex items-center justify-between border-b border-border/70 px-8 py-3 text-xs text-muted-foreground">
              <span>{template.pageSetup.headerLeft || "Header"}</span>
              <span className="font-serif text-sm text-foreground">
                {template.pageSetup.headerRight || "1"}
              </span>
            </div>

            {/* Body */}
            <div className="flex flex-1 flex-col px-8 py-10 sm:px-12">
              {!previewMode && template.fields.length > 0 && (
                <div className="mb-8 flex flex-col items-center gap-2.5">
                  {template.fields.map((field) => {
                    const active = selectedField?.key === field.key;
                    return (
                      <button
                        key={field.key}
                        type="button"
                        onClick={() => setSelectedFieldKey(field.key)}
                        className={cn(
                          "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                          active
                            ? "border border-blue-500 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                            : "bg-blue-500/10 text-blue-600 hover:bg-blue-500/15 dark:text-blue-400",
                        )}
                      >
                        {field.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {previewMode ? (
                <div className="whitespace-pre-wrap font-serif text-[15px] leading-[1.85]">
                  {renderPreviewMarkdown(template.body.markdown)}
                </div>
              ) : (
                <textarea
                  value={template.body.markdown}
                  onChange={(e) =>
                    updateLocal({ body: { markdown: e.target.value } })
                  }
                  rows={18}
                  aria-label="Template markdown body"
                  className="w-full flex-1 resize-none bg-transparent font-mono text-[13px] leading-relaxed outline-none"
                />
              )}
            </div>

            {/* Footer zone */}
            <div className="flex items-center justify-between border-t border-border/70 px-8 py-3 text-xs text-muted-foreground">
              <span>{template.pageSetup.footerLeft || "Footer"}</span>
              <span>{template.pageSetup.footerRight}</span>
            </div>
          </div>
        </div>

        {/* Right Properties Panel (Figcraft 09) */}
        <aside className="flex w-full shrink-0 flex-col border-t border-border bg-card lg:w-[300px] lg:border-t-0 lg:border-l">
          <div className="flex min-h-0 flex-1 flex-col divide-y divide-border overflow-y-auto">
            {selectedField && (
              <div className="flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-muted-foreground">
                    Selected field
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-destructive"
                    onClick={() => removeField(selectedField.key)}
                    aria-label="Remove field"
                  >
                    <Trash2Icon className="size-3.5" />
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Label</Label>
                  <Input
                    value={selectedField.label}
                    onChange={(e) =>
                      updateSelectedField({ label: e.target.value })
                    }
                    className="h-8 w-40 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs">Fill from</Label>
                  <select
                    value={selectedField.fillFrom}
                    onChange={(e) =>
                      updateSelectedField({
                        fillFrom: e.target.value as TemplateFieldSource,
                      })
                    }
                    className="h-8 w-40 rounded-md border border-input bg-card px-2 text-xs outline-none"
                  >
                    {FILL_FROM_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs">Required</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedField.required}
                    onClick={() =>
                      updateSelectedField({ required: !selectedField.required })
                    }
                    className={cn(
                      "relative h-5 w-9 rounded-full transition-colors",
                      selectedField.required ? "bg-foreground" : "bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 size-4 rounded-full bg-card transition-transform",
                        selectedField.required && "translate-x-4",
                      )}
                    />
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 p-5">
              <p className="text-xs font-medium text-muted-foreground">
                Fields
              </p>
              <div className="flex flex-wrap gap-1.5">
                {template.fields.map((field) => {
                  const active = selectedField?.key === field.key;
                  return (
                    <button
                      key={field.key}
                      type="button"
                      onClick={() => setSelectedFieldKey(field.key)}
                      className={cn(
                        "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                        active
                          ? "border border-blue-500 bg-blue-500/15 text-blue-700 dark:text-blue-300"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400",
                      )}
                    >
                      {field.label}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={addField}
                className="h-8 gap-1 rounded-full text-xs"
              >
                <PlusIcon className="size-3.5" />
                Add field
              </Button>
            </div>

            <div className="flex flex-col gap-3 p-5">
              <p className="text-xs font-medium text-muted-foreground">
                Page setup
              </p>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs">Paper</Label>
                <select
                  value={template.pageSetup.paper}
                  onChange={(e) =>
                    updatePageSetup({
                      paper: e.target.value as "A4" | "Letter",
                    })
                  }
                  className="h-8 w-36 rounded-md border border-input bg-card px-2 text-xs outline-none"
                >
                  <option value="A4">A4</option>
                  <option value="Letter">Letter</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs">Margins</Label>
                <select
                  value={template.pageSetup.margins}
                  onChange={(e) => updatePageSetup({ margins: e.target.value })}
                  className="h-8 w-36 rounded-md border border-input bg-card px-2 text-xs outline-none"
                >
                  <option value="2.54 cm">2.54 cm</option>
                  <option value="2.0 cm">2.0 cm</option>
                  <option value="1.5 cm">1.5 cm</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label className="text-xs">Line spacing</Label>
                <select
                  value={template.pageSetup.lineSpacing}
                  onChange={(e) =>
                    updatePageSetup({
                      lineSpacing: e.target.value as
                        "Single" | "1.5" | "Double",
                    })
                  }
                  className="h-8 w-36 rounded-md border border-input bg-card px-2 text-xs outline-none"
                >
                  <option value="Single">Single</option>
                  <option value="1.5">1.5</option>
                  <option value="Double">Double</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border px-5 py-4">
            <span className="text-xs font-medium">Default template</span>
            <button
              type="button"
              role="switch"
              aria-checked={template.isDefault}
              onClick={() => updateLocal({ isDefault: !template.isDefault })}
              className={cn(
                "relative h-5 w-9 rounded-full transition-colors",
                template.isDefault ? "bg-foreground" : "bg-muted",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 left-0.5 size-4 rounded-full bg-card transition-transform",
                  template.isDefault && "translate-x-4",
                )}
              />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
