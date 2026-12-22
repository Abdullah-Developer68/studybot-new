"use client";

import { useState } from "react";
import { ArrowUpIcon, Loader2Icon, SparklesIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api-client";
import { apiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";
import type { AssignmentDoc } from "@/types/assignment";
import {
  useActiveAssignment,
  useAssignmentsActions,
  useIsAiEditing,
  useIsAiFloatOpen,
  useSelectedBlockId,
} from "@/zustand/stores/assignments-store";
import { useModels, useSelectedModel } from "@/zustand/stores/models-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { useSaveNow } from "./use-assignment-saving";

// Floating card that changes the document as the student asks
export function AiEditCard() {
  const assignment = useActiveAssignment();
  const isOpen = useIsAiFloatOpen();
  const isAiEditing = useIsAiEditing();
  const selectedBlockId = useSelectedBlockId();
  const models = useModels();
  const defaultModel = useSelectedModel();
  const actions = useAssignmentsActions();
  const { creditsSpent } = useUserActions();
  const saveNow = useSaveNow();
  const [prompt, setPrompt] = useState("");
  const [scope, setScope] = useState<"document" | "block">("document");
  const [pickedModelId, setPickedModelId] = useState<string | null>(null);
  if (!isOpen || !assignment) return null;

  const unlocked = models.filter((m) => !m.locked);
  const modelId =
    [pickedModelId, defaultModel?.id].find((id) =>
      unlocked.some((m) => m.id === id),
    ) ??
    unlocked[0]?.id ??
    "";
  const blockId =
    selectedBlockId ??
    assignment.doc.blocks.find((b) => b.type === "paragraph")?.id;
  const paragraphNumber = Number(blockId?.match(/^p-(\d+)$/)?.[1] ?? 0) + 1;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!prompt.trim() || isAiEditing) return;
    actions.problemShown(null);
    actions.aiEditStarted();
    if (!(await saveNow())) {
      actions.aiEditFailed();
      return;
    }
    try {
      const { data } = await api.post<{ doc: AssignmentDoc }>(
        `/assignments/${assignment.id}/ai-edit`,
        {
          prompt: prompt.trim(),
          scope,
          blockId: scope === "block" ? blockId : undefined,
          modelId: modelId || undefined,
        },
      );
      actions.aiEditCompleted(data.doc);
      creditsSpent(2);
      setPrompt("");
    } catch (err) {
      actions.aiEditFailed();
      actions.problemShown(
        apiErrorMessage(err, "AI edit failed. Please try again."),
      );
    }
  };

  const scopes = [
    { id: "document", label: "Whole document" },
    { id: "block", label: `Paragraph ${paragraphNumber}` },
  ] as const;

  return (
    <form
      onSubmit={submit}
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
        {scopes.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={scope === id}
            onClick={() => setScope(id)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors",
              scope === id
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <textarea
        rows={2}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        aria-label="What to change"
        placeholder="Ask AI to edit this document… (e.g. 'Tighten the thesis statement and add a counter-argument')"
        className="mt-3 w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />

      <div className="mt-2 flex items-center justify-between">
        <select
          value={modelId}
          onChange={(e) => setPickedModelId(e.target.value)}
          aria-label="AI model"
          className="h-8 min-w-0 rounded-full bg-transparent px-2 text-xs text-muted-foreground outline-none hover:bg-muted"
        >
          {unlocked.map((m) => (
            <option
              key={m.id}
              value={m.id}
              className="bg-popover text-popover-foreground"
            >
              {m.name}
            </option>
          ))}
        </select>
        <Button
          type="submit"
          size="icon"
          disabled={!prompt.trim() || isAiEditing}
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
  );
}
