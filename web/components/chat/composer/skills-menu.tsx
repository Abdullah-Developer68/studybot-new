"use client";

import { BoxIcon, PlusIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  CREATE_SKILL_OPTION,
  useComposerActions,
  useFilteredSkills,
} from "@/zustand/stores/composer-store";
import { useSkill } from "@/zustand/stores/skills-store";
import {
  ComposerMenu,
  MenuHeading,
  MenuOption,
  optionDescription,
  optionTitle,
} from "./composer-menu";

// "/" skills menu. "Create skill" is always first, then matching skills.
export function SkillsMenu({ className }: { className?: string }) {
  const skills = useFilteredSkills();
  const { optionChosen } = useComposerActions();

  return (
    <ComposerMenu label="Skills" className={className}>
      <MenuOption optionId={CREATE_SKILL_OPTION} onChoose={optionChosen}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <PlusIcon className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={optionTitle}>Create skill</span>
          <span className={optionDescription}>
            Save instructions you can reuse with /
          </span>
        </span>
      </MenuOption>

      <MenuHeading>Your skills</MenuHeading>
      {skills.map((skill) => (
        <SkillRow key={skill.id} id={skill.id} />
      ))}
      {skills.length === 0 && (
        <p className="px-2 py-3 text-xs text-muted-foreground">
          No skills yet. Create one to reuse it with /.
        </p>
      )}
    </ComposerMenu>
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
  const { optionChosen } = useComposerActions();
  if (!skill) return null;

  return (
    <MenuOption optionId={id} onChoose={optionChosen}>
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
    </MenuOption>
  );
}
