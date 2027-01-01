"use client";

import { MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import {
  useHasThreads,
  useIsThreadActive,
  useThreadSearchQuery,
  useThreadsActions,
  useThreadsStatus,
  useThreadTitle,
  useVisibleThreadGroups,
} from "@/zustand/stores/threads-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { ThreadMenu } from "./thread-menu";

// Chat history list grouped by day
export function Threads({ className }: { className?: string }) {
  const hasThreads = useHasThreads();
  const visible = useVisibleThreadGroups();
  const query = useThreadSearchQuery();
  const status = useThreadsStatus();

  if (!hasThreads && status === "loading") {
    return <ThreadsSkeleton className={className} />;
  }
  if (!hasThreads && status === "failed") {
    return <ThreadsFailed className={className} />;
  }
  if (!hasThreads) {
    return <ThreadsEmpty className={className} />;
  }

  if (visible.length === 0) {
    return (
      <p
        className={cn(
          "px-2 py-6 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        No chats match “{query.trim()}”.
      </p>
    );
  }

  return (
    <nav aria-label="Chats" className={cn("flex flex-col gap-px", className)}>
      {visible.map((group, index) => (
        <div key={group.label} className="flex flex-col gap-px">
          <p
            className={cn(
              "flex h-8 items-center px-2 text-xs font-medium text-muted-foreground",
              index > 0 && "mt-2",
            )}
          >
            {group.label}
          </p>
          {group.threads.map((thread) => (
            <ThreadItem key={thread.id} id={thread.id} />
          ))}
        </div>
      ))}
    </nav>
  );
}

const threadLinkClass =
  "flex h-full min-w-0 flex-1 items-center truncate rounded-md pl-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

// The row highlights itself when its link is the current page
function ThreadItem({ id }: { id: string }) {
  return (
    <div className="group/thread flex h-8 items-center gap-2 rounded-md pr-0.5 text-[13.5px] text-muted-foreground transition-colors hover:bg-muted has-[[aria-current=page]]:bg-muted has-[[aria-current=page]]:font-medium has-[[aria-current=page]]:text-foreground">
      {
        // Only the link reads the URL. The open chat is request-time data, so it
        // streams in after the static shell; the fallback is the same link, unhighlighted.
      }
      <Suspense fallback={<ThreadLinkFallback id={id} />}>
        <ThreadLink id={id} />
      </Suspense>
      <ThreadMenu threadId={id} />
    </div>
  );
}

function ThreadLink({ id }: { id: string }) {
  const title = useThreadTitle(id);
  const active = useIsThreadActive(id);
  const { sheetClosed } = useUIActions();

  return (
    <Link
      href={`/chat/${id}`}
      // Closes the phone and tablet sheet once a chat is picked
      onClick={sheetClosed}
      aria-current={active ? "page" : undefined}
      className={threadLinkClass}
    >
      <span className="truncate">{title}</span>
    </Link>
  );
}

function ThreadLinkFallback({ id }: { id: string }) {
  const title = useThreadTitle(id);
  const { sheetClosed } = useUIActions();
  return (
    <Link
      href={`/chat/${id}`}
      onClick={sheetClosed}
      className={threadLinkClass}
    >
      <span className="truncate">{title}</span>
    </Link>
  );
}

function ThreadsEmpty({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-1 px-4 text-center",
        className,
      )}
    >
      <span className="mb-2 flex size-10 items-center justify-center rounded-md border border-dashed border-input text-muted-foreground">
        <MessageSquareIcon className="size-4" strokeWidth={1.75} />
      </span>
      <p className="text-[13.5px] font-medium">No chats yet</p>
      <p className="text-xs leading-normal text-muted-foreground">
        Your conversations will be listed here, grouped by day.
      </p>
    </div>
  );
}

function ThreadsSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-3 px-2 pt-3", className)}>
      {["w-16", "w-44", "w-36", "w-48"].map((width) => (
        <span
          key={width}
          className={cn("h-3 animate-pulse rounded-full bg-muted", width)}
        />
      ))}
    </div>
  );
}

function ThreadsFailed({ className }: { className?: string }) {
  const { threadsRequested } = useThreadsActions();
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2 px-2 py-6 text-center text-xs text-muted-foreground",
        className,
      )}
    >
      Your chats could not be loaded.
      <button
        type="button"
        onClick={threadsRequested}
        className="rounded-sm font-medium text-foreground underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        Try again
      </button>
    </div>
  );
}
