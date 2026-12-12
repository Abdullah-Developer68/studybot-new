"use client";

import { useState } from "react";
import axios from "axios";
import {
  ArrowLeftIcon,
  CheckIcon,
  FileTextIcon,
  Loader2Icon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentsActions,
  useIgnoredBlockIds,
  useIsHumanizing,
  useLastHumanizeEngine,
} from "@/zustand/stores/assignments-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import { useUserActions, useUserSettings } from "@/zustand/stores/user-store";

function getApiErrorMessage(err: unknown, fallback: string) {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.error?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
  }
  return fallback;
}

// Slide-over Humanizer & Templates panel matching Figcraft 02e
export function HumanizerPanel() {
  const assignment = useActiveAssignment();
  const isHumanizing = useIsHumanizing();
  const lastEngine = useLastHumanizeEngine();
  const ignoredBlockIds = useIgnoredBlockIds();
  const templates = useTemplates();
  const settings = useUserSettings();
  const actions = useAssignmentsActions();
  const userActions = useUserActions();

  const [tab, setTab] = useState<"templates" | "humanizer">("humanizer");
  const [tone, setTone] = useState(
    settings.humanizerDefaults.tone || "academic",
  );
  const [strength, setStrength] = useState<
    "quality" | "balanced" | "more_human"
  >(settings.humanizerDefaults.strength || "balanced");
  const [keepCitations, setKeepCitations] = useState(
    settings.humanizerDefaults.keepCitations ?? true,
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(
    null,
  );
  const [appliedTemplateId, setAppliedTemplateId] = useState<string | null>(
    null,
  );

  const paragraphs = assignment?.latestScan?.paragraphs ?? [];
  const candidateParagraphs = paragraphs.filter(
    (p) => p.level !== "human" && !ignoredBlockIds.includes(p.blockId),
  );
  const fallbackParagraphs =
    candidateParagraphs.length > 0
      ? candidateParagraphs
      : (assignment?.doc.blocks ?? [])
          .filter((b) => b.type === "paragraph" && b.text.trim().length > 0)
          .map((b, i) => ({
            blockId: b.id,
            index: i + 1,
            preview: b.text.slice(0, 120),
            aiPct: 0,
            level: "mixed" as const,
          }));

  const [deselected, setDeselected] = useState<string[]>([]);
  const selectedIds = fallbackParagraphs
    .map((p) => p.blockId)
    .filter((id) => !deselected.includes(id));

  if (!assignment) return null;

  const togglePassage = (blockId: string) => {
    setDeselected((prev) =>
      prev.includes(blockId)
        ? prev.filter((id) => id !== blockId)
        : [...prev, blockId],
    );
  };

  const runHumanize = async () => {
    if (selectedIds.length === 0 || isHumanizing) return;
    setError(null);
    setSuccessMsg(null);
    actions.humanizeStarted();

    try {
      const { data } = await api.post<{ doc: AssignmentDoc; engine: string }>(
        `/assignments/${assignment.id}/humanize`,
        {
          blockIds: selectedIds,
          tone,
          strength,
          keepCitations,
          doc: assignment.doc,
        },
      );
      actions.humanizeCompleted(data.doc, data.engine);
      userActions.creditsSpent(selectedIds.length * 3);
      setSuccessMsg(
        `Humanized ${selectedIds.length} ${selectedIds.length === 1 ? "passage" : "passages"}. Run Scan again to check the updated score.`,
      );
    } catch (err) {
      actions.humanizeFailed();
      setError(
        getApiErrorMessage(err, "Humanization failed. Please try again."),
      );
    }
  };

  const applyTemplate = async (templateId: string) => {
    if (applyingTemplateId) return;
    setError(null);
    setSuccessMsg(null);
    setApplyingTemplateId(templateId);
    try {
      await api.patch(`/assignments/${assignment.id}`, { templateId });
      setAppliedTemplateId(templateId);
      const tpl = templates.find((t) => t.id === templateId);
      if (tpl) {
        actions.assignmentSummaryUpdated(assignment.id, {
          templateId,
          templateName: tpl.name,
        });
        setSuccessMsg(`Applied template "${tpl.name}".`);
      }
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not apply template."));
    } finally {
      setApplyingTemplateId(null);
    }
  };

  const activeTemplateId = appliedTemplateId ?? assignment.templateId;

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-border bg-card sm:w-[370px]">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => actions.panelOpened("scan")}
          aria-label="Back to scan results"
          className="text-muted-foreground"
        >
          <ArrowLeftIcon className="size-4" strokeWidth={1.75} />
        </Button>

        <div className="flex flex-1 rounded-lg bg-muted p-0.5">
          <button
            type="button"
            onClick={() => setTab("templates")}
            className={cn(
              "h-7 flex-1 rounded-md text-xs font-medium transition-colors",
              tab === "templates"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Templates
          </button>
          <button
            type="button"
            onClick={() => setTab("humanizer")}
            className={cn(
              "h-7 flex-1 rounded-md text-xs font-medium transition-colors",
              tab === "humanizer"
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Humanizer
          </button>
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => actions.panelOpened(null)}
          aria-label="Close panel"
          className="text-muted-foreground"
        >
          <XIcon className="size-4" strokeWidth={1.75} />
        </Button>
      </div>

      {tab === "humanizer" ? (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <div className="flex flex-col gap-5">
              {error && (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              )}
              {successMsg && (
                <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                  <p>{successMsg}</p>
                  {lastEngine && (
                    <p className="mt-1 opacity-80">Engine: {lastEngine}</p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Rewrite settings
                </p>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="humanize-tone" className="text-sm">
                    Tone
                  </label>
                  <select
                    id="humanize-tone"
                    value={tone}
                    onChange={(e) => setTone(e.target.value)}
                    className="h-9 w-40 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-ring"
                  >
                    <option value="academic">Academic</option>
                    <option value="university">University</option>
                    <option value="high_school">High School</option>
                    <option value="doctorate">Doctorate</option>
                    <option value="journalist">Journalist</option>
                    <option value="marketing">Marketing</option>
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm">Strength</span>
                  <div className="inline-flex rounded-md border border-border bg-background p-0.5">
                    {(
                      [
                        { id: "quality", label: "Light" },
                        { id: "balanced", label: "Balanced" },
                        { id: "more_human", label: "Strong" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStrength(opt.id)}
                        className={cn(
                          "h-7 rounded-sm px-2.5 text-xs font-medium transition-colors",
                          strength === opt.id
                            ? "bg-card text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm">Keep citations and quotes</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={keepCitations}
                    onClick={() => setKeepCitations((v) => !v)}
                    className={cn(
                      "relative h-6 w-10 rounded-full transition-colors",
                      keepCitations ? "bg-foreground" : "bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "absolute top-0.5 left-0.5 size-5 rounded-full bg-card transition-transform",
                        keepCitations && "translate-x-4",
                      )}
                    />
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Passages to rewrite
                </p>

                {fallbackParagraphs.length === 0 ? (
                  <p className="rounded-xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
                    Write at least one paragraph in the editor before running
                    the humanizer.
                  </p>
                ) : (
                  fallbackParagraphs.map((p) => {
                    const checked = selectedIds.includes(p.blockId);
                    return (
                      <button
                        key={p.blockId}
                        type="button"
                        onClick={() => togglePassage(p.blockId)}
                        className={cn(
                          "flex items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors",
                          checked
                            ? "border-border bg-card"
                            : "border-border/60 bg-background/40 opacity-60",
                        )}
                      >
                        <span className="flex items-center gap-2 text-[13.5px] font-medium">
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              p.level === "ai" ? "bg-red-600" : "bg-amber-500",
                            )}
                          />
                          Paragraph {p.index}
                        </span>
                        <span className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
                          {p.aiPct > 0 ? `${p.aiPct}% AI` : "Selected"}
                          <CheckIcon
                            className={cn(
                              "size-4",
                              checked ? "text-foreground" : "opacity-20",
                            )}
                            strokeWidth={1.75}
                          />
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-border p-4">
            <Button
              disabled={selectedIds.length === 0 || isHumanizing}
              onClick={runHumanize}
              className="h-10 w-full gap-2 rounded-full text-sm"
            >
              {isHumanizing ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  Humanizing…
                </>
              ) : (
                <>
                  <SparklesIcon className="size-4" strokeWidth={1.75} />
                  Humanize {selectedIds.length}{" "}
                  {selectedIds.length === 1 ? "passage" : "passages"}
                </>
              )}
            </Button>
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
          <div className="flex flex-col gap-2">
            {error && (
              <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </p>
            )}
            {successMsg && (
              <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400">
                {successMsg}
              </p>
            )}
            {templates.length === 0 ? (
              <p className="rounded-xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
                No templates available yet.
              </p>
            ) : (
              templates.map((tpl) => {
                const current = activeTemplateId === tpl.id;
                const applying = applyingTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    disabled={Boolean(applyingTemplateId)}
                    onClick={() => applyTemplate(tpl.id)}
                    className={cn(
                      "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors hover:bg-muted/50 disabled:opacity-60",
                      current
                        ? "border-foreground bg-muted/40"
                        : "border-border",
                    )}
                  >
                    {applying ? (
                      <Loader2Icon className="mt-0.5 size-4 shrink-0 animate-spin text-muted-foreground" />
                    ) : (
                      <FileTextIcon
                        className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                        strokeWidth={1.75}
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium">
                        {tpl.name}
                      </span>
                      <span className="mt-0.5 block line-clamp-2 text-xs text-muted-foreground">
                        {tpl.description}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
