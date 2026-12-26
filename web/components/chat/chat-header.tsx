"use client";

import { EllipsisIcon, MenuIcon, ShareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useActiveThreadTitle } from "@/zustand/stores/threads-store";
import { useUIActions } from "@/zustand/stores/ui-store";
import { ThemeToggle } from "@/components/global/theme-toggle";

// Top bar for the chat panel; adds the sidebar menu button on phones
export function ChatHeader() {
  const title = useActiveThreadTitle() ?? "New chat";
  const { sheetOpened } = useUIActions();
  const hasThread = useActiveChatId() !== null;

  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border pr-2 pl-2 sm:pr-4 sm:pl-5">
      <Button
        variant="ghost"
        size="icon-lg"
        className="sm:hidden"
        aria-label="Open sidebar"
        onClick={sheetOpened}
      >
        <MenuIcon className="size-5" strokeWidth={1.75} />
      </Button>

      <h1 className="min-w-0 flex-1 truncate text-[15px] font-medium sm:text-sm">
        {title}
      </h1>

      <ThemeToggle className="hidden sm:flex" />
      <ThemeToggle variant="icon" className="sm:hidden" />

      {hasThread && (
        <>
          <Button
            variant="outline"
            className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] sm:inline-flex dark:bg-card"
          >
            <ShareIcon className="size-3.5" strokeWidth={1.75} />
            Share
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            className="sm:hidden"
            aria-label="Share"
          >
            <ShareIcon className="size-[18px]" strokeWidth={1.75} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="max-sm:size-9"
            aria-label="More options"
          >
            <EllipsisIcon strokeWidth={1.75} />
          </Button>
        </>
      )}
    </header>
  );
}

// Header shown while a chat loads. It doesn't read the URL, so it can be prerendered.
export function ChatHeaderSkeleton() {
  const { sheetOpened } = useUIActions();

  return (
    <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border pr-2 pl-2 sm:pr-4 sm:pl-5">
      <Button
        variant="ghost"
        size="icon-lg"
        className="sm:hidden"
        aria-label="Open sidebar"
        onClick={sheetOpened}
      >
        <MenuIcon className="size-5" strokeWidth={1.75} />
      </Button>
      <div className="flex-1">
        <span className="block h-3.5 w-40 animate-pulse rounded-full bg-muted" />
      </div>
      <ThemeToggle className="hidden sm:flex" />
      <ThemeToggle variant="icon" className="sm:hidden" />
    </header>
  );
}
