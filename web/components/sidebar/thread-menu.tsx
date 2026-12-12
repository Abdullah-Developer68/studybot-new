"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  EllipsisVerticalIcon,
  PencilLineIcon,
  PinIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { Thread } from "@/types/chat";
import { useConversationActions } from "@/zustand/stores/conversation-store";
import { useThread, useThreadsActions } from "@/zustand/stores/threads-store";
import { useUIActions } from "@/zustand/stores/ui-store";

const itemClass =
  "h-8 gap-2 rounded-sm px-2 text-[13.5px] [&_svg:not([class*='text-'])]:text-muted-foreground";

export function ThreadMenu({
  threadId,
  className,
}: {
  threadId: string;
  className?: string;
}) {
  const router = useRouter();
  const activeChatId = useActiveChatId();
  const thread = useThread(threadId);
  const { threadUpdated, threadDeleted } = useThreadsActions();
  const { conversationCleared } = useConversationActions();
  const { shareDialogOpened } = useUIActions();
  const [renameOpen, setRenameOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");

  if (!thread) return null;

  const isPinned = Boolean(thread.pinnedAt);

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = draftTitle.trim();
    if (!next) return;
    try {
      const { data } = await api.patch<{ chat: Thread }>(
        `/chats/${encodeURIComponent(threadId)}`,
        { title: next },
      );
      threadUpdated(data.chat);
      setRenameOpen(false);
    } catch {
      // Leave dialog open on failure
    }
  };

  const handleTogglePin = async () => {
    try {
      const { data } = await api.patch<{ chat: Thread }>(
        `/chats/${encodeURIComponent(threadId)}`,
        { pinned: !isPinned },
      );
      threadUpdated(data.chat);
    } catch {
      // Ignore transient failure
    }
  };

  const handleShare = async () => {
    try {
      const { data } = await api.post<{ url: string }>("/share", {
        chatId: threadId,
      });
      shareDialogOpened(data.url, thread.title);
    } catch {
      // Ignore transient failure
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/chats/${encodeURIComponent(threadId)}`);
      threadDeleted(threadId);
      if (activeChatId === threadId) {
        conversationCleared();
        router.push("/chat");
      }
    } catch {
      // Ignore transient failure
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Options for ${thread.title}`}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-sm text-faint outline-none hover:bg-input hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=open]:bg-input data-[state=open]:text-foreground",
            className,
          )}
        >
          <EllipsisVerticalIcon className="size-4" strokeWidth={1.75} />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="w-52 rounded-md border border-border p-1 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.35)] ring-0 dark:shadow-[0_12px_32px_-8px_rgb(0_0_0/0.7)]"
        >
          <DropdownMenuItem
            className={itemClass}
            onClick={() => {
              setDraftTitle(thread.title);
              setRenameOpen(true);
            }}
          >
            <PencilLineIcon strokeWidth={1.75} />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} onClick={handleTogglePin}>
            <PinIcon strokeWidth={1.75} />
            {isPinned ? "Unpin" : "Pin to top"}
          </DropdownMenuItem>
          <DropdownMenuItem className={itemClass} onClick={handleShare}>
            <ShareIcon strokeWidth={1.75} />
            Share
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className={itemClass}
            onClick={handleDelete}
          >
            <Trash2Icon strokeWidth={1.75} />
            Delete chat
            <DropdownMenuShortcut className="tracking-[0.08em] text-faint">
              ⌘⌫
            </DropdownMenuShortcut>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Rename chat</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRenameSubmit} className="flex flex-col gap-4">
            <Input
              autoFocus
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Chat title"
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                onClick={() => setRenameOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="rounded-full">
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
