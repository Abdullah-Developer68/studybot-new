import { create } from "zustand";
import { sampleConversation } from "@/components/chat/data";
import type { Conversation } from "@/types/chat";
import { useActiveThreadId } from "./threads-store";

type ConversationStore = {
  conversation: Conversation;
};

// Store (every saved chat uses sample data until the backend is ready)
const useConversationStore = create<ConversationStore>()(() => ({
  conversation: sampleConversation,
}));

// State selectors
export const useMessages = () =>
  useConversationStore((s) => s.conversation.messages);

// Computed selectors
export const useMessage = (id: string) =>
  useConversationStore((s) => s.conversation.messages.find((m) => m.id === id));
export const useAttachment = (id: string) =>
  useConversationStore((s) =>
    s.conversation.messages
      .flatMap((m) => (m.role === "user" ? m.attachments : []))
      .find((a) => a.id === id),
  );

// Returns the active chat, or null on the new-chat screen
export function useActiveConversation() {
  const activeThreadId = useActiveThreadId();
  const conversation = useConversationStore((s) => s.conversation);
  return activeThreadId === null ? null : conversation;
}
