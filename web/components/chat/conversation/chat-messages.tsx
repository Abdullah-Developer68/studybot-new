"use client";

import Image from "next/image";
import {
  CopyIcon,
  FileSpreadsheetIcon,
  ImageIcon,
  PresentationIcon,
  RefreshCwIcon,
  ThumbsUpIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAttachment, useMessage } from "@/zustand/stores/conversation-store";
import { useScrollbar } from "@/hooks/use-scrollbar";

export function FileChip({ id }: { id: string }) {
  const file = useAttachment(id);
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
        {message.text}
      </div>
    </div>
  );
}

// Assistant reply wrapper; children will later be streamed markdown
export function AssistantMessage({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const message = useMessage(id);
  const meta = message?.role === "assistant" ? message.meta : undefined;

  return (
    <div className="flex flex-col gap-3.5 leading-[1.65]">
      {children}
      <div className="-ml-1.5 flex flex-wrap items-center gap-0.5 text-muted-foreground">
        <MessageActions />
        {meta && <span className="ml-2 text-xs">{meta}</span>}
      </div>
    </div>
  );
}

const messageActions = [
  { label: "Copy", Icon: CopyIcon },
  { label: "Good response", Icon: ThumbsUpIcon },
  { label: "Regenerate", Icon: RefreshCwIcon },
];

function MessageActions() {
  return messageActions.map(({ label, Icon }) => (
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
  ));
}

// Styled table for assistant replies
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
