"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  BoxIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  FileAudioIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  ImageIcon,
  PencilLineIcon,
  PresentationIcon,
  RefreshCwIcon,
  ThumbsUpIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { api } from "@/lib/api-client";
import { fileKindFromKind } from "@/lib/file-kinds";
import { cn } from "@/lib/utils";
import type { AssignmentSummary } from "@/types/assignment";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import { useExportActions } from "@/zustand/stores/export-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import {
  useActiveConversation,
  useAttachment,
  useConversationActions,
  useMessage,
} from "@/zustand/stores/conversation-store";
import { AnswerText } from "./answer-text";
import { AssignmentCard } from "./assignment-card";
import { QuizCard } from "./quiz-card";

export function FileChip({ id }: { id: string }) {
  const file = useAttachment(id);
  if (!file) return null;

  const category = fileKindFromKind(file.kind)?.category ?? "document";
  const FallbackIcon =
    category === "image"
      ? ImageIcon
      : category === "audio"
        ? FileAudioIcon
        : category === "video"
          ? FileVideoIcon
          : ["xlsx", "ods", "csv"].includes(file.kind)
            ? FileSpreadsheetIcon
            : ["pptx", "odp"].includes(file.kind)
              ? PresentationIcon
              : FileTextIcon;

  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-md border border-border bg-card py-2 pr-3 pl-2">
      {file.kind === "pdf" || file.kind === "docx" ? (
        <Image
          src={
            file.kind === "pdf"
              ? "/icons/files/pdf.svg"
              : "/icons/files/word.svg"
          }
          alt={file.kind === "pdf" ? "PDF file" : "DOCX document"}
          width={32}
          height={32}
          className="size-8 shrink-0"
        />
      ) : (
        <span
          aria-label={`${file.kind.toUpperCase()} file`}
          className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
        >
          <FallbackIcon className="size-4" strokeWidth={1.75} />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium">{file.name}</p>
        <p className="text-xs text-muted-foreground">{file.meta}</p>
      </div>
    </div>
  );
}

export function UserMessage({ id }: { id: string }) {
  const message = useMessage(id);
  if (message?.role !== "user") return null;

  return (
    <div className="flex flex-col items-end gap-2">
      {message.attachments.length > 0 && (
        <div className="flex max-w-full flex-col items-end gap-2 sm:flex-row">
          {message.attachments.map((file) => (
            <FileChip key={file.id} id={file.id} />
          ))}
        </div>
      )}
      <div className="max-w-[min(560px,88%)] rounded-[14px_14px_4px_14px] bg-muted px-3.5 py-2.5 leading-[1.55]">
        {(message.skill || message.templateName || message.command) && (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {message.command === "assignment" && (
              <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground">
                <PencilLineIcon className="size-3" strokeWidth={1.75} />
                Assignment
              </span>
            )}
            {message.skill && (
              <span className="inline-flex items-center gap-1 rounded-md border border-skill-border bg-skill-tint px-2 py-0.5 text-xs font-medium text-skill">
                <BoxIcon className="size-3" strokeWidth={1.75} />
                {message.skill.name}
              </span>
            )}
            {message.templateName && (
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground">
                <FileTextIcon className="size-3" strokeWidth={1.75} />
                {message.templateName}
              </span>
            )}
          </div>
        )}
        <span className="whitespace-pre-wrap">{message.text}</span>
      </div>
    </div>
  );
}

export function AssistantMessage({
  id,
  onRegenerate,
}: {
  id: string;
  onRegenerate?: () => void;
}) {
  const router = useRouter();
  const chatId = useActiveChatId();
  const conversation = useActiveConversation();
  const message = useMessage(id);
  const { messageFeedbackUpdated } = useConversationActions();
  const { assignmentAdded } = useAssignmentsActions();
  const { exportOpened } = useExportActions();
  const templates = useTemplates();
  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);

  if (message?.role !== "assistant") return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  };

  const handleFeedback = async () => {
    const next = message.feedback === 1 ? null : 1;
    messageFeedbackUpdated(message.id, next);
    await api
      .patch(`/messages/${encodeURIComponent(message.id)}`, { feedback: next })
      .catch(() => {
        messageFeedbackUpdated(message.id, message.feedback ?? null);
      });
  };

  const handleExport = () => {
    const heading = message.text.match(/^#{1,2}\s+(.+)$/m)?.[1];
    const known = templates.find((t) => t.id === message.templateId);
    exportOpened({
      kind: "message",
      id: message.id,
      title:
        heading?.replace(/[*_`\\]/g, "").trim() ||
        conversation?.title ||
        "Answer",
      course: conversation?.course ?? null,
      templateId: (known ?? templates.find((t) => t.isDefault))?.id ?? null,
    });
  };

  const handleOpenInWrite = async () => {
    if (opening) return;
    setOpening(true);
    try {
      const { data } = await api.post<{ assignment: AssignmentSummary }>(
        "/assignments",
        {
          title: conversation?.title || "Chat assignment",
          course: conversation?.course || undefined,
          chatId: chatId || undefined,
          templateId: message.templateId || undefined,
          initialMarkdown: message.text,
        },
      );
      assignmentAdded(data.assignment);
      router.push(`/assignments/${data.assignment.id}`);
    } catch {
      // Keep chat intact if creating assignment fails
    } finally {
      setOpening(false);
    }
  };

  return (
    <div className="flex flex-col gap-3.5 leading-[1.65]">
      {message.assignment ? (
        <AssignmentCard id={id} />
      ) : (
        <AnswerText text={message.text} />
      )}

      {message.quiz && <QuizCard quiz={message.quiz} />}

      <div className="-ml-1.5 flex flex-wrap items-center gap-0.5 text-muted-foreground">
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label="Copy"
          title="Copy"
          onClick={handleCopy}
        >
          {copied ? (
            <CheckIcon className="size-4 text-emerald-600" strokeWidth={1.75} />
          ) : (
            <CopyIcon strokeWidth={1.75} />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(
            "text-muted-foreground",
            message.feedback === 1 && "text-foreground",
          )}
          aria-label="Good response"
          title="Good response"
          onClick={handleFeedback}
        >
          <ThumbsUpIcon
            className={cn(message.feedback === 1 && "fill-current")}
            strokeWidth={1.75}
          />
        </Button>
        {onRegenerate && (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label="Regenerate"
            title="Regenerate"
            onClick={onRegenerate}
          >
            <RefreshCwIcon strokeWidth={1.75} />
          </Button>
        )}
        {!message.assignment && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleExport}
              title="Download as PDF or Word in a template"
              className="h-7 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <DownloadIcon className="size-3.5" strokeWidth={1.75} />
              Export
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={opening}
              onClick={handleOpenInWrite}
              className="h-7 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <PencilLineIcon className="size-3.5" strokeWidth={1.75} />
              {opening ? "Opening…" : "Open in Write"}
            </Button>
          </>
        )}
        {message.meta && <span className="ml-2 text-xs">{message.meta}</span>}
      </div>
    </div>
  );
}

export function AnswerTable({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div className={cn("relative", className)}>
      <div
        ref={attachScroll}
        className="scrollbar-none overflow-x-auto rounded-md border border-border"
      >
        <table className="w-full min-w-[420px] border-collapse text-[13px] [&_tbody_tr]:border-t [&_tbody_tr]:border-border [&_td]:px-3 [&_td]:py-[9px] [&_td:first-child]:font-medium [&_th]:px-3 [&_th]:py-[9px] [&_th]:font-medium [&_thead]:bg-background [&_thead]:text-left [&_thead]:text-muted-foreground">
          {children}
        </table>
      </div>
      {scrollbar}
    </div>
  );
}
