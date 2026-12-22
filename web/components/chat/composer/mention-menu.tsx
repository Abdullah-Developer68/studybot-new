"use client";

import { FileTextIcon, PencilLineIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ASSIGNMENT_OPTION,
  NO_TEMPLATE_OPTION,
  useComposerActions,
  useIsTemplateStep,
  useMentionOptions,
} from "@/zustand/stores/composer-store";
import {
  ComposerMenu,
  MenuHeading,
  MenuOption,
  optionDescription,
  optionTitle,
} from "./composer-menu";

const tile =
  "flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground";

// "@" menu: the Assignment command and the templates it can use
export function MentionMenu({ className }: { className?: string }) {
  const isTemplateStep = useIsTemplateStep();
  const { hasAssignment, templates } = useMentionOptions();
  const { mentionChosen } = useComposerActions();

  return (
    <ComposerMenu
      label={isTemplateStep ? "Templates" : "Commands and templates"}
      className={className}
    >
      {hasAssignment && (
        <>
          <MenuHeading>Commands</MenuHeading>
          <MenuOption optionId={ASSIGNMENT_OPTION} onChoose={mentionChosen}>
            <span
              className={cn(
                tile,
                "border-transparent bg-primary text-primary-foreground",
              )}
            >
              <PencilLineIcon className="size-4" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className={optionTitle}>Assignment</span>
              <span className={optionDescription}>
                Writes the whole assignment in a template you pick
              </span>
            </span>
            <code className="hidden shrink-0 font-mono text-xs text-muted-foreground sm:block">
              @assignment
            </code>
          </MenuOption>
        </>
      )}

      {(templates.length > 0 || isTemplateStep) && (
        <MenuHeading>
          {isTemplateStep ? "Which template should it use?" : "Templates"}
        </MenuHeading>
      )}
      {isTemplateStep && templates.length === 0 && (
        <p className="px-2 py-3 text-xs text-muted-foreground">
          Loading your templates…
        </p>
      )}
      {templates.map((template) => (
        <MenuOption
          key={template.id}
          optionId={template.id}
          onChoose={mentionChosen}
        >
          <span className={tile}>
            <FileTextIcon className="size-4" strokeWidth={1.75} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={optionTitle}>{template.name}</span>
            {template.description && (
              <span className={optionDescription}>{template.description}</span>
            )}
          </span>
          {(template.isDefault || template.userId) && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {template.isDefault ? "Default" : "Yours"}
            </span>
          )}
        </MenuOption>
      ))}
      {isTemplateStep && (
        <MenuOption optionId={NO_TEMPLATE_OPTION} onChoose={mentionChosen}>
          <span className={cn(tile, "border-dashed")} />
          <span className="min-w-0 flex-1">
            <span className={optionTitle}>No template</span>
            <span className={optionDescription}>
              Plain pages, you can pick one later
            </span>
          </span>
        </MenuOption>
      )}
    </ComposerMenu>
  );
}
