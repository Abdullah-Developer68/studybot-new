"use client";

import { ChatInput } from "@/components/chat/composer/chat-input";
import { useScrollbar } from "@/hooks/use-scrollbar";
import { useMessages } from "@/zustand/stores/conversation-store";
import { AnswerTable, AssistantMessage, UserMessage } from "./chat-messages";

// Messages of the open chat with the input pinned below
export function Conversation() {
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
