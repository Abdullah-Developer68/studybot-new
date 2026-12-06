"use client";

import {
  EllipsisVerticalIcon,
  PencilLineIcon,
  PinIcon,
  ShareIcon,
  Trash2Icon,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useThreadTitle } from "@/zustand/stores/threads-store";

const itemClass =
  "h-8 gap-2 rounded-sm px-2 text-[13.5px] [&_svg:not([class*='text-'])]:text-muted-foreground";

// Dropdown menu for each chat in the sidebar
export function ThreadMenu({
  threadId,
  className,
}: {
  threadId: string;
  className?: string;
}) {
  const threadTitle = useThreadTitle(threadId);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Options for ${threadTitle}`}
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
        <DropdownMenuItem className={itemClass}>
          <PencilLineIcon strokeWidth={1.75} />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass}>
          <PinIcon strokeWidth={1.75} />
          Pin to top
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass}>
          <ShareIcon strokeWidth={1.75} />
          Share
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" className={itemClass}>
          <Trash2Icon strokeWidth={1.75} />
          Delete chat
          <DropdownMenuShortcut className="tracking-[0.08em] text-faint">
            ⌘⌫
          </DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
