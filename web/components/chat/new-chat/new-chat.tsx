"use client";

import { ChatInput } from "@/components/chat/composer/chat-input";
import { useScrollbar } from "@/hooks/use-scrollbar";
import {
  useConversationError,
  useConversationErrorChatId,
} from "@/zustand/stores/conversation-store";
import { ChatDisclaimer, ChatGreeting, ChatSuggestions } from "./chat-empty";

// On phones, the input sits at the bottom below the suggestions
export function NewChat() {
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();
  const error = useConversationError();
  const errorChatId = useConversationErrorChatId();
  const visibleError = error && errorChatId === null ? error : null;

  return (
    <>
      <section
        ref={attachScroll}
        className="scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto px-3 sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-7 pt-8 sm:justify-center sm:pb-10">
          <span className="flex-1 sm:hidden" />
          <ChatGreeting />
          <div className="sticky bottom-0 z-10 -mx-3 bg-card px-3 pb-3 max-sm:order-last sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <div className="mb-3 sm:hidden">
              <ChatDisclaimer />
            </div>
            {visibleError && (
              <p className="mb-2.5 rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-xs text-destructive">
                {visibleError}
              </p>
            )}
            <ChatInput />
          </div>
          <ChatSuggestions />
          <span className="flex-1 sm:hidden" />
        </div>
      </section>
      {scrollbar}
      <div className="hidden shrink-0 px-6 pb-4 sm:block">
        <ChatDisclaimer />
      </div>
    </>
  );
}
