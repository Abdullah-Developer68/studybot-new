"use client";

import { createContext, use } from "react";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import {
  useComposerActions,
  useHighlightedOptionId,
} from "@/zustand/stores/composer-store";
import { useScrollbar } from "@/hooks/use-scrollbar";

// Each chat input owns a menu id (from useId) and provides it here.
// Cached pages keep up to 3 chat inputs mounted (hidden), so fixed ids would clash.
// This is a per-input DOM id, not shared app state, so it isn't a Zustand store.
export const ComposerMenuIdContext = createContext("composer-menu");
export const menuOptionDomId = (menuId: string, optionId: string) =>
  `${menuId}-${optionId}`;

export const optionTitle =
  "block truncate text-[13.5px] leading-[18px] font-medium";
export const optionDescription =
  "block truncate text-xs leading-4 text-muted-foreground";

// The frame of the "/" and "@" menus above or below the chat input
export function ComposerMenu({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  const menuId = use(ComposerMenuIdContext);
  const [attachScroll, scrollbar] = useScrollbar<HTMLDivElement>();

  return (
    <div
      className={cn(
        "relative flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-[0_16px_40px_-12px_rgb(0_0_0/0.25)] dark:shadow-[0_16px_40px_-12px_rgb(0_0_0/0.8)]",
        className,
      )}
    >
      <div
        ref={attachScroll}
        id={menuId}
        role="listbox"
        aria-label={label}
        className="scrollbar-none flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5"
      >
        {children}
      </div>

      {scrollbar}

      <div className="mx-1.5 hidden items-center justify-end border-t border-border px-1 py-2 text-xs text-muted-foreground sm:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move <Kbd>↵</Kbd> use <Kbd>esc</Kbd> close
        </span>
      </div>
    </div>
  );
}

export function MenuHeading({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
      {children}
    </p>
  );
}

export function MenuOption({
  optionId,
  onChoose,
  children,
}: {
  optionId: string;
  onChoose: (optionId: string) => void;
  children: React.ReactNode;
}) {
  const active = useHighlightedOptionId() === optionId;
  const { optionHighlighted } = useComposerActions();
  const menuId = use(ComposerMenuIdContext);

  return (
    <div
      id={menuOptionDomId(menuId, optionId)}
      role="option"
      aria-selected={active}
      // Arrow keys can move the highlight out of view
      ref={(node) => {
        if (active) node?.scrollIntoView?.({ block: "nearest" });
      }}
      onMouseMove={() => {
        if (!active) optionHighlighted(optionId);
      }}
      // Keep focus in the chat input while clicking
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onChoose(optionId)}
      className={cn(
        "flex min-h-12 shrink-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5",
        active && "bg-muted",
      )}
    >
      {children}
    </div>
  );
}
