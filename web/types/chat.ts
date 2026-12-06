export type Thread = {
  id: string;
  title: string;
};

export type ThreadGroup = {
  label: string;
  threads: Thread[];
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
  meta: string;
};

export type Message =
  | { id: string; role: "user"; text: string; attachments: Attachment[] }
  | { id: string; role: "assistant"; meta?: string };

export type Conversation = {
  course: string;
  // Percent of context window used
  contextUsed: number;
  messages: Message[];
};
