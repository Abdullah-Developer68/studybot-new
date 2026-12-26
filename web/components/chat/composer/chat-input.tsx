"use client";

import { useEffect, useId, useRef } from "react";
import { ArrowUpIcon, BoxIcon, PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useIsMobile } from "@/hooks/use-media-query";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { cn } from "@/lib/utils";
import {
  CREATE_SKILL_OPTION,
  useCanSend,
  useComposerActions,
  useComposerText,
  useHighlightedOptionId,
  useIsCreateSkillOpen,
  useIsSkillsMenuOpen,
  usePickedSkill,
} from "@/zustand/stores/composer-store";
import {
  useConversationActions,
  useConversationStatus,
  useIsReplying,
  useOpenChatId,
} from "@/zustand/stores/conversation-store";
import { useSelectedModel } from "@/zustand/stores/models-store";
import { useSkills } from "@/zustand/stores/skills-store";
import { ContextMeter } from "./context-meter";
import { ModelSelector } from "./model-selector";
import {
  SkillsMenu,
  SkillsMenuIdContext,
  skillOptionDomId,
} from "./skills-menu";

// Chat composer with "/" skills menu and skill chips.
// Opens the menu downwards on desktop new-chat where the input sits mid-page.
export function ChatInput({ className }: { className?: string }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const menuId = useId();
  const [attachTextScroll, textScrollbar] = useScrollbar<HTMLTextAreaElement>();
  const isMobile = useIsMobile();
  const activeChatId = useActiveChatId();
  const isNewChat = useOpenChatId() === null;
  const text = useComposerText();
  const skill = usePickedSkill();
  const menuOpen = useIsSkillsMenuOpen();
  const skills = useSkills();
  const highlighted = useHighlightedOptionId();
  const createOpen = useIsCreateSkillOpen();
  const hasText = useCanSend();
  const hasModel = useSelectedModel() !== undefined;
  const isReplying = useIsReplying();
  const isChatReady = useConversationStatus() === "ready";
  const canSend = hasText && hasModel && isChatReady && !isReplying;
  const actions = useComposerActions();
  const { messageSent } = useConversationActions();

  // A picked skill is sent as its slash command
  const send = () => {
    if (!canSend) return;
    const command = skill ? `/${skill.command}` : "";
    messageSent(activeChatId, `${command} ${text}`.trim());
    actions.composerCleared();
  };

  const menuSide = isNewChat && !isMobile ? "bottom" : "top";

  // Refocus the input after closing the create-skill dialog
  const wasCreateOpen = useRef(createOpen);
  useEffect(() => {
    if (wasCreateOpen.current && !createOpen) textareaRef.current?.focus();
    wasCreateOpen.current = createOpen;
  }, [createOpen]);

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const options = [CREATE_SKILL_OPTION, ...skills.map((s) => s.id)];
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next =
          (options.indexOf(highlighted) + step + options.length) %
          options.length;
        actions.optionHighlighted(options[next]);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        actions.optionChosen(highlighted);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        actions.skillsMenuDismissed();
        return;
      }
    }
    if (event.key === "Backspace" && text === "" && skill) {
      actions.skillRemoved();
      return;
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      send();
    }
  };

  return (
    <SkillsMenuIdContext value={menuId}>
      <div className={cn("relative", className)}>
        {menuOpen && (
          <SkillsMenu
            className={cn(
              "absolute inset-x-0 z-20",
              menuSide === "top"
                ? "bottom-full mb-2 max-h-[min(380px,calc(100dvh-220px))]"
                : "top-full mt-2 max-h-[min(340px,calc(100dvh-460px))]",
              "min-h-[180px]",
            )}
          />
        )}

        <div
          className="rounded-xl border border-input bg-card p-3 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.15)] transition-colors focus-within:border-ring dark:shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]"
          onClick={(event) => {
            if (event.target === event.currentTarget)
              textareaRef.current?.focus();
          }}
        >
          <div className="relative flex items-start gap-1.5">
            {skill && (
              <span className="mt-1 ml-1.5 inline-flex h-6 shrink-0 items-center gap-1.5 text-sm font-medium text-skill">
                <BoxIcon className="size-4" strokeWidth={1.75} />
                {skill.name}
                <button
                  type="button"
                  aria-label={`Remove ${skill.name}`}
                  onClick={() => {
                    actions.skillRemoved();
                    textareaRef.current?.focus();
                  }}
                  className="rounded-sm p-0.5 text-skill/70 hover:bg-skill-tint hover:text-skill"
                >
                  <XIcon className="size-3" strokeWidth={2} />
                </button>
              </span>
            )}
            <Textarea
              ref={(node) => {
                textareaRef.current = node;
                attachTextScroll(node);
              }}
              rows={1}
              value={text}
              onChange={(event) => actions.textChanged(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={
                skill
                  ? "Add details…"
                  : isNewChat
                    ? "Ask anything about your course…"
                    : "Ask a follow-up, or drop in slides, notes or a PDF…"
              }
              aria-label="Message StudyBot"
              role="combobox"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              aria-autocomplete="list"
              aria-activedescendant={
                menuOpen ? skillOptionDomId(menuId, highlighted) : undefined
              }
              className={cn(
                "scrollbar-none max-h-48 flex-1 resize-none rounded-none border-0 bg-transparent px-1.5 py-1 text-sm leading-normal shadow-none placeholder:text-muted-foreground focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent",
                isNewChat ? "min-h-14" : "min-h-11",
              )}
            />
            {textScrollbar}
          </div>

          <div className="mt-1 flex items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              className="shrink-0 rounded-full border-input bg-card dark:bg-card"
              aria-label="Add files"
            >
              <PlusIcon strokeWidth={1.75} />
            </Button>
            <ModelSelector />
            <span className="flex-1" />
            <ContextMeter />
            <Button
              size="icon"
              className="shrink-0 rounded-full disabled:opacity-35"
              disabled={!canSend}
              aria-label="Send message"
              onClick={send}
            >
              <ArrowUpIcon strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      </div>
    </SkillsMenuIdContext>
  );
}
