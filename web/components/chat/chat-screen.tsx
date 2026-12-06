"use client";

import { useActiveThreadId } from "@/zustand/stores/threads-store";
import { useMessages } from "@/zustand/stores/conversation-store";
import { AppSidebar } from "@/components/sidebar/app-sidebar";
import {
  ChatDisclaimer,
  ChatGreeting,
  ChatSuggestions,
} from "./new-chat/chat-empty";
import { ChatHeader } from "./chat-header";
import { ChatInput } from "./composer/chat-input";
import {
  AnswerTable,
  AssistantMessage,
  UserMessage,
} from "./conversation/chat-messages";
import { useScrollbar } from "@/hooks/use-scrollbar";

// Main chat layout: sidebar, header, and either a chat or the new-chat view
export function ChatScreen() {
  const activeThreadId = useActiveThreadId();

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <AppSidebar />

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card sm:my-2 sm:mr-2 sm:rounded-lg sm:border sm:border-border">
        <ChatHeader />
        {
          // Key resets scroll when switching chats
          activeThreadId ? <Conversation key={activeThreadId} /> : <NewChat />
        }
      </main>
    </div>
  );
}

function Conversation() {
  const messages = useMessages();
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();

  return (
    <>
      <section
        ref={attachScroll}
        className="scrollbar-none min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto flex w-full max-w-[768px] flex-col gap-7 px-4 pt-6 pb-8 sm:px-6 sm:pt-9">
          {messages.map((message) =>
            message.role === "user" ? (
              <UserMessage key={message.id} id={message.id} />
            ) : (
              <AssistantMessage key={message.id} id={message.id}>
                <SampleAnswer />
              </AssistantMessage>
            ),
          )}
        </div>
      </section>
      {scrollbar}

      <div className="shrink-0 bg-linear-to-b from-transparent to-card to-30% px-3 pt-2 pb-3 sm:px-6 sm:pt-3 sm:pb-5">
        <ChatInput className="mx-auto w-full max-w-[720px]" />
      </div>
    </>
  );
}

// Sample reply body until streaming markdown is wired up
function SampleAnswer() {
  return (
    <>
      <p>
        Both divide a cell&apos;s nucleus, but they serve different jobs.{" "}
        <strong className="font-semibold">Mitosis</strong> makes identical body
        cells for growth and repair;{" "}
        <strong className="font-semibold">meiosis</strong> makes genetically
        unique gametes for sexual reproduction (slides 8–14).
      </p>
      <AnswerTable>
        <thead>
          <tr>
            <th>Feature</th>
            <th>Mitosis</th>
            <th>Meiosis</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Divisions</td>
            <td>One</td>
            <td>Two (I and II)</td>
          </tr>
          <tr>
            <td>Daughter cells</td>
            <td>2, diploid (2n)</td>
            <td>4, haploid (n)</td>
          </tr>
          <tr>
            <td>Crossing over</td>
            <td>No</td>
            <td>Yes, prophase I</td>
          </tr>
        </tbody>
      </AnswerTable>
      <p>
        Quiz tip: if a question mentions <em>homologous pairs separating</em>,
        it&apos;s meiosis I. Sister chromatids separating happens in mitosis and
        meiosis II.
      </p>
    </>
  );
}

// On phones, the input sits at the bottom below the suggestions
function NewChat() {
  const [attachScroll, scrollbar] = useScrollbar<HTMLElement>();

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
