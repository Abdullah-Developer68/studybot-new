"use client";

import { SearchIcon } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { cn } from "@/lib/utils";
import {
  useThreadSearchQuery,
  useThreadsActions,
} from "@/zustand/stores/threads-store";

export function ChatSearch({ className }: { className?: string }) {
  const query = useThreadSearchQuery();
  const { searchQueryChanged } = useThreadsActions();

  return (
    <InputGroup
      className={cn(
        "h-9 rounded-md border-input bg-card dark:bg-card",
        className,
      )}
    >
      <InputGroupInput
        type="search"
        placeholder="Search chats"
        aria-label="Search chats"
        value={query}
        onChange={(event) => searchQueryChanged(event.target.value)}
        className="pl-3 text-[13.5px] placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      <InputGroupAddon
        align="inline-end"
        className="pr-2.5 text-muted-foreground"
      >
        <SearchIcon className="size-4" strokeWidth={1.75} />
      </InputGroupAddon>
    </InputGroup>
  );
}
