import type {
  AiScanOutput,
  DocBlock,
  ParagraphScanResult,
  SentenceScore,
} from "@/types/assignment";

// Sentence score bands (0-100) shared by the totals, the paragraph list and highlights
export const AI_SENTENCE_MIN = 70;
export const MIXED_SENTENCE_MIN = 35;

const SCANNABLE_TYPES = new Set([
  "paragraph",
  "heading",
  "title",
  "bullet",
  "numbered",
]);

export function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// Mixed text counts half, so a mostly "mixed" document isn't called human
export function verdictLabel(aiPct: number, mixedPct: number) {
  const weighted = aiPct + mixedPct / 2;
  if (weighted < 25) return "Likely human";
  if (weighted < 60) return "Mixed signals";
  return "Likely AI";
}

// Blocks that hold prose, in document order
export function scannableBlocks(blocks: DocBlock[]): DocBlock[] {
  return blocks.filter(
    (b) => SCANNABLE_TYPES.has(b.type) && b.text.trim().length > 0,
  );
}

export function scanText(blocks: DocBlock[]): string {
  return scannableBlocks(blocks)
    .map((b) => b.text.trim())
    .join("\n\n");
}

// Paragraph ids the editor and humanizer use: "p-N" counts every paragraph, empty ones too
export function paragraphIds(blocks: DocBlock[]): Map<DocBlock, string> {
  const ids = new Map<DocBlock, string>();
  let index = 0;
  for (const block of blocks) {
    if (block.type !== "paragraph") continue;
    ids.set(block, block.id.startsWith("p-") ? block.id : `p-${index}`);
    index += 1;
  }
  return ids;
}

function band(score: number): "ai" | "mixed" | "human" {
  if (score >= AI_SENTENCE_MIN) return "ai";
  if (score >= MIXED_SENTENCE_MIN) return "mixed";
  return "human";
}

// Per-paragraph scores from sentence scores, keyed by the editor's "p-N" ids.
// Also used when a saved scan is reloaded, so the list never drifts from the editor.
export function buildParagraphResults(
  blocks: DocBlock[],
  sentences: SentenceScore[],
): ParagraphScanResult[] {
  const ids = paragraphIds(blocks);
  // A detector "sentence" can span lines (heading + paragraph); match each line on its own
  const lines = sentences.flatMap((s) =>
    s.sentence
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ sentence: line, score: s.score })),
  );
  const paragraphs: ParagraphScanResult[] = [];
  let index = 0;
  for (const block of blocks) {
    if (block.type !== "paragraph" || !block.text.trim()) continue;
    // Numbered as the reader sees them, so empty paragraphs are skipped
    index += 1;
    const matched = lines.filter((s) => block.text.includes(s.sentence));
    if (matched.length === 0) continue;
    const pct = Math.round(
      matched.reduce((sum, s) => sum + s.score, 0) / matched.length,
    );
    const worst = [...matched].sort((a, b) => b.score - a.score)[0];
    paragraphs.push({
      blockId: ids.get(block) ?? block.id,
      index,
      preview: worst?.sentence ?? block.text.slice(0, 140),
      aiPct: pct,
      level: band(pct),
    });
  }
  return paragraphs;
}

// Label for the detector that produced a scan
export function detectorLabel(provider: string): string {
  return provider === "sapling" ? "Sapling AI Detector" : "Mock AI detector";
}

// Turns per-sentence scores (0-100) into the totals and paragraph list the scan panel shows.
// The AI / mixed / human split is weighted by words, so the three always add up to 100.
export function buildScanOutput(params: {
  provider: string;
  blocks: DocBlock[];
  sentences: SentenceScore[];
  charactersUsed: number;
}): AiScanOutput {
  const fullText = scanText(params.blocks);
  const textWords = countWords(fullText);

  let aiWords = 0;
  let mixedWords = 0;
  let humanWords = 0;
  for (const s of params.sentences) {
    const w = Math.max(1, countWords(s.sentence));
    const level = band(s.score);
    if (level === "ai") aiWords += w;
    else if (level === "mixed") mixedWords += w;
    else humanWords += w;
  }
  const total = aiWords + mixedWords + humanWords;
  const aiPct = total > 0 ? Math.round((aiWords / total) * 100) : 0;
  const mixedPct =
    total > 0
      ? Math.min(100 - aiPct, Math.round((mixedWords / total) * 100))
      : 0;
  // No scored sentences means no result, not "100% human"
  const humanPct = total > 0 ? 100 - aiPct - mixedPct : 0;

  const paragraphs = buildParagraphResults(params.blocks, params.sentences);

  const verdict = verdictLabel(aiPct, mixedPct);
  return {
    provider: params.provider,
    aiPct,
    mixedPct,
    humanPct,
    verdict,
    feedback: `${verdict}: ${aiPct}% AI, ${mixedPct}% mixed, ${humanPct}% human`,
    textWords,
    aiWords,
    sentences: params.sentences,
    flaggedSentences: params.sentences.filter(
      (s) => s.score >= MIXED_SENTENCE_MIN,
    ),
    paragraphs,
    charactersUsed: params.charactersUsed,
  };
}
