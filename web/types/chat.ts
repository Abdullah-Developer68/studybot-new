import type { AssignmentSummary } from "./assignment";

export type Thread = {
  id: string;
  title: string;
  course?: string | null;
  pinnedAt?: string | null;
  updatedAt?: string;
};

export type ThreadGroup = {
  label: string;
  threads: Thread[];
};

// Parsed to Markdown with officeparser before reaching the model
type DocumentExtension =
  | "docx"
  | "xlsx"
  | "pptx"
  | "odt"
  | "ods"
  | "odp"
  | "rtf"
  | "csv"
  | "md"
  | "txt"
  | "html"
  | "epub"
  | "tex";

// Sent to OpenRouter as raw files
type ImageExtension =
  "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" | "heic";

type AudioExtension = "mp3" | "wav" | "m4a" | "aac" | "ogg" | "flac" | "aiff";

type VideoExtension = "mp4" | "webm" | "mov" | "mpeg";

// Allowed file extensions for chat attachments
export type AttachmentKind =
  "pdf" | DocumentExtension | ImageExtension | AudioExtension | VideoExtension;

// How an attachment reaches the model: parsed text or the raw file
export type AttachmentCategory =
  "document" | "pdf" | "image" | "audio" | "video";

export type Attachment = {
  id: string;
  name: string;
  kind: AttachmentKind;
  meta: string;
};

export type QuizQuestionItem = {
  id: string;
  position: number;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
};

export type QuizData = {
  id: string;
  title: string;
  course?: string | null;
  questionCount: number;
  questions: QuizQuestionItem[];
  // Map of questionId -> selected option index or -1 if revealed
  answers: Record<string, { selectedIndex?: number; revealed?: boolean }>;
  correctCount: number;
};

export type MessageSkillBadge = {
  id: string;
  name: string;
  command: string;
};

// Commands picked with "@" in the composer
export type ChatCommand = "assignment";

export type Message =
  | {
      id: string;
      role: "user";
      text: string;
      attachments: Attachment[];
      skill?: MessageSkillBadge | null;
      templateName?: string | null;
      command?: ChatCommand | null;
    }
  | {
      id: string;
      role: "assistant";
      text: string;
      meta?: string;
      modelId?: string | null;
      feedback?: number | null;
      humanized?: boolean;
      quiz?: QuizData | null;
      sources?: { title: string; url: string }[];
      // Written with the Assignment command and saved in Write
      assignment?: AssignmentSummary | null;
      // The model stopped before the assignment was finished
      isCutOff?: boolean;
      // Template referenced in the question, used first when this is exported
      templateId?: string | null;
    };

export type Conversation = {
  id: string;
  title: string;
  course: string | null;
  // Percent of context window used
  contextUsed: number;
  messages: Message[];
};
