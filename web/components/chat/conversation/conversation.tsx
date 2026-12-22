"use client";

import { useEffect, useRef } from "react";
import { Loader2Icon } from "lucide-react";
import { ChatInput } from "@/components/chat/composer/chat-input";
import { streamChatReply } from "@/components/chat/stream-chat";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { api } from "@/lib/api-client";
import type { Conversation as ConversationType } from "@/types/chat";
import { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import { useIsWebSearchOn } from "@/zustand/stores/composer-store";
import {
  getStreamingChatId,
  useActiveConversation,
  useConversationActions,
  useConversationError,
  useConversationErrorChatId,
  useIsConversationLoading,
  useIsStreaming,
  useMessages,
  useStreamingChatId,
  useStreamingText,
} from "@/zustand/stores/conversation-store";
import { useSelectedModel } from "@/zustand/stores/models-store";
import { useThreadsActions } from "@/zustand/stores/threads-store";
import { useUserActions } from "@/zustand/stores/user-store";
import { AnswerText } from "./answer-text";
import { AssistantMessage, UserMessage } from "./chat-messages";

// Displays the active chat's persisted messages plus live streamed assistant tokens
export function Conversation() {
  const chatId = useActiveChatId();
  const activeConversation = useActiveConversation();
  const messages = useMessages();
  const isLoading = useIsConversationLoading();
  const isStreaming = useIsStreaming();
  const streamingChatId = useStreamingChatId();
  const streamingText = useStreamingText();
  const error = useConversationError();
  const errorChatId = useConversationErrorChatId();
  const selectedModel = useSelectedModel();
  const webSearch = useIsWebSearchOn();
  const actions = useConversationActions();
  const threadsActions = useThreadsActions();
  const userActions = useUserActions();
  const assignmentsActions = useAssignmentsActions();
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();
  const bottomRef = useRef<HTMLDivElement>(null);

  const isStreamingThisChat = isStreaming && streamingChatId === chatId;
  const lastQuestion = messages.findLast((m) => m.role === "user");
  const isWriting =
    lastQuestion?.role === "user" && lastQuestion.command === "assignment";
  const visibleError =
    error && (errorChatId === null || errorChatId === chatId) ? error : null;

  useEffect(() => {
    if (!chatId) return;
    // Skip initial fetch when this chat is already streaming from a new-chat send
    if (getStreamingChatId() === chatId) return;

    let active = true;
    actions.loadStarted(chatId);

    api
      .get<{ conversation: ConversationType }>(
        `/chats/${encodeURIComponent(chatId)}`,
      )
      .then(({ data }) => {
        if (!active) return;
        actions.conversationLoaded(data.conversation);
      })
      .catch(() => {
        if (!active) return;
        actions.streamFailed("Could not load this conversation.", chatId);
      });

    return () => {
      active = false;
    };
  }, [chatId, actions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamingText]);

  const regenerateLast = async () => {
    if (!chatId || isStreaming) return;
    if (lastQuestion?.role !== "user") return;

    actions.streamStarted(chatId);
    await streamChatReply({
      chatId,
      text: lastQuestion.text,
      modelId: selectedModel.id,
      modelCost: selectedModel.cost,
      webSearch,
      regenerate: true,
      conversationActions: actions,
      threadsActions,
      userActions,
      assignmentsActions,
    });
  };

  const showingWrongChat =
    activeConversation !== null &&
    chatId !== null &&
    activeConversation.id !== chatId;

  return (
    <>
      <section
        ref={attachScroll}
        className="scrollbar-none min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-[768px] flex-col gap-7 px-4 pt-6 pb-8 sm:px-6 sm:pt-9">
          {(isLoading || showingWrongChat) && !isStreamingThisChat ? (
            <div className="flex items-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
              Loading conversation…
            </div>
          ) : (
            messages.map((message, idx) =>
              message.role === "user" ? (
                <UserMessage key={message.id} id={message.id} />
              ) : (
                <AssistantMessage
                  key={message.id}
                  id={message.id}
                  onRegenerate={
                    idx === messages.length - 1 ? regenerateLast : undefined
                  }
                />
              ),
            )
          )}

          {isStreamingThisChat && (
            <div className="flex flex-col gap-3 text-[14.5px] leading-[1.65]">
              {streamingText ? (
                <AnswerText text={streamingText} />
              ) : (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2Icon className="size-4 animate-spin" />
                  {isWriting ? "Writing your assignment" : "Thinking"} with{" "}
                  {selectedModel.name}…
                </div>
              )}
            </div>
          )}

          {visibleError && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
              {visibleError}
            </p>
          )}

          <div ref={bottomRef} />
        </div>
      </section>
      {scrollbar}

      <div className="shrink-0 bg-linear-to-b from-transparent to-card to-30% px-3 pt-2 pb-3 sm:px-6 sm:pt-3 sm:pb-5">
        <ChatInput className="mx-auto w-full max-w-[720px]" />
      </div>
    </>
  );
}
