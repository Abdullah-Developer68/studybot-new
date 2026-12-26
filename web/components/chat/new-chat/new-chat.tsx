"use client";

import { ChatInput } from "@/components/chat/composer/chat-input";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { ChatDisclaimer, ChatGreeting } from "./chat-empty";

// On phones, the greeting stays centered while the input sits at the bottom
export function NewChat() {
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();

  return (
    <>
      <section
        ref={attachScroll}
        className="scrollbar-none flex min-h-0 flex-1 flex-col overflow-y-auto px-3 sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-7 pt-8 sm:justify-center sm:pb-16">
          <span className="flex-1 sm:hidden" />
          <ChatGreeting />
          <span className="flex-1 sm:hidden" />
          <div className="sticky bottom-0 z-10 -mx-3 bg-card px-3 pb-3 sm:static sm:mx-0 sm:bg-transparent sm:p-0">
            <div className="mb-3 sm:hidden">
              <ChatDisclaimer />
            </div>
            <ChatInput />
          </div>
        </div>
      </section>
      {scrollbar}
      <div className="hidden shrink-0 px-6 pb-4 sm:block">
        <ChatDisclaimer />
      </div>
    </>
  );
}
