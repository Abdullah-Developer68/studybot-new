"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";
import {
  ArrowUpIcon,
  BoxIcon,
  FileTextIcon,
  GlobeIcon,
  Loader2Icon,
  PencilLineIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import { streamChatReply } from "@/components/chat/stream-chat";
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
import { UPLOAD_ACCEPT } from "@/lib/file-kinds";
import { cn } from "@/lib/utils";
import type { Attachment, Thread } from "@/types/chat";
import {
  useCanSend,
  useComposerActions,
  useComposerCaret,
  useComposerText,
  useHighlightedOptionId,
  useIsAssignmentPicked,
  useIsCreateSkillOpen,
  useIsMentionMenuOpen,
  useIsSkillsMenuOpen,
  useIsUploadingFile,
  useIsWebSearchOn,
  useMenuOptionIds,
  usePendingAttachments,
  usePickedSkill,
  usePickedTemplateId,
} from "@/zustand/stores/composer-store";
import {
  useConversationActions,
  useIsStreaming,
} from "@/zustand/stores/conversation-store";
import { useSelectedModel } from "@/zustand/stores/models-store";
import { useTemplates } from "@/zustand/stores/templates-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import { ComposerMenuIdContext, menuOptionDomId } from "./composer-menu";
import { ContextMeter } from "./context-meter";
import { MentionMenu } from "./mention-menu";
import { ModelSelector } from "./model-selector";
import { SkillsMenu } from "./skills-menu";

export function ChatInput({ className }: { className?: string }) {
  const router = useRouter();
  const activeChatId = useActiveChatId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const [attachTextScroll, textScrollbar] = useScrollbar<HTMLTextAreaElement>();
  const [uploadError, setUploadError] = useState<string | null>(null);
  const isMobile = useIsMobile();
  const isNewChat = activeChatId === null;
  const text = useComposerText();
  const skill = usePickedSkill();
  const pickedTemplateId = usePickedTemplateId();
  const pendingAttachments = usePendingAttachments();
  const isUploadingFile = useIsUploadingFile();
  const webSearch = useIsWebSearchOn();
  const isAssignment = useIsAssignmentPicked();
  const mentionsOpen = useIsMentionMenuOpen();
  const skillsOpen = useIsSkillsMenuOpen();
  const menuOpen = mentionsOpen || skillsOpen;
  const options = useMenuOptionIds();
  const caret = useComposerCaret();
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
  const assignmentsActions = useAssignmentsActions();

  const attachTextarea = useCallback(
    (node: HTMLTextAreaElement | null) => {
      textareaRef.current = node;
      attachTextScroll(node);
    },
    [attachTextScroll],
  );

  const pickedTemplate =
    templates.find((t) => t.id === pickedTemplateId) ?? null;
  const menuClass = cn(
    "absolute inset-x-0 z-20 min-h-[180px]",
    isNewChat && !isMobile
      ? "top-full mt-2 max-h-[min(340px,calc(100dvh-600px))]"
      : "bottom-full mb-2 max-h-[min(380px,calc(100dvh-220px))]",
  );

  // Picking from the "@" menu takes the typed word out, so the caret has to follow
  useEffect(() => {
    const node = textareaRef.current;
    if (
      node &&
      document.activeElement === node &&
      node.selectionEnd !== caret
    ) {
      node.setSelectionRange(caret, caret);
    }
  }, [text, caret]);

  const wasCreateOpen = useRef(createOpen);
  useEffect(() => {
    if (wasCreateOpen.current && !createOpen) textareaRef.current?.focus();
    wasCreateOpen.current = createOpen;
  }, [createOpen]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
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
    } catch (err) {
      actions.uploadFailed();
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.error?.message
        : undefined;
      setUploadError(msg || "Could not upload file. Please try another file.");
    }
  };

  const handleSend = async () => {
    if (!canSend || isStreaming) return;

    const draft = {
      text,
      pickedSkillId: skill?.id ?? null,
      pickedTemplateId,
      isAssignmentPicked: isAssignment,
      pendingAttachments,
    };
    const promptText =
      text.trim() ||
      (isAssignment
        ? "Write the assignment described in the attached file."
        : skill
          ? `Apply /${skill.command}`
          : "Review the attached file.");
    const command = isAssignment ? ("assignment" as const) : null;
    const skillToUse = skill;
    const templateToUse = pickedTemplate;
    const filesToSend = pendingAttachments;

    setUploadError(null);
    conversationActions.errorCleared();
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
        command,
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

      void streamChatReply({
        chatId: targetChatId,
        text: promptText,
        modelId: selectedModel.id,
        modelCost: selectedModel.cost,
        skillId: skillToUse?.id ?? null,
        templateId: templateToUse?.id ?? null,
        command,
        fileIds: filesToSend.map((f) => f.id),
        webSearch,
        conversationActions,
        threadsActions,
        userActions,
        assignmentsActions,
      });
    } catch (err) {
      actions.composerRestored(draft);
      const msg = axios.isAxiosError(err)
        ? err.response?.data?.error?.message
        : undefined;
      conversationActions.streamFailed(
        msg ||
          "Could not start the chat. Please check your session and try again.",
        activeChatId,
      );
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (menuOpen) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const at = options.indexOf(highlighted ?? "");
        const next = (at + step + options.length) % options.length;
        actions.optionHighlighted(options[next]);
        return;
      }
      const isPick = event.key === "Enter" || event.key === "Tab";
      if (isPick && highlighted && !event.shiftKey) {
        event.preventDefault();
        if (mentionsOpen) actions.mentionChosen(highlighted);
        else actions.optionChosen(highlighted);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (mentionsOpen) actions.mentionsDismissed();
        else actions.skillsMenuDismissed();
        return;
      }
    }
    if (event.key === "Backspace" && text === "") {
      // The last thing picked goes first
      if (pickedTemplate) actions.templatePicked(null);
      else if (isAssignment) actions.assignmentRemoved();
      else if (skill) actions.skillRemoved();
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
    <ComposerMenuIdContext value={menuId}>
      <div className={cn("relative", className)}>
        <input
          ref={fileInputRef}
          type="file"
          accept={UPLOAD_ACCEPT}
          onChange={handleFileChange}
          className="hidden"
        />

        {mentionsOpen ? (
          <MentionMenu className={menuClass} />
        ) : (
          skillsOpen && <SkillsMenu className={menuClass} />
        )}

        <div
          className="rounded-xl border border-input bg-card p-3 shadow-[0_8px_24px_-12px_rgb(0_0_0/0.15)] transition-colors focus-within:border-ring dark:shadow-[0_8px_24px_-12px_rgb(0_0_0/0.6)]"
          onClick={(event) => {
            if (event.target === event.currentTarget)
              textareaRef.current?.focus();
          }}
        >
          {(pendingAttachments.length > 0 ||
            pickedTemplate ||
            isAssignment) && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5 px-1">
              {isAssignment && (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">
                  <PencilLineIcon className="size-3.5" strokeWidth={1.75} />
                  Assignment
                  <button
                    type="button"
                    onClick={actions.assignmentRemoved}
                    className="rounded-sm p-0.5 opacity-70 hover:opacity-100"
                    aria-label="Remove the assignment command"
                  >
                    <XIcon className="size-3" />
                  </button>
                </span>
              )}
              {isAssignment && !pickedTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    actions.templateStepOpened();
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-input px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  <FileTextIcon className="size-3.5" strokeWidth={1.75} />
                  Choose a template
                </button>
              )}
              {pickedTemplate && (
                <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2 py-1 text-xs font-medium">
                  <FileTextIcon className="size-3.5" strokeWidth={1.75} />
                  <span className="max-w-[220px] truncate">
                    {pickedTemplate.name}
                  </span>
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
              ref={attachTextarea}
              rows={1}
              value={text}
              onChange={(event) =>
                actions.textChanged(
                  event.target.value,
                  event.target.selectionEnd,
                )
              }
              onSelect={(event) =>
                actions.caretMoved(event.currentTarget.selectionEnd)
              }
              onKeyDown={onKeyDown}
              placeholder={
                isAssignment
                  ? "What is the assignment about? Paste the task or question…"
                  : skill
                    ? "Add details…"
                    : isNewChat
                      ? "Ask anything… (@ for an assignment, / for skills)"
                      : "Ask a follow-up… (@ for an assignment or template)"
              }
              aria-label="Message StudyBot"
              role="combobox"
              aria-expanded={menuOpen}
              aria-controls={menuOpen ? menuId : undefined}
              aria-autocomplete="list"
              aria-activedescendant={
                menuOpen && highlighted
                  ? menuOptionDomId(menuId, highlighted)
                  : undefined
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
              <DropdownMenuContent
                align="start"
                side="top"
                className="max-h-[min(420px,60dvh)] w-64 overflow-y-auto"
                // The next step happens in the text field
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  textareaRef.current?.focus();
                }}
              >
                <DropdownMenuItem onClick={() => fileInputRef.current?.click()}>
                  <PlusIcon className="size-4" strokeWidth={1.75} />
                  Upload file (docs, PDF, image, audio, video)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={actions.assignmentPicked}>
                  <PencilLineIcon className="size-4" strokeWidth={1.75} />
                  Write an assignment
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  Reference a template
                </DropdownMenuLabel>
                {templates.map((tpl) => (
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
                "h-8 shrink-0 gap-1.5 rounded-full px-2 text-[13px] text-muted-foreground sm:px-3",
                webSearch && "bg-muted text-foreground",
              )}
            >
              <GlobeIcon className="size-3.5" strokeWidth={1.75} />
              Search
            </Button>
            <ModelSelector />
            <span className="ml-auto" />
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
          {uploadError && (
            <p className="mt-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive">
              {uploadError}
            </p>
          )}
        </div>
      </div>
    </ComposerMenuIdContext>
  );
}
