import { create } from "zustand";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import type { Conversation, Message } from "@/types/chat";

type ConversationStore = {
  conversation: Conversation | null;
  isLoading: boolean;
  isStreaming: boolean;
  streamingChatId: string | null;
  streamingText: string;
  error: string | null;
  errorChatId: string | null;
  actions: {
    loadStarted: (chatId?: string | null) => void;
    conversationLoaded: (conversation: Conversation) => void;
    conversationCleared: () => void;
    errorCleared: () => void;
    userMessageAppended: (message: Message) => void;
    streamStarted: (chatId: string) => void;
    streamChunkAppended: (chunk: string) => void;
    streamCompleted: (conversation: Conversation) => void;
    streamFinished: () => void;
    streamFailed: (error: string, chatId?: string | null) => void;
    messageFeedbackUpdated: (
      messageId: string,
      feedback: number | null,
    ) => void;
    quizAttemptUpdated: (
      quizId: string,
      answers: Record<string, { selectedIndex?: number; revealed?: boolean }>,
      correctCount: number,
    ) => void;
  };
};

const EMPTY_MESSAGES: Message[] = [];

const useConversationStore = create<ConversationStore>()((set) => ({
  conversation: null,
  isLoading: false,
  isStreaming: false,
  streamingChatId: null,
  streamingText: "",
  error: null,
  errorChatId: null,
  actions: {
    loadStarted: (chatId = null) =>
      set((s) => ({
        isLoading: true,
        // Keep an error that just happened for this same chat during navigation
        error: chatId && s.errorChatId === chatId ? s.error : null,
        errorChatId: chatId && s.errorChatId === chatId ? s.errorChatId : null,
      })),
    conversationLoaded: (conversation) =>
      set((s) => ({
        conversation,
        isLoading: false,
        error: s.errorChatId === conversation.id ? s.error : null,
        errorChatId: s.errorChatId === conversation.id ? s.errorChatId : null,
      })),
    conversationCleared: () =>
      set({
        conversation: null,
        isLoading: false,
        isStreaming: false,
        streamingChatId: null,
        streamingText: "",
        error: null,
        errorChatId: null,
      }),
    errorCleared: () => set({ error: null, errorChatId: null }),
    userMessageAppended: (message) =>
      set((s) =>
        s.conversation
          ? {
              conversation: {
                ...s.conversation,
                messages: [...s.conversation.messages, message],
              },
            }
          : s,
      ),
    streamStarted: (chatId) =>
      set({
        isStreaming: true,
        streamingChatId: chatId,
        streamingText: "",
        error: null,
        errorChatId: null,
      }),
    streamChunkAppended: (chunk) =>
      set((s) => ({ streamingText: s.streamingText + chunk })),
    streamCompleted: (conversation) =>
      set((s) => ({
        // Do not clobber another chat if the student switched threads mid-stream
        conversation:
          !s.conversation || s.conversation.id === conversation.id
            ? conversation
            : s.conversation,
        isLoading: false,
        isStreaming: false,
        streamingChatId: null,
        streamingText: "",
        error: null,
        errorChatId: null,
      })),
    streamFinished: () =>
      set({ isStreaming: false, streamingChatId: null, streamingText: "" }),
    streamFailed: (error, chatId = null) =>
      set({
        isLoading: false,
        isStreaming: false,
        streamingChatId: null,
        streamingText: "",
        error,
        errorChatId: chatId,
      }),
    messageFeedbackUpdated: (messageId, feedback) =>
      set((s) =>
        s.conversation
          ? {
              conversation: {
                ...s.conversation,
                messages: s.conversation.messages.map((m) =>
                  m.id === messageId && m.role === "assistant"
                    ? { ...m, feedback }
                    : m,
                ),
              },
            }
          : s,
      ),
    quizAttemptUpdated: (quizId, answers, correctCount) =>
      set((s) =>
        s.conversation
          ? {
              conversation: {
                ...s.conversation,
                messages: s.conversation.messages.map((m) =>
                  m.role === "assistant" && m.quiz?.id === quizId
                    ? {
                        ...m,
                        quiz: { ...m.quiz, answers, correctCount },
                      }
                    : m,
                ),
              },
            }
          : s,
      ),
  },
}));

export const useMessages = () =>
  useConversationStore((s) => s.conversation?.messages ?? EMPTY_MESSAGES);

export const useIsConversationLoading = () =>
  useConversationStore((s) => s.isLoading);

export const useIsStreaming = () => useConversationStore((s) => s.isStreaming);
export const useStreamingChatId = () =>
  useConversationStore((s) => s.streamingChatId);
export const getStreamingChatId = () =>
  useConversationStore.getState().streamingChatId;
export const useStreamingText = () =>
  useConversationStore((s) => s.streamingText);
export const useConversationError = () => useConversationStore((s) => s.error);
export const useConversationErrorChatId = () =>
  useConversationStore((s) => s.errorChatId);
export const useConversationActions = () =>
  useConversationStore((s) => s.actions);

export const useMessage = (id: string) =>
  useConversationStore((s) =>
    s.conversation?.messages.find((m) => m.id === id),
  );

export const useAttachment = (id: string) =>
  useConversationStore((s) => {
    const list = s.conversation?.messages;
    if (!list) return undefined;
    for (const m of list) {
      if (m.role !== "user") continue;
      const found = m.attachments.find((a) => a.id === id);
      if (found) return found;
    }
    return undefined;
  });

export function useActiveConversation() {
  const activeChatId = useActiveChatId();
  const conversation = useConversationStore((s) => s.conversation);
  return activeChatId === null ? null : conversation;
}

export function useContextUsed() {
  const activeChatId = useActiveChatId();
  const contextUsed = useConversationStore((s) => s.conversation?.contextUsed);
  return activeChatId === null ? undefined : contextUsed;
}
