"use client";

import { MenuIcon, MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Button } from "@/components/ui/button";
import { useUIActions } from "@/zustand/stores/ui-store";

// Shown in the chat panel when a chat ID doesn't exist.
// Keeps the phone menu button so the sidebar can still be opened.
export function ChatNotFound() {
  const { sheetOpened } = useUIActions();

  return (
    <>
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
        <h1 className="flex-1 truncate text-[15px] font-medium sm:text-sm">
          Chat not found
        </h1>
        <ThemeToggle className="hidden sm:flex" />
        <ThemeToggle variant="icon" className="sm:hidden" />
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-1 px-6 text-center">
        <span className="mb-2 flex size-10 items-center justify-center rounded-md border border-dashed border-input text-muted-foreground">
          <MessageSquareIcon className="size-4" strokeWidth={1.75} />
        </span>
        <p className="text-sm font-medium">This chat doesn&apos;t exist</p>
        <p className="max-w-xs text-xs leading-normal text-muted-foreground">
          It may have been deleted, or the link is wrong.
        </p>
        <Button asChild className="mt-4 h-9 rounded-full px-4 text-sm">
          <Link href="/chat">Start a new chat</Link>
        </Button>
      </div>
    </>
  );
}
