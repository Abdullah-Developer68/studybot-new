import "server-only";
import { mockDetectSentences, mockHumanize } from "@/lib/mock-ai-text";
import { DEFAULT_MODEL_ID, generateTextWithFallback } from "@/lib/openrouter";
import {
  SaplingError,
  saplingDetectSentences,
  saplingHumanize,
  saplingRephrase,
} from "@/lib/sapling";
import { buildScanOutput, countWords, scanText } from "@/lib/scan-scoring";
import type {
  AiScanOutput,
  DocBlock,
  HumanizeOptions,
  HumanizeResult,
} from "@/types/assignment";

// "mock" (default) needs no paid key; "sapling" uses Sapling's detector, humanizer and
// paraphraser, falling back step by step when one isn't available on the key
function provider(): "mock" | "sapling" {
  return process.env.AI_TEXT_PROVIDER?.trim().toLowerCase() === "sapling"
    ? "sapling"
    : "mock";
}

// Scores the assignment's prose and builds the totals the scan panel shows
export async function scanBlocks(blocks: DocBlock[]): Promise<AiScanOutput> {
  const text = scanText(blocks);
  const which = provider();

  if (countWords(text) < 5) {
    return {
      ...buildScanOutput({
        provider: which,
        blocks,
        sentences: [],
        charactersUsed: 0,
      }),
      feedback: "Add a few more sentences for an accurate scan.",
    };
  }

  if (which === "sapling") {
    try {
      const { sentences, charactersUsed } = await saplingDetectSentences(text);
      return buildScanOutput({
        provider: "sapling",
        blocks,
        sentences,
        charactersUsed,
      });
    } catch (err) {
      // e.g. 402 payment_required: trial keys can't use the AI Detector
      console.error("[ai-text] Sapling detector failed, using mock:", err);
      const output = buildScanOutput({
        provider: "mock",
        blocks,
        sentences: mockDetectSentences(text),
        charactersUsed: text.length,
      });
      const reason =
        err instanceof SaplingError && err.status === 402
          ? "Sapling's AI Detector needs paid credits"
          : "Sapling's AI Detector is unavailable";
      return {
        ...output,
        feedback: `${reason}, so the built-in detector scored this.`,
      };
    }
  }

  return buildScanOutput({
    provider: "mock",
    blocks,
    sentences: mockDetectSentences(text),
    charactersUsed: text.length,
  });
}

const KEEP_TOKEN = /\[\[KEEP_\d+\]\]/g;

// True when the rewrite still has every placeholder the original had, once each
function keepsTokens(original: string, rewritten: string) {
  const want = (original.match(KEEP_TOKEN) ?? []).sort();
  const got = (rewritten.match(KEEP_TOKEN) ?? []).sort();
  return want.length === got.length && want.every((t, i) => t === got[i]);
}

// Average mock AI score, used to pick the most natural-sounding candidate
function mockScore(text: string) {
  const scores = mockDetectSentences(text).map((s) => s.score);
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
}

// Takes citations and quotes out before rewriting so they come back unchanged
function protectCitationsAndQuotes(text: string) {
  const tokens: string[] = [];
  const masked = text.replace(
    /(\([^()]{2,80}\d{4}[^()]*\)|\[[0-9,\s–-]+\]|"[^"\n]{4,220}")/g,
    (match) => {
      tokens.push(match);
      return `[[KEEP_${tokens.length - 1}]]`;
    },
  );
  return {
    masked,
    restore: (rewritten: string) =>
      rewritten.replace(
        /\[\[KEEP_(\d+)\]\]/g,
        (_, idx) => tokens[Number(idx)] ?? "",
      ),
  };
}

async function openRouterHumanize(
  masked: string,
  options: HumanizeOptions,
): Promise<string> {
  const style =
    options.strength === "more_human"
      ? "Substantially vary sentence length and structure while sounding like a natural university student."
      : options.strength === "quality"
        ? "Make light, natural edits to remove stiff robotic phrasing while keeping precision."
        : "Rewrite smoothly for natural human flow and varied rhythm without losing meaning.";
  return generateTextWithFallback({
    modelId: DEFAULT_MODEL_ID,
    system: `You are an academic editor rewriting passages to sound naturally written by a human student.
Tone: ${options.tone}.
Style rule: ${style}
Preserve every factual claim and keep any [[KEEP_N]] placeholder tokens verbatim in their logical place.
Return ONLY the rewritten passage with no preamble or quotes.`,
    prompt: masked,
    maxOutputTokens: 1200,
  });
}

// Shared by all passages in one request, so a service that failed for good
// (not enabled, no credits, rate limited) isn't called again for every paragraph
type HumanizeSession = {
  skipSaplingHumanize: boolean;
  skipSapling: boolean;
  skipOpenRouter: boolean;
};

export function createHumanizeSession(): HumanizeSession {
  return {
    skipSaplingHumanize: false,
    skipSapling: false,
    skipOpenRouter: false,
  };
}

// Errors that will repeat for the rest of the request
function saplingIsDown(err: unknown) {
  return err instanceof SaplingError && [401, 402, 429].includes(err.status);
}

export async function humanizePassage(
  text: string,
  options: HumanizeOptions,
  session: HumanizeSession = createHumanizeSession(),
): Promise<HumanizeResult> {
  const guard = options.keepCitations
    ? protectCitationsAndQuotes(text)
    : { masked: text, restore: (s: string) => s };

  if (provider() === "mock") {
    return {
      rewritten: guard.restore(mockHumanize(guard.masked, options.strength)),
      engine: "mock-humanize",
    };
  }

  // 1. Sapling Humanizer (only on accounts Sapling has enabled)
  if (!session.skipSapling && !session.skipSaplingHumanize) {
    try {
      const humanized = await saplingHumanize(guard.masked);
      if (humanized && keepsTokens(guard.masked, humanized)) {
        return {
          rewritten: guard.restore(humanized),
          engine: "sapling-humanize",
        };
      }
    } catch (err) {
      if (err instanceof SaplingError && err.status === 404) {
        session.skipSaplingHumanize = true;
      } else {
        if (saplingIsDown(err)) session.skipSapling = true;
        console.error("[ai-text] Sapling humanize failed:", err);
      }
    }
  }

  // 2. Sapling paraphraser, keeping only candidates that kept every citation
  if (!session.skipSapling) {
    try {
      const rephrased = await saplingRephrase(
        guard.masked,
        (chunk, candidates) => {
          const valid = candidates.filter((c) => keepsTokens(chunk, c));
          if (!valid.length) return null;
          if (options.strength === "quality") return valid[0];
          return valid.reduce((best, c) =>
            mockScore(c) < mockScore(best) ? c : best,
          );
        },
      );
      if (rephrased) {
        return {
          rewritten: guard.restore(rephrased),
          engine: "sapling-rephrase",
        };
      }
    } catch (err) {
      if (saplingIsDown(err)) session.skipSapling = true;
      console.error("[ai-text] Sapling rephrase failed:", err);
    }
  }

  // 3. Free OpenRouter models, then 4. the built-in rewriter so humanize never fails
  if (!session.skipOpenRouter) {
    try {
      const rewritten = (
        await openRouterHumanize(guard.masked, options)
      ).trim();
      if (rewritten && keepsTokens(guard.masked, rewritten)) {
        return {
          rewritten: guard.restore(rewritten),
          engine: "openrouter-fallback",
        };
      }
    } catch (err) {
      // One try already walks every free model, so don't repeat it per paragraph
      session.skipOpenRouter = true;
      console.error("[ai-text] OpenRouter humanize failed:", err);
    }
  }
  return {
    rewritten: guard.restore(mockHumanize(guard.masked, options.strength)),
    engine: "mock-humanize",
  };
}
