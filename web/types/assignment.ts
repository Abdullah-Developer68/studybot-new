export type AssignmentStatus = "draft" | "in_progress" | "submitted";

export type DocBlockType =
  | "title"
  | "heading"
  | "paragraph"
  | "bullet"
  | "numbered"
  | "table"
  | "image"
  | "page_break";

export type DocBlock = {
  id: string;
  type: DocBlockType;
  text: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  // Optional fields for image or table blocks
  imageUrl?: string;
  imageAlt?: string;
  rows?: string[][];
};

export type HeaderFooterConfig = {
  headerLeft: string;
  headerCenter: string;
  headerRight: string;
  footerLeft: string;
  footerCenter: string;
  footerRight: string;
  differentFirstPage: boolean;
  differentOddEven: boolean;
  showPageNumbers: boolean;
  startNumber: number;
};

export type AssignmentDoc = {
  font: string;
  fontSize: number;
  lineSpacing: "single" | "1.5" | "double";
  metaLine: string;
  blocks: DocBlock[];
  // Native Tiptap / ProseMirror JSON document for full inline rich-text formatting
  tiptapJson?: Record<string, unknown>;
  headerFooter?: HeaderFooterConfig;
};

export type SentenceScore = {
  sentence: string;
  score: number;
};

export type ParagraphScanResult = {
  blockId: string;
  index: number;
  preview: string;
  aiPct: number;
  level: "ai" | "mixed" | "human";
  ignored?: boolean;
};

export type AiScanResult = {
  id: string;
  provider: string;
  aiPct: number;
  mixedPct: number;
  humanPct: number;
  verdict: string;
  previousAiPct?: number | null;
  textWords: number;
  aiWords: number;
  feedback: string;
  flaggedSentences: SentenceScore[];
  sentences: SentenceScore[];
  paragraphs: ParagraphScanResult[];
  createdAt: string;
};

export type AssignmentSummary = {
  id: string;
  title: string;
  course: string | null;
  templateId: string | null;
  templateName: string | null;
  fileFormat: string;
  status: AssignmentStatus;
  aiScore: number | null;
  wordCount: number;
  wordTarget: number | null;
  updatedAt: string;
};

export type AssignmentDetail = AssignmentSummary & {
  chatId: string | null;
  doc: AssignmentDoc;
  fieldValues: Record<string, string>;
  latestScan: AiScanResult | null;
  previousScanAiPct: number | null;
};
