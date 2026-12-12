"use client";

import { useRouter } from "next/navigation";
import { EllipsisIcon, MenuIcon, ShareIcon, Trash2Icon } from "lucide-react";
import { ThemeToggle } from "@/components/global/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { api } from "@/lib/api-client";
import {
  useActiveConversation,
  useConversationActions,
} from "@/zustand/stores/conversation-store";
import {
  useActiveThreadTitle,
  useThreadsActions,
} from "@/zustand/stores/threads-store";
import { useUIActions } from "@/zustand/stores/ui-store";

export function ChatHeader() {
  const router = useRouter();
  const chatId = useActiveChatId();
  const activeConversation = useActiveConversation();
  const title =
    useActiveThreadTitle() ?? activeConversation?.title ?? "New chat";
  const course = activeConversation?.course;
  const { sheetOpened, shareDialogOpened } = useUIActions();
  const { threadDeleted } = useThreadsActions();
  const { conversationCleared } = useConversationActions();
  const hasThread = Boolean(chatId);

  const handleShare = async () => {
    if (!chatId) return;
    try {
      const { data } = await api.post<{ url: string }>("/share", { chatId });
      shareDialogOpened(data.url, title);
    } catch {
      // Keep header responsive if sharing fails
    }
  };

  const handleDelete = async () => {
    if (!chatId) return;
    try {
      await api.delete(`/chats/${encodeURIComponent(chatId)}`);
      threadDeleted(chatId);
      conversationCleared();
      router.push("/chat");
    } catch {
      // Keep chat open if delete fails
    }
  };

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

      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-medium sm:text-sm">
            {title}
          </h1>
          {course && (
            <p className="text-xs text-muted-foreground sm:hidden">{course}</p>
          )}
        </div>
        {course && (
          <Badge
            variant="secondary"
            className="hidden h-[22px] rounded-full px-2 text-xs text-muted-foreground sm:inline-flex"
          >
            {course}
          </Badge>
        )}
      </div>

      <ThemeToggle className="hidden sm:flex" />
      <ThemeToggle variant="icon" className="sm:hidden" />

      {hasThread && (
        <>
          <Button
            variant="outline"
            onClick={handleShare}
            className="hidden h-8 gap-1.5 rounded-full border-input bg-card px-3 text-[13px] sm:inline-flex dark:bg-card"
          >
            <ShareIcon className="size-3.5" strokeWidth={1.75} />
            Share
          </Button>
          <Button
            variant="ghost"
            size="icon-lg"
            onClick={handleShare}
            className="sm:hidden"
            aria-label="Share"
          >
            <ShareIcon className="size-[18px]" strokeWidth={1.75} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="max-sm:size-9"
                aria-label="More options"
              >
                <EllipsisIcon strokeWidth={1.75} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={handleShare}>
                <ShareIcon className="size-4" strokeWidth={1.75} />
                Share chat
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={handleDelete}>
                <Trash2Icon className="size-4" strokeWidth={1.75} />
                Delete chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
    </header>
  );
}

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
