"use client";

import { useEffect, useRef } from "react";
import { ChatInput } from "@/components/chat/composer/chat-input";
import { Button } from "@/components/ui/button";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { useScrollbar } from "@/hooks/use-scrollbar";
import {
  useConversationActions,
  useConversationStatus,
  useMessages,
} from "@/zustand/stores/conversation-store";
import { AssistantMessage, ReplyStatus, UserMessage } from "./chat-messages";

// Closer to the bottom than this counts as reading the newest message
const NEAR_BOTTOM_PX = 120;

// Messages of the open chat with the input pinned below
export function Conversation() {
  const activeChatId = useActiveChatId();
  const messages = useMessages();
  const status = useConversationStatus();
  const { conversationOpened } = useConversationActions();
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();
  const scrollRef = useRef<HTMLElement>(null);
  const lastMessageId = useRef<string | undefined>(undefined);

  // Loads the messages; a chat that is already open is left alone
  useEffect(() => {
    if (activeChatId) void conversationOpened(activeChatId);
  }, [activeChatId, conversationOpened]);

  // Jump to a new message, then follow the reply unless the user scrolled up
  useEffect(() => {
    const el = scrollRef.current;
    const newest = messages.at(-1);
    if (!el || !newest) return;
    const isNew = newest.id !== lastMessageId.current;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (isNew || distance < NEAR_BOTTOM_PX) el.scrollTop = el.scrollHeight;
    lastMessageId.current = newest.id;
  }, [messages]);

  return (
    <>
      <section
        ref={(node) => {
          scrollRef.current = node;
          attachScroll(node);
        }}
        className="scrollbar-none min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-[768px] flex-col gap-7 px-4 pt-6 pb-8 sm:px-6 sm:pt-9">
          {status === "loading" && <MessagesSkeleton />}
          {status === "failed" && <MessagesFailed />}
          {messages.map((message) =>
            message.role === "user" ? (
              <UserMessage key={message.id} id={message.id} />
            ) : (
              <AssistantMessage key={message.id} id={message.id} />
            ),
          )}
          <ReplyStatus />
        </div>
      </section>
      {scrollbar}

      <div className="shrink-0 bg-linear-to-b from-transparent to-card to-30% px-3 pt-2 pb-3 sm:px-6 sm:pt-3 sm:pb-5">
        <ChatInput className="mx-auto w-full max-w-[720px]" />
      </div>
    </>
  );
}

function MessagesSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-7">
      <span className="h-11 w-3/5 animate-pulse self-end rounded-xl bg-muted" />
      <div className="flex flex-col gap-3">
        <span className="h-3 w-full animate-pulse rounded-full bg-muted" />
        <span className="h-3 w-11/12 animate-pulse rounded-full bg-muted" />
        <span className="h-3 w-2/3 animate-pulse rounded-full bg-muted" />
      </div>
    </div>
  );
}

function MessagesFailed() {
  const activeChatId = useActiveChatId();
  const { conversationOpened } = useConversationActions();
  if (!activeChatId) return null;

  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center text-sm text-muted-foreground">
      This chat could not be loaded.
      <Button
        variant="outline"
        className="h-8 rounded-full border-input bg-card px-3 text-[13px] dark:bg-card"
        onClick={() => conversationOpened(activeChatId)}
      >
        Try again
      </Button>
    </div>
  );
}
