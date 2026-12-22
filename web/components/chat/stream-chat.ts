import { api } from "@/lib/api-client";
import type { ChatCommand, Conversation } from "@/types/chat";
import type { useAssignmentsActions } from "@/zustand/stores/assignments-store";
import type { useConversationActions } from "@/zustand/stores/conversation-store";
import type { useThreadsActions } from "@/zustand/stores/threads-store";
import type { useUserActions } from "@/zustand/stores/user-store";

const ERROR_PREFIX = "__STUDYBOT_ERROR__:";

type StreamReplyParams = {
  chatId: string;
  text: string;
  modelId: string;
  modelCost: number;
  skillId?: string | null;
  templateId?: string | null;
  command?: ChatCommand | null;
  fileIds?: string[];
  webSearch?: boolean;
  regenerate?: boolean;
  conversationActions: ReturnType<typeof useConversationActions>;
  threadsActions?: ReturnType<typeof useThreadsActions>;
  userActions?: ReturnType<typeof useUserActions>;
  assignmentsActions?: ReturnType<typeof useAssignmentsActions>;
};

// Runs outside component lifecycle so navigating from /chat to /chat/[id] never aborts the stream
export async function streamChatReply(params: StreamReplyParams) {
  const {
    chatId,
    text,
    modelId,
    modelCost,
    skillId = null,
    templateId = null,
    command = null,
    fileIds = [],
    webSearch = false,
    regenerate = false,
    conversationActions,
    threadsActions,
    userActions,
    assignmentsActions,
  } = params;

  try {
    const res = await fetch(`/api/chats/${encodeURIComponent(chatId)}/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        modelId,
        skillId,
        templateId,
        command,
        fileIds,
        webSearch,
        regenerate,
      }),
    });

    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      let code: string | undefined;
      try {
        const body = (await res.json()) as {
          error?: { code?: string; message?: string };
        };
        if (body.error?.message) message = body.error.message;
        code = body.error?.code;
      } catch {
        // Non-JSON error body
      }
      if (
        typeof window !== "undefined" &&
        (res.status === 401 ||
          code === "UNAUTHORIZED" ||
          code === "REAUTH_REQUIRED")
      ) {
        const next = encodeURIComponent(window.location.pathname);
        window.location.assign(
          new URL(
            `/sign-in?expired=1&next=${next}`,
            window.location.origin,
          ).toString(),
        );
        return;
      }
      throw new Error(message);
    }

    if (!res.body) {
      throw new Error("Response stream was unavailable. Please try again.");
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let streamed = "";
    let prefixBuffer = "";
    let decided = false;
    let isErrorStream = false;

    const processChunk = (chunk: string) => {
      if (!chunk) return;
      streamed += chunk;
      if (decided) {
        if (!isErrorStream) {
          conversationActions.streamChunkAppended(chunk);
        }
        return;
      }

      prefixBuffer += chunk;
      if (prefixBuffer.startsWith(ERROR_PREFIX)) {
        decided = true;
        isErrorStream = true;
        return;
      }
      if (
        prefixBuffer.length >= ERROR_PREFIX.length ||
        !ERROR_PREFIX.startsWith(prefixBuffer)
      ) {
        decided = true;
        isErrorStream = false;
        conversationActions.streamChunkAppended(prefixBuffer);
        prefixBuffer = "";
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      processChunk(decoder.decode(value, { stream: true }));
    }
    // Flush any remaining multi-byte UTF-8 sequence
    processChunk(decoder.decode());

    if (!decided && prefixBuffer) {
      if (prefixBuffer.startsWith(ERROR_PREFIX)) {
        isErrorStream = true;
      } else {
        conversationActions.streamChunkAppended(prefixBuffer);
      }
    }

    if (isErrorStream || streamed.startsWith(ERROR_PREFIX)) {
      const message =
        streamed.slice(ERROR_PREFIX.length).trim() ||
        "Failed to get a response. Please try again.";
      conversationActions.streamFailed(message, chatId);
      return;
    }

    if (streamed.trim().length === 0) {
      conversationActions.streamFailed(
        "The model returned an empty response. Please try again.",
        chatId,
      );
      return;
    }

    if (userActions && modelCost > 0) {
      userActions.creditsSpent(modelCost);
    }

    const { data } = await api.get<{ conversation: Conversation }>(
      `/chats/${encodeURIComponent(chatId)}`,
    );
    conversationActions.streamCompleted(data.conversation);
    // A written assignment also belongs in the library
    const last = data.conversation.messages.at(-1);
    if (last?.role === "assistant" && last.assignment) {
      assignmentsActions?.assignmentAdded(last.assignment);
    }
    threadsActions?.threadUpdated({
      id: data.conversation.id,
      title: data.conversation.title,
      course: data.conversation.course,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Failed to get a response. Please try again.";
    conversationActions.streamFailed(msg, chatId);
  }
}
