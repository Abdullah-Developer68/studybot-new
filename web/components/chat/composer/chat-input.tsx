"use client";

import { useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpIcon,
  BoxIcon,
  FileTextIcon,
  GlobeIcon,
  Loader2Icon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useIsMobile } from "@/hooks/use-media-query";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import type { Attachment, Conversation, Thread } from "@/types/chat";
import {
  CREATE_SKILL_OPTION,
  useCanSend,
  useComposerActions,
  useComposerText,
  useHighlightedOptionId,
  useIsCreateSkillOpen,
  useIsSkillsMenuOpen,
  useIsUploadingFile,
  useIsWebSearchOn,
  usePendingAttachments,
  usePickedSkill,
  usePickedTemplateId,
} from "@/zustand/stores/composer-store";
import {
  useConversationActions,
  useIsStreaming,
} from "@/zustand/stores/conversation-store";
import { useSelectedModel } from "@/zustand/stores/models-store";
import { useSkills } from "@/zustand/stores/skills-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { ContextMeter } from "./context-meter";
import { ModelSelector } from "./model-selector";
import {
  SkillsMenu,
  SkillsMenuIdContext,
  skillOptionDomId,
} from "./skills-menu";

// Runs outside component lifecycle so navigating from /chat to /chat/[id] never aborts the stream
async function streamReplyToStore(params: {
  chatId: string;
  text: string;
  modelId: string;
  modelCost: number;
  skillId: string | null;
  templateId: string | null;
  fileIds: string[];
  webSearch: boolean;
  conversationActions: ReturnType<typeof useConversationActions>;
  threadsActions: ReturnType<typeof useThreadsActions>;
  userActions: ReturnType<typeof useUserActions>;
}) {
  const {
    chatId,
    text,
    modelId,
    modelCost,
    skillId,
    templateId,
    fileIds,
    webSearch,
    conversationActions,
    threadsActions,
    userActions,
  } = params;

  try {
    const res = await fetch(`/api/chats/${chatId}/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        modelId,
        skillId,
        templateId,
        fileIds,
        webSearch,
      }),
    });

    if (!res.ok || !res.body) {
      throw new Error(`Request failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let streamed = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      if (chunk) {
        streamed += chunk;
        if (!streamed.startsWith("__STUDYBOT_ERROR__:")) {
          conversationActions.streamChunkAppended(chunk);
        }
      }
    }

    if (streamed.startsWith("__STUDYBOT_ERROR__:")) {
      conversationActions.streamFailed(
        streamed.replace("__STUDYBOT_ERROR__:", "").trim(),
      );
      return;
    }

    userActions.creditsSpent(modelCost);

    const { data } = await api.get<{ conversation: Conversation }>(
      `/chats/${chatId}`,
    );
    conversationActions.streamCompleted(data.conversation);
    threadsActions.threadUpdated({
      id: data.conversation.id,
      title: data.conversation.title,
      course: data.conversation.course,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Failed to get a response. Please try again.";
    conversationActions.streamFailed(msg);
  }
}

export function ChatInput({ className }: { className?: string }) {
  const router = useRouter();
  const activeChatId = useActiveChatId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const [attachTextScroll, textScrollbar] = useScrollbar<HTMLTextAreaElement>();
  const isMobile = useIsMobile();
  const isNewChat = activeChatId === null;
  const text = useComposerText();
  const skill = usePickedSkill();
  const pickedTemplateId = usePickedTemplateId();
  const pendingAttachments = usePendingAttachments();
  const isUploadingFile = useIsUploadingFile();
  const webSearch = useIsWebSearchOn();
  const menuOpen = useIsSkillsMenuOpen();
  const skills = useSkills();
  const templates = useTemplates();
  const selectedModel = useSelectedModel();
  const highlighted = useHighlightedOptionId();
  const createOpen = useIsCreateSkillOpen();
  const canSend = useCanSend();
  const isStreaming = useIsStreaming();
  const actions = useComposerActions();
  const conversationActions = useConversationActions();
  const threadsActions = useThreadsActions();
  const userActions = useUserActions();

  const pickedTemplate =
    templates.find((t) => t.id === pickedTemplateId) ?? null;
  const menuSide = isNewChat && !isMobile ? "bottom" : "top";

  const wasCreateOpen = useRef(createOpen);
  useEffect(() => {
    if (wasCreateOpen.current && !createOpen) textareaRef.current?.focus();
    wasCreateOpen.current = createOpen;
  }, [createOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    actions.uploadStarted();
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post<{ file: Attachment }>(
        "/files/upload",
        form,
        { headers: { "Content-Type": "multipart/form-data" } },
      );
      actions.attachmentAdded(data.file);
    } catch {
      actions.uploadFailed();
    }
  };

  const handleSend = async () => {
    if (!canSend || isStreaming) return;

    const promptText =
      text.trim() ||
      (skill ? `Apply /${skill.command}` : "Review the attached file.");
    const skillToUse = skill;
    const templateToUse = pickedTemplate;
    const filesToSend = pendingAttachments;

    actions.composerCleared();

    try {
      let targetChatId = activeChatId;
      const optimisticUserMessage = {
        id: `temp-${Date.now()}`,
        role: "user" as const,
        text: promptText,
        attachments: filesToSend,
        skill: skillToUse
          ? {
              id: skillToUse.id,
              name: skillToUse.name,
              command: skillToUse.command,
            }
          : null,
        templateName: templateToUse?.name ?? null,
      };

      if (!targetChatId) {
        const initialTitle = promptText.slice(0, 60);
        const { data } = await api.post<{ chat: Thread }>("/chats", {
          title: initialTitle,
        });
        targetChatId = data.chat.id;
        threadsActions.threadCreated(data.chat);
        // Populate conversation + mark streamingChatId BEFORE navigating so Conversation keeps it
        conversationActions.conversationLoaded({
          id: data.chat.id,
          title: data.chat.title,
          course: data.chat.course ?? null,
          contextUsed: 6,
          messages: [optimisticUserMessage],
        });
        conversationActions.streamStarted(targetChatId);
        router.push(`/chat/${targetChatId}`);
      } else {
        conversationActions.userMessageAppended(optimisticUserMessage);
        conversationActions.streamStarted(targetChatId);
      }

      void streamReplyToStore({
        chatId: targetChatId,
        text: promptText,
        modelId: selectedModel.id,
        modelCost: selectedModel.cost,
        skillId: skillToUse?.id ?? null,
        templateId: templateToUse?.id ?? null,
        fileIds: filesToSend.map((f) => f.id),
        webSearch,
        conversationActions,
        threadsActions,
        userActions,
      });
    } catch {
      conversationActions.streamFailed(
        "Could not start the chat. Please check your session and try again.",
      );
    }
  };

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
      handleSend();
    }
  };

  return (
    <SkillsMenuIdContext value={menuId}>
      <div className={cn("relative", className)}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.xlsx,.md,.txt,.png,.jpg,.jpeg,.webp"
          onChange={handleFileChange}
          className="hidden"
        />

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
          {(pendingAttachments.length > 0 || pickedTemplate) && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
              {pickedTemplate && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium">
                  <FileTextIcon className="size-3.5" strokeWidth={1.75} />
                  {pickedTemplate.name}
                  <button
                    type="button"
                    onClick={() => actions.templatePicked(null)}
                    className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                    aria-label="Remove template"
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              )}
              {pendingAttachments.map((file) => (
                <span
                  key={file.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs"
                >
                  <span className="max-w-[160px] truncate font-medium">
                    {file.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => actions.attachmentRemoved(file.id)}
                    className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                    aria-label={`Remove ${file.name}`}
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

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
                    ? "Ask anything about your course… (type / for skills)"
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
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  disabled={isUploadingFile}
                  className="shrink-0 rounded-full border-input bg-card dark:bg-card"
                  aria-label="Add files or template"
                >
                  {isUploadingFile ? (
                    <Loader2Icon className="size-4 animate-spin" />
                  ) : (
                    <PlusIcon strokeWidth={1.75} />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" side="top" className="w-60">
                <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                  <PlusIcon className="size-4" strokeWidth={1.75} />
                  Upload file (PDF, DOCX, XLSX, MD)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Reference a template
                </DropdownMenuLabel>
                {templates.slice(0, 6).map((tpl) => (
                  <DropdownMenuItem
                    key={tpl.id}
                    onClick={() => actions.templatePicked(tpl.id)}
                  >
                    <FileTextIcon className="size-3.5" strokeWidth={1.75} />
                    <span className="truncate">{tpl.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              aria-pressed={webSearch}
              onClick={actions.webSearchToggled}
              className={cn(
                "h-8 gap-1.5 rounded-full px-3 text-[13px] text-muted-foreground",
                webSearch && "bg-muted text-foreground",
              )}
            >
              <GlobeIcon className="size-3.5" strokeWidth={1.75} />
              Search
            </Button>
            <ModelSelector />
            <span className="flex-1" />
            <ContextMeter />
            <Button
              size="icon"
              className="shrink-0 rounded-full disabled:opacity-35"
              disabled={!canSend || isStreaming}
              aria-label="Send message"
              onClick={handleSend}
            >
              {isStreaming ? (
                <Loader2Icon className="size-4 animate-spin" />
              ) : (
                <ArrowUpIcon strokeWidth={1.75} />
              )}
            </Button>
          </div>
        </div>
      </div>
    </SkillsMenuIdContext>
  );
}
