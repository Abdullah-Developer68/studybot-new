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
  extractedText?: string;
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

export type Message =
  | {
      id: string;
      role: "user";
      text: string;
      attachments: Attachment[];
      skill?: MessageSkillBadge | null;
      templateName?: string | null;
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
    };

export type Conversation = {
  id: string;
  title: string;
  course: string | null;
  // Percent of context window used
  contextUsed: number;
  messages: Message[];
};
