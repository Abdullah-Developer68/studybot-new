import type { UIMessage } from "ai";
import type { ReasoningEffort } from "./model";

// Chat as listed in the sidebar and sent by GET /api/chats
export type Thread = {
  id: string;
  title: string;
  updatedAt: string;
};

type DocumentExtension = "pdf" | "docx" | "xlsx" | "pptx";

type ImageExtension =
  "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" | "heic";

// Allowed file extensions for chat attachments
export type AttachmentKind = DocumentExtension | ImageExtension;

export type Attachment = {
  id: string;
  name: string;
  kind: AttachmentKind;
};

// Extra details the server sends with an assistant reply
export type ReplyMetadata = {
  modelName?: string;
  // These differ when the model no longer has the picked effort
  requestedEffort?: ReasoningEffort | null;
  usedEffort?: ReasoningEffort | null;
  creditsUsed?: number;
  // Percent of the context window used after this reply
  contextUsed?: number;
};

export type ChatMessage = UIMessage<ReplyMetadata>;

// Reply of GET /api/chats/[chatId]
export type ChatResponse = Thread & { messages: ChatMessage[] };
