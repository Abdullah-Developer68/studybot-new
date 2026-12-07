"use client";

import { createContext, use } from "react";
import { BoxIcon, PlusIcon } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import {
  CREATE_SKILL_OPTION,
  useComposerActions,
  useHighlightedOptionId,
  useSkillMatches,
} from "@/zustand/stores/composer-store";
import { useSkill } from "@/zustand/stores/skills-store";
import { useScrollbar } from "@/hooks/use-scrollbar";

// Each chat input owns a menu id (from useId) and provides it here.
// Cached pages keep up to 3 chat inputs mounted (hidden), so fixed ids would clash.
// This is a per-input DOM id, not shared app state, so it isn't a Zustand store.
export const SkillsMenuIdContext = createContext("skills-menu");
export const skillOptionDomId = (menuId: string, optionId: string) =>
  `${menuId}-${optionId}`;

const optionTitle = "block truncate text-[13.5px] leading-[18px] font-medium";
const optionDescription =
  "block truncate text-xs leading-4 text-muted-foreground";

// "/" skills menu. "Create skill" is always first, then matching skills.
export function SkillsMenu({ className }: { className?: string }) {
  const matches = useSkillMatches();
  const menuId = use(SkillsMenuIdContext);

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
        aria-label="Skills"
        className="scrollbar-none flex min-h-0 flex-col gap-0.5 overflow-y-auto p-1.5"
      >
        <SkillOption optionId={CREATE_SKILL_OPTION}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <PlusIcon className="size-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={optionTitle}>Create skill</span>
            <span className={optionDescription}>
              Save instructions you can reuse with /
            </span>
          </span>
        </SkillOption>

        <p className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">
          Your skills
        </p>
        {matches.map((skill) => (
          <SkillRow key={skill.id} id={skill.id} />
        ))}
        {matches.length === 0 && (
          <p className="px-2 py-3 text-xs text-muted-foreground">
            No skills match. Create one to reuse it with /.
          </p>
        )}
      </div>

      {scrollbar}

      <div className="mx-1.5 flex items-center justify-between border-t border-border px-1 py-2 text-xs text-muted-foreground">
        <span>Type after / to filter</span>
        <span className="hidden items-center gap-1.5 sm:flex">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move <Kbd>↵</Kbd> use <Kbd>esc</Kbd> close
        </span>
      </div>
    </div>
  );
}

export function SkillTile({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-md border border-skill-border bg-skill-tint text-skill",
        className,
      )}
    >
      <BoxIcon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

function SkillRow({ id }: { id: string }) {
  const skill = useSkill(id);
  if (!skill) return null;

  return (
    <SkillOption optionId={id}>
      <SkillTile />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px] leading-[18px] font-medium">
          <span className="truncate">{skill.name}</span>
          {skill.isNew && (
            <span className="rounded-full bg-skill px-1.5 py-px text-[10.5px] font-medium text-white dark:text-[#0a0a0a]">
              New
            </span>
          )}
        </span>
        <span className={optionDescription}>{skill.description}</span>
      </span>
      <code className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:block">
        /{skill.command}
      </code>
    </SkillOption>
  );
}

function SkillOption({
  optionId,
  children,
}: {
  optionId: string;
  children: React.ReactNode;
}) {
  const active = useHighlightedOptionId() === optionId;
  const { optionHighlighted, optionChosen } = useComposerActions();
  const menuId = use(SkillsMenuIdContext);

  return (
    <div
      id={skillOptionDomId(menuId, optionId)}
      role="option"
      aria-selected={active}
      onMouseEnter={() => optionHighlighted(optionId)}
      // Keep focus in the chat input while clicking
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => optionChosen(optionId)}
      className={cn(
        "flex min-h-12 shrink-0 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5",
        active && "bg-muted",
      )}
    >
      {children}
    </div>
  );
}
