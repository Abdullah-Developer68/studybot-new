import type { DocumentLayout, PageStyle } from "./layout";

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
  // The document itself, as Markdown. Blocks are derived from it.
  markdown?: string;
  // Editor JSON of documents saved before Markdown became the stored format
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

// Scan output before it is saved (no id or date yet)
export type AiScanOutput = {
  provider: string;
  aiPct: number;
  mixedPct: number;
  humanPct: number;
  verdict: string;
  feedback: string;
  textWords: number;
  aiWords: number;
  sentences: SentenceScore[];
  flaggedSentences: SentenceScore[];
  paragraphs: ParagraphScanResult[];
  charactersUsed: number;
};

export type HumanizeStrength = "quality" | "balanced" | "more_human";

export type HumanizeOptions = {
  tone: string;
  strength: HumanizeStrength;
  keepCitations: boolean;
};

export type HumanizeEngine =
  | "mock-humanize"
  | "sapling-humanize"
  | "sapling-rephrase"
  | "openrouter-fallback";

export type HumanizeResult = {
  rewritten: string;
  engine: HumanizeEngine;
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
  // Mixed % from the latest scan; null when never scanned
  mixedScore?: number | null;
  wordCount: number;
  wordTarget: number | null;
  updatedAt: string;
};

export type AssignmentDetail = AssignmentSummary & {
  chatId: string | null;
  doc: AssignmentDoc;
  // The template is an uploaded file, so its cover, header and footer come from that file
  templateHasFile: boolean;
  // How the page looks in the export; null when the document's own settings decide
  pageStyle: PageStyle | null;
  // Kind of file the assignment was imported from
  importedFrom: DocumentLayout["source"] | null;
  // That file's text and the look of each part of it, while no template replaces its layout
  fileLayout: Pick<DocumentLayout, "markdown" | "looks"> | null;
  fieldValues: Record<string, string>;
  latestScan: AiScanResult | null;
  previousScanAiPct: number | null;
};

// What a visitor of a share link gets
export type SharedAssignment = Pick<
  AssignmentDetail,
  "title" | "course" | "doc" | "aiScore" | "pageStyle" | "fileLayout"
> & { kind: "assignment" };
