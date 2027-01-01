"use client";

import Image from "next/image";
import { useState } from "react";
import { Streamdown, type Components } from "streamdown";
import {
  CheckIcon,
  CopyIcon,
  FileSpreadsheetIcon,
  ImageIcon,
  PresentationIcon,
  RefreshCwIcon,
  ThumbsUpIcon,
} from "lucide-react";
import { AnswerCodeBlock } from "@/components/chat/conversation/answer-code-block";
import { Button } from "@/components/ui/button";
import { FILE_ICONS } from "@/public/asset";
import { REASONING_LABELS } from "@/lib/reasoning-labels";
import type { ChatMessage } from "@/types/chat";
import {
  useAttachments,
  useConversationActions,
  useIsReplying,
  useIsThinking,
  useMessage,
  useMessages,
  useOpenChatId,
  useReplyError,
} from "@/zustand/stores/conversation-store";
import { useScrollbar } from "@/hooks/use-scrollbar";

const markdownComponents: Components = {
  table: ({ children }) => (
    <AnswerTable>{children as React.ReactNode}</AnswerTable>
  ),
  // Fenced code only; inline code keeps Streamdown's style
  pre: AnswerCodeBlock,
};

const textOf = (message: ChatMessage) =>
  message.parts
    .flatMap((part) => (part.type === "text" ? [part.text] : []))
    .join("\n\n");

function FileChip({ messageId, id }: { messageId: string; id: string }) {
  const file = useAttachments(messageId).find((a) => a.id === id);
  if (!file) return null;

  const FallbackIcon =
    file.kind === "xlsx"
      ? FileSpreadsheetIcon
      : file.kind === "pptx"
        ? PresentationIcon
        : ImageIcon;

  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-md border border-border bg-card py-2 pr-3 pl-2">
      {file.kind === "pdf" || file.kind === "docx" ? (
        <Image
          src={file.kind === "pdf" ? FILE_ICONS.pdf : FILE_ICONS.word}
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
        <p className="text-xs text-muted-foreground">
          {file.kind.toUpperCase()}
        </p>
      </div>
    </div>
  );
}

export function UserMessage({ id }: { id: string }) {
  const message = useMessage(id);
  const attachments = useAttachments(id);
  if (message?.role !== "user") return null;

  return (
    <div className="flex flex-col items-end gap-2">
      {attachments.length > 0 && (
        <div className="flex max-w-full flex-col items-end gap-2 sm:flex-row">
          {attachments.map((file) => (
            <FileChip key={file.id} messageId={id} id={file.id} />
          ))}
        </div>
      )}
      <div className="max-w-[min(560px,88%)] rounded-[14px_14px_4px_14px] bg-muted px-3.5 py-2.5 leading-[1.55] wrap-anywhere whitespace-pre-wrap">
        {textOf(message)}
      </div>
    </div>
  );
}

// Markdown reply, drawn while it streams in
export function AssistantMessage({ id }: { id: string }) {
  const message = useMessage(id);
  const isLast = useMessages().at(-1)?.id === id;
  const isStreaming = useIsReplying() && isLast;
  if (message?.role !== "assistant") return null;

  const text = textOf(message);
  if (!text) {
    // Still thinking: the waiting line below the messages covers this
    if (isStreaming) return null;
    return (
      <p className="text-sm text-muted-foreground">
        The model stopped before writing an answer. Try a lower reasoning level.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 leading-[1.65]">
      <Streamdown
        isAnimating={isStreaming}
        components={markdownComponents}
        className="space-y-3.5 wrap-anywhere"
      >
        {text}
      </Streamdown>
      {!isStreaming && (
        <div className="-ml-1.5 flex flex-wrap items-center gap-0.5 text-muted-foreground">
          <MessageActions id={id} />
          <ReplyMeta id={id} />
        </div>
      )}
    </div>
  );
}

// Model name, plus a note when the reply ran with another reasoning level
function ReplyMeta({ id }: { id: string }) {
  const metadata = useMessage(id)?.metadata;
  if (!metadata) return null;
  const { modelName, requestedEffort, usedEffort } = metadata;
  const isShifted = requestedEffort && requestedEffort !== usedEffort;

  return (
    <span className="ml-2 text-xs">
      {modelName}
      {isShifted &&
        ` · ${usedEffort ? `Used ${REASONING_LABELS[usedEffort]}` : "Used the model's own level"} — ${REASONING_LABELS[requestedEffort]} is no longer available`}
    </span>
  );
}

function MessageActions({ id }: { id: string }) {
  return (
    <>
      <CopyButton id={id} />
      {messageActions.map(({ label, Icon }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          aria-label={label}
          title={label}
        >
          <Icon strokeWidth={1.75} />
        </Button>
      ))}
    </>
  );
}

const messageActions = [
  { label: "Good response", Icon: ThumbsUpIcon },
  { label: "Regenerate", Icon: RefreshCwIcon },
];

function CopyButton({ id }: { id: string }) {
  const message = useMessage(id);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!message) return;
    await navigator.clipboard.writeText(textOf(message));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const Icon = copied ? CheckIcon : CopyIcon;
  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground"
      aria-label={copied ? "Copied" : "Copy"}
      title="Copy"
      onClick={copy}
    >
      <Icon strokeWidth={1.75} />
    </Button>
  );
}

// Waiting line and error with a retry button, shown under the last message
export function ReplyStatus() {
  const chatId = useOpenChatId();
  const isThinking = useIsThinking();
  const error = useReplyError();
  const { replyRetried } = useConversationActions();

  if (isThinking) {
    return (
      <p
        role="status"
        className="animate-pulse text-sm text-muted-foreground motion-reduce:animate-none"
      >
        Thinking…
      </p>
    );
  }
  if (!error || !chatId) return null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background px-3.5 py-2.5 text-sm"
    >
      <span>{error}</span>
      <Button
        variant="outline"
        className="h-8 rounded-full border-input bg-card px-3 text-[13px] dark:bg-card"
        onClick={() => replyRetried(chatId)}
      >
        <RefreshCwIcon className="size-3.5" strokeWidth={1.75} />
        Try again
      </Button>
    </div>
  );
}

// Styled table for assistant replies
function AnswerTable({ children }: { children?: React.ReactNode }) {
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div className="relative">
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
