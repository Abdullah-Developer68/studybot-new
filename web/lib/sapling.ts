import "server-only";
import {
  DEFAULT_FREE_MODEL_ID,
  generateTextWithFallback,
} from "@/lib/openrouter";
import type {
  DocBlock,
  ParagraphScanResult,
  SentenceScore,
} from "@/types/assignment";

const SAPLING_BASE = "https://api.sapling.ai/api/v1";

function getSaplingPrivateKey() {
  const key = process.env.SAPLING_API_KEY;
  if (!key) {
    throw new Error("SAPLING_API_KEY is not configured");
  }
  return key;
}

type SaplingDetectResponse = {
  score: number;
  ai_fraction?: number;
  verdict?: string;
  sentence_scores?: Array<{ sentence: string; score: number }>;
  usage?: { characters?: number };
};

export type SaplingScanOutput = {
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

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

function verdictLabel(aiPct: number, rawVerdict?: string) {
  if (rawVerdict === "human" || aiPct < 25) return "Likely human";
  if (rawVerdict === "mixed" || aiPct < 60) return "Mixed signals";
  return "Likely AI";
}

// Calls Sapling AI Detector REST API and computes paragraph-level breakdown
export async function detectAiWithSapling(
  blocks: DocBlock[],
): Promise<SaplingScanOutput> {
  const textBlocks = blocks.filter(
    (b) =>
      (b.type === "paragraph" ||
        b.type === "heading" ||
        b.type === "title" ||
        b.type === "bullet" ||
        b.type === "numbered") &&
      b.text.trim().length > 0,
  );
  const fullText = textBlocks.map((b) => b.text.trim()).join("\n\n");
  const textWords = countWords(fullText);

  if (textWords < 5) {
    return {
      provider: "sapling",
      aiPct: 0,
      mixedPct: 0,
      humanPct: 100,
      verdict: "Likely human",
      feedback:
        "Add more text (at least a few sentences) for an accurate scan.",
      textWords,
      aiWords: 0,
      sentences: [],
      flaggedSentences: [],
      paragraphs: [],
      charactersUsed: 0,
    };
  }

  const key = getSaplingPrivateKey();
  const res = await fetch(`${SAPLING_BASE}/aidetect`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      key,
      text: fullText,
      sent_scores: true,
      return_usage: true,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Sapling AI detector error (${res.status}): ${errText.slice(0, 200)}`,
    );
  }

  const data = (await res.json()) as SaplingDetectResponse;
  const rawSentences = Array.isArray(data.sentence_scores)
    ? data.sentence_scores
    : [];

  const sentences: SentenceScore[] = rawSentences.map((s) => ({
    sentence: s.sentence,
    score: Math.round(Math.max(0, Math.min(1, s.score)) * 100),
  }));

  const flaggedSentences = sentences.filter((s) => s.score >= 35);

  // Compute AI / Mixed / Human share from sentence scores weighted by word count
  let aiWordCount = 0;
  let mixedWordCount = 0;
  let humanWordCount = 0;

  if (sentences.length > 0) {
    for (const s of sentences) {
      const w = Math.max(1, countWords(s.sentence));
      if (s.score >= 70) aiWordCount += w;
      else if (s.score >= 35) mixedWordCount += w;
      else humanWordCount += w;
    }
  } else {
    const overall = Math.round(Math.max(0, Math.min(1, data.score ?? 0)) * 100);
    aiWordCount = Math.round((textWords * overall) / 100);
    humanWordCount = Math.max(0, textWords - aiWordCount);
  }

  const totalScoredWords = Math.max(
    1,
    aiWordCount + mixedWordCount + humanWordCount,
  );
  const aiPct = Math.round((aiWordCount / totalScoredWords) * 100);
  const mixedPct = Math.round((mixedWordCount / totalScoredWords) * 100);
  const humanPct = Math.max(0, 100 - aiPct - mixedPct);

  // Map scored sentences back onto editable paragraph blocks
  const paragraphBlocks = textBlocks.filter((b) => b.type === "paragraph");
  const paragraphs: ParagraphScanResult[] = paragraphBlocks.map(
    (block, idx) => {
      const matched = sentences.filter((s) =>
        block.text.includes(s.sentence.trim()),
      );
      let pct = 0;
      if (matched.length > 0) {
        const sum = matched.reduce((acc, s) => acc + s.score, 0);
        pct = Math.round(sum / matched.length);
      } else {
        pct = Math.round(Math.max(0, Math.min(1, data.score ?? 0)) * 100);
      }
      const level: "ai" | "mixed" | "human" =
        pct >= 65 ? "ai" : pct >= 35 ? "mixed" : "human";
      const worstSentence =
        matched.sort((a, b) => b.score - a.score)[0]?.sentence ??
        block.text.slice(0, 140);
      return {
        blockId: block.id.startsWith("p-") ? block.id : `p-${idx}`,
        index: idx + 1,
        preview: worstSentence,
        aiPct: pct,
        level,
      };
    },
  );

  const overallScorePct = Math.round(
    Math.max(0, Math.min(1, data.score ?? aiPct / 100)) * 100,
  );
  // Use sentence-weighted AI % when available so the ring matches paragraph highlights
  const finalAiPct = sentences.length > 0 ? aiPct : overallScorePct;
  const verdict = verdictLabel(finalAiPct, data.verdict);

  return {
    provider: "sapling",
    aiPct: finalAiPct,
    mixedPct,
    humanPct,
    verdict,
    feedback: `${verdict} (${finalAiPct}% AI, ${mixedPct}% mixed, ${humanPct}% human via Sapling)`,
    textWords,
    aiWords: aiWordCount,
    sentences,
    flaggedSentences,
    paragraphs,
    charactersUsed: data.usage?.characters ?? fullText.length,
  };
}

// Extracts inline citations and double-quoted text so they survive rewriting untouched
function protectCitationsAndQuotes(text: string) {
  const tokens: string[] = [];
  const masked = text.replace(
    /(\([^()]{2,80}\d{4}[^()]*\)|\[[0-9,\s–-]+\]|"[^"\n]{4,220}")/g,
    (match) => {
      const idx = tokens.length;
      tokens.push(match);
      return `[[KEEP_${idx}]]`;
    },
  );
  return {
    masked,
    restore: (rewritten: string) =>
      rewritten.replace(/\[\[KEEP_(\d+)\]\]/g, (_, idx) => {
        const i = Number(idx);
        return tokens[i] ?? "";
      }),
  };
}

export type HumanizeOptions = {
  tone: string;
  strength: "quality" | "balanced" | "more_human";
  keepCitations: boolean;
};

export type HumanizeResult = {
  rewritten: string;
  engine: "sapling-humanize" | "sapling-rephrase" | "openrouter-fallback";
};

// Calls Sapling Humanizer REST API with graceful fallback to verified free OpenRouter models
export async function humanizeWithSapling(
  text: string,
  options: HumanizeOptions,
): Promise<HumanizeResult> {
  const key = process.env.SAPLING_API_KEY;
  const guard = options.keepCitations
    ? protectCitationsAndQuotes(text)
    : { masked: text, restore: (s: string) => s };

  if (key) {
    // 1. Try Sapling's dedicated /api/v1/humanize endpoint first
    try {
      const res = await fetch(`${SAPLING_BASE}/humanize`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          key,
          text: guard.masked,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          result?: string;
          text?: string;
          output?: string;
        };
        const out = data.result ?? data.text ?? data.output;
        if (typeof out === "string" && out.trim().length > 0) {
          return {
            rewritten: guard.restore(out.trim()),
            engine: "sapling-humanize",
          };
        }
      }
    } catch {
      // Fall through to Sapling rephrase
    }

    // 2. Try Sapling's /api/v1/rephrase endpoint (available on all standard API keys)
    try {
      const mapping =
        options.tone === "academic" ||
        options.tone === "university" ||
        options.tone === "doctorate"
          ? "informal_to_formal"
          : options.strength === "more_human"
            ? "passive_to_active"
            : undefined;

      const payload: Record<string, string> = {
        key,
        text: guard.masked,
      };
      if (mapping) payload.mapping = mapping;

      const res = await fetch(`${SAPLING_BASE}/rephrase`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          results?: Array<{ replacement?: string }>;
          candidates?: Array<{ text?: string }>;
        };
        const candidate =
          data.results?.[0]?.replacement ?? data.candidates?.[0]?.text;
        if (
          typeof candidate === "string" &&
          candidate.trim().length > 0 &&
          candidate.trim() !== guard.masked.trim()
        ) {
          return {
            rewritten: guard.restore(candidate.trim()),
            engine: "sapling-rephrase",
          };
        }
      }
    } catch {
      // Fall through to OpenRouter rewrite
    }
  }

  // 3. Fallback to OpenRouter free-tier rewrite so the feature always succeeds
  const strengthPrompt =
    options.strength === "more_human"
      ? "Substantially vary sentence length and structure while sounding like a natural university student."
      : options.strength === "quality"
        ? "Make light, natural edits to remove stiff robotic phrasing while keeping precision."
        : "Rewrite smoothly for natural human flow and varied rhythm without losing meaning.";

  const rewritten = await generateTextWithFallback({
    modelId: DEFAULT_FREE_MODEL_ID,
    system: `You are an academic editor rewriting passages to sound naturally written by a human student.
Tone: ${options.tone}.
Style rule: ${strengthPrompt}
Preserve every factual claim and keep any [[KEEP_N]] placeholder tokens verbatim in their logical place.
Return ONLY the rewritten passage with no preamble or quotes.`,
    prompt: guard.masked,
    maxOutputTokens: 1200,
  });

  return {
    rewritten: guard.restore(rewritten.trim()),
    engine: "openrouter-fallback",
  };
}
