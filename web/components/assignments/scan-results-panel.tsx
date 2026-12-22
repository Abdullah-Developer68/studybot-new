"use client";

import { useState } from "react";
import { Loader2Icon, ScanSearchIcon, SparklesIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { detectorLabel } from "@/lib/scan-scoring";
import { cn } from "@/lib/utils";
import type { AiScanResult, AssignmentDoc } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentsActions,
  useIgnoredBlockIds,
  useIsHumanizing,
  useIsScanning,
} from "@/zustand/stores/assignments-store";
import { useUserActions, useUserSettings } from "@/zustand/stores/user-store";
import { AiScoreRing } from "./ai-score-ring";
import { useSaveNow } from "./use-assignment-saving";

// Slide-over AI detection scan results panel matching Figcraft 02i
export function ScanResultsPanel() {
  const assignment = useActiveAssignment();
  const isScanning = useIsScanning();
  const isHumanizing = useIsHumanizing();
  const ignoredBlockIds = useIgnoredBlockIds();
  const settings = useUserSettings();
  const actions = useAssignmentsActions();
  const userActions = useUserActions();
  const saveNow = useSaveNow();
  const [rewritingId, setRewritingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!assignment) return null;

  const scan = assignment.latestScan;
  const flaggedParagraphs = (scan?.paragraphs ?? []).filter(
    (p) => p.level !== "human" && !ignoredBlockIds.includes(p.blockId),
  );

  const runScanAgain = async () => {
    setError(null);
    if (!(await saveNow())) return;
    actions.scanStarted();
    try {
      const { data } = await api.post<{ scan: AiScanResult }>(
        `/assignments/${assignment.id}/scan`,
        {},
      );
      actions.scanCompleted(data.scan);
      userActions.creditsSpent(2);
    } catch (err) {
      actions.scanFailed();
      setError(apiErrorMessage(err, "Scan failed. Please try again."));
    }
  };

  const rewriteSingleParagraph = async (blockId: string) => {
    setError(null);
    setRewritingId(blockId);
    actions.humanizeStarted();
    if (!(await saveNow())) {
      actions.humanizeFailed();
      setRewritingId(null);
      return;
    }
    try {
      const { data } = await api.post<{ doc: AssignmentDoc; engine: string }>(
        `/assignments/${assignment.id}/humanize`,
        {
          blockIds: [blockId],
          tone: settings.humanizerDefaults.tone || "university",
          strength: settings.humanizerDefaults.strength || "balanced",
          keepCitations: settings.humanizerDefaults.keepCitations,
        },
      );
      actions.humanizeCompleted(data.doc, data.engine);
      userActions.creditsSpent(3);
    } catch (err) {
      actions.humanizeFailed();
      setError(apiErrorMessage(err, "Could not rewrite paragraph."));
    } finally {
      setRewritingId(null);
    }
  };

  return (
    <aside className="flex h-full w-full shrink-0 flex-col border-l border-border bg-card sm:w-[370px]">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-5">
        <div className="flex items-center gap-2 text-sm font-medium">
          <ScanSearchIcon className="size-4" strokeWidth={1.75} />
          Scan results
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => actions.panelOpened(null)}
          aria-label="Close scan results"
          className="text-muted-foreground"
        >
          <XIcon className="size-4" strokeWidth={1.75} />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {error && (
          <p className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {error}
          </p>
        )}

        {isScanning ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <Loader2Icon className="size-7 animate-spin text-muted-foreground" />
            <p className="text-sm font-medium">Scanning for AI writing…</p>
            <p className="text-xs text-muted-foreground">
              Checking sentence-level AI probability across your document.
            </p>
          </div>
        ) : !scan ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <p className="text-sm font-medium">No scan yet</p>
            <p className="text-xs text-muted-foreground">
              Run an AI detection scan to inspect each paragraph.
            </p>
            <Button
              onClick={runScanAgain}
              className="mt-2 h-9 rounded-full px-5 text-sm"
            >
              Scan document
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <AiScoreRing
                aiPct={scan.aiPct}
                mixedPct={scan.mixedPct}
                size={88}
                strokeWidth={8}
                showLabel
              />
              <div>
                <p
                  className={cn(
                    "text-base font-semibold",
                    scan.verdict === "Likely human"
                      ? "text-emerald-600 dark:text-emerald-400"
                      : scan.verdict === "Likely AI"
                        ? "text-destructive"
                        : "text-amber-600 dark:text-amber-400",
                  )}
                >
                  {scan.verdict}
                </p>
                {scan.previousAiPct !== null &&
                  scan.previousAiPct !== undefined &&
                  scan.previousAiPct !== scan.aiPct && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {scan.aiPct < scan.previousAiPct ? "Down" : "Up"} from{" "}
                      {scan.previousAiPct}% AI
                    </p>
                  )}
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {scan.textWords.toLocaleString()} words ·{" "}
                  {detectorLabel(scan.provider)}
                </p>
                {scan.feedback && !scan.feedback.startsWith(scan.verdict) && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                    {scan.feedback}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-background/50">
              <div className="p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-red-600" />
                  AI
                </p>
                <p className="mt-1 text-base font-semibold">{scan.aiPct}%</p>
              </div>
              <div className="p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-amber-500" />
                  Mixed
                </p>
                <p className="mt-1 text-base font-semibold">{scan.mixedPct}%</p>
              </div>
              <div className="p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-emerald-600" />
                  Human
                </p>
                <p className="mt-1 text-base font-semibold">{scan.humanPct}%</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Results by paragraph
              </p>

              {scan.paragraphs.length === 0 ? (
                <p className="rounded-xl border border-border bg-card p-3.5 text-xs text-muted-foreground">
                  No body paragraphs found to analyze yet.
                </p>
              ) : (
                scan.paragraphs.map((p) => {
                  const ignored = ignoredBlockIds.includes(p.blockId);
                  return (
                    <div
                      key={p.blockId}
                      className={cn(
                        "rounded-xl border border-border bg-card p-3.5 transition-opacity",
                        ignored && "opacity-50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-[13.5px] font-medium">
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              p.level === "ai"
                                ? "bg-red-600"
                                : p.level === "mixed"
                                  ? "bg-amber-500"
                                  : "bg-emerald-600",
                            )}
                          />
                          Paragraph {p.index}
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {p.level === "human" ? "Human" : `${p.aiPct}% AI`}
                        </span>
                      </div>

                      {p.level !== "human" && (
                        <>
                          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                            “{p.preview}”
                          </p>
                          <div className="mt-3 flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={
                                isHumanizing || rewritingId === p.blockId
                              }
                              onClick={() => rewriteSingleParagraph(p.blockId)}
                              className="h-7 rounded-full px-3 text-xs"
                            >
                              {rewritingId === p.blockId ? (
                                <>
                                  <Loader2Icon className="mr-1 size-3 animate-spin" />
                                  Rewriting…
                                </>
                              ) : (
                                "Rewrite"
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                actions.paragraphIgnoredToggled(p.blockId)
                              }
                              className="h-7 rounded-full px-3 text-xs text-muted-foreground"
                            >
                              {ignored ? "Restore" : "Ignore"}
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2.5 border-t border-border p-4">
        <Button
          variant="outline"
          disabled={isScanning}
          onClick={runScanAgain}
          className="h-10 flex-1 rounded-full text-sm"
        >
          {isScanning ? "Scanning…" : scan ? "Scan again" : "Scan document"}
        </Button>
        <Button
          disabled={flaggedParagraphs.length === 0 || isScanning}
          onClick={() => actions.panelOpened("humanize")}
          className="h-10 flex-1 gap-1.5 rounded-full text-sm"
        >
          <SparklesIcon className="size-4" strokeWidth={1.75} />
          Humanize{" "}
          {flaggedParagraphs.length > 0 ? flaggedParagraphs.length : ""}
        </Button>
      </div>
    </aside>
  );
}
