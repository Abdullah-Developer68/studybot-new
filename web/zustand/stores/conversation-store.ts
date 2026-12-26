import { Chat, useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { create } from "zustand";
import { useActiveChatId } from "@/hooks/use-active-chat-id";
import { api, goToSignIn } from "@/lib/api-client";
import { readChatError } from "@/lib/chat-error";
import type {
  Attachment,
  AttachmentKind,
  ChatMessage,
  ChatResponse,
} from "@/types/chat";
import { getSelectedModel } from "./models-store";
import { refreshThreads } from "./threads-store";

type ConversationStore = {
  // One AI SDK Chat per opened chat. Each keeps streaming if the user leaves it.
  chats: Partial<Record<string, Chat<ChatMessage>>>;
  failedChatIds: string[];
  // New chat that has a message but no page yet
  draftChatId: string | null;
  actions: {
    // Loads a saved chat the first time its page opens
    conversationOpened: (chatId: string) => Promise<void>;
    newChatStarted: () => void;
    // chatId is null on the new-chat screen
    messageSent: (chatId: string | null, text: string) => void;
    replyRetried: (chatId: string) => Promise<void>;
  };
};

// Stands in while there is no chat yet, so the hooks always have one to read
const EMPTY_CHAT = new Chat<ChatMessage>({ id: "empty" });

const transport = new DefaultChatTransport<ChatMessage>({
  api: "/api/chat",
  // The server loads the history itself, so only the last message is sent
  prepareSendMessagesRequest: ({ id, messages }) => {
    const message = messages.findLast((m) => m.role === "user");
    const { modelId, reasoningEffort } = getSelectedModel();
    return {
      body: {
        chatId: id,
        message: { id: message?.id, parts: message?.parts },
        modelId,
        reasoningEffort,
      },
    };
  },
});

function createChat(id: string, messages: ChatMessage[] = []) {
  return new Chat<ChatMessage>({
    id,
    messages,
    transport,
    // The database stores message ids as UUIDs
    generateId: () => crypto.randomUUID(),
    onFinish: ({ message }) => {
      void refreshThreads();
      const { requestedEffort, usedEffort } = message.metadata ?? {};
      // The model lost a reasoning level, so load its new list
      if (requestedEffort !== usedEffort) {
        void getSelectedModel().modelsRequested();
      }
    },
    onError: (error) => {
      const { code } = readChatError(error);
      if (code === "UNAUTHORIZED") goToSignIn();
      // The plan or the model changed since the picker was loaded
      if (
        code === "MODEL_LOCKED" ||
        code === "MODEL_NOT_FOUND" ||
        code === "REASONING_LOCKED"
      ) {
        void getSelectedModel().modelsRequested();
      }
    },
  });
}

const loadChat = async (chatId: string) =>
  (await api.get<ChatResponse>(`/chats/${chatId}`)).data.messages;

// Store
const useConversationStore = create<ConversationStore>()((set, get) => ({
  chats: {},
  failedChatIds: [],
  draftChatId: null,
  actions: {
    conversationOpened: async (chatId) => {
      if (get().draftChatId === chatId) {
        // A new chat just got its page, so list it in the sidebar
        set({ draftChatId: null });
        void refreshThreads();
      }
      if (get().chats[chatId]) return;
      set((s) => ({
        failedChatIds: s.failedChatIds.filter((id) => id !== chatId),
      }));
      try {
        const messages = await loadChat(chatId);
        set((s) => ({
          chats: {
            ...s.chats,
            [chatId]: s.chats[chatId] ?? createChat(chatId, messages),
          },
        }));
      } catch {
        set((s) => ({ failedChatIds: [...s.failedChatIds, chatId] }));
      }
    },
    newChatStarted: () => set({ draftChatId: null }),
    messageSent: (chatId, text) => {
      const id = chatId ?? get().draftChatId ?? crypto.randomUUID();
      const chat = get().chats[id] ?? createChat(id);
      set((s) => ({
        chats: { ...s.chats, [id]: chat },
        draftChatId: chatId ? s.draftChatId : id,
      }));
      void chat.sendMessage({ text });
    },
    replyRetried: async (chatId) => {
      const chat = get().chats[chatId];
      if (!chat) return;
      // The reply may have been saved even though the connection dropped
      const saved = await loadChat(chatId).catch(() => []);
      if (saved.at(-1)?.role === "assistant") {
        chat.messages = saved;
        chat.clearError();
        return;
      }
      await chat.regenerate();
    },
  },
}));

// Actions
export const useConversationActions = () =>
  useConversationStore((s) => s.actions);

// The chat on screen: the one in the URL, or a new chat that was just started
export function useOpenChatId() {
  const activeChatId = useActiveChatId();
  const draftChatId = useConversationStore((s) => s.draftChatId);
  return activeChatId ?? draftChatId;
}

function useOpenChat() {
  const id = useOpenChatId();
  const chat = useConversationStore((s) => (id ? s.chats[id] : undefined));
  return useChat({ chat: chat ?? EMPTY_CHAT, throttle: 50 });
}

// Computed selectors
export const useMessages = () => useOpenChat().messages;
export const useMessage = (id: string) =>
  useOpenChat().messages.find((m) => m.id === id);

export function useConversationStatus() {
  const id = useOpenChatId();
  return useConversationStore((s) => {
    if (!id || s.chats[id]) return "ready";
    return s.failedChatIds.includes(id) ? "failed" : "loading";
  });
}

export function useIsReplying() {
  const { status } = useOpenChat();
  return status === "submitted" || status === "streaming";
}

// True until the first words of the reply arrive
export function useIsThinking() {
  const { status, messages } = useOpenChat();
  if (status === "submitted") return true;
  if (status !== "streaming") return false;
  const last = messages.at(-1);
  return !last?.parts.some((part) => part.type === "text" && part.text);
}

export const useHasReplyStarted = () => useOpenChat().status === "streaming";

export function useReplyError() {
  const { error } = useOpenChat();
  return error ? readChatError(error).message : null;
}

// Files sent with a message. Uploads are not built yet, so this is empty for now.
export function useAttachments(messageId: string): Attachment[] {
  const parts = useMessage(messageId)?.parts ?? [];
  return parts.flatMap((part, index) => {
    if (part.type !== "file") return [];
    const name = part.filename ?? "File";
    const kind = name.split(".").at(-1)?.toLowerCase() as AttachmentKind;
    return [{ id: `${messageId}-${index}`, name, kind }];
  });
}

// Share of the context window used by the open chat, or undefined before a reply
export const useContextUsed = () =>
  useOpenChat().messages.findLast((m) => m.metadata?.contextUsed !== undefined)
    ?.metadata?.contextUsed;
