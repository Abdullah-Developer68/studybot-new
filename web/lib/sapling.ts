import "server-only";
import { splitSentences } from "@/lib/mock-ai-text";
import type { SentenceScore } from "@/types/assignment";

// Sapling REST API. Docs: https://sapling.ai/docs/api/
// - /aidetect needs paid credits (trial keys get 402 payment_required)
// - /rephrase works on trial keys, 4,000 characters per call
// - /humanize returns 404 until Sapling enables it for the account
const SAPLING_BASE = "https://api.sapling.ai/api/v1";
const DETECT_MAX_CHARS = 200_000;
const REPHRASE_MAX_CHARS = 4_000;
const HUMANIZE_MAX_CHARS = 20_000;
const TIMEOUT_MS = 30_000;

export class SaplingError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "SaplingError";
  }
}

async function saplingPost<T>(path: string, body: object): Promise<T> {
  const key = process.env.SAPLING_API_KEY;
  if (!key) {
    throw new SaplingError(
      401,
      "missing_api_key",
      "SAPLING_API_KEY is not set",
    );
  }
  let res: Response;
  try {
    res = await fetch(`${SAPLING_BASE}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      // zero_retention: Sapling doesn't store the student's text
      body: JSON.stringify({ ...body, zero_retention: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new SaplingError(
      504,
      "timeout",
      `Sapling ${path} request failed: ${String(err)}`,
    );
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => "");
    let code = "error";
    let msg = raw.slice(0, 200);
    try {
      const parsed = JSON.parse(raw) as { code?: string; msg?: string };
      code = parsed.code ?? code;
      msg = parsed.msg ?? msg;
    } catch {
      // Not JSON; keep the raw text
    }
    throw new SaplingError(
      res.status,
      code,
      `Sapling ${path} ${res.status}: ${msg}`,
    );
  }
  try {
    return (await res.json()) as T;
  } catch (err) {
    throw new SaplingError(
      502,
      "bad_response",
      `Sapling ${path}: ${String(err)}`,
    );
  }
}

type SaplingDetectResponse = {
  score: number;
  sentence_scores?: Array<{ sentence: string; score: number }>;
};

const toPct = (v: number) =>
  Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100);

// Sapling AI Detector: per-sentence scores (0-100). Needs paid credits.
export async function saplingDetectSentences(
  text: string,
): Promise<{ sentences: SentenceScore[]; charactersUsed: number }> {
  const input = text.slice(0, DETECT_MAX_CHARS);
  const data = await saplingPost<SaplingDetectResponse>("/aidetect", {
    text: input,
    sent_scores: true,
  });
  // Sapling may return one "sentence" that spans a heading and the next paragraph
  // ("Intro\n\nText."), so each line becomes its own sentence with the same score
  const scored = (data.sentence_scores ?? []).flatMap((s) =>
    String(s.sentence ?? "")
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({ sentence: line, score: toPct(s.score) })),
  );
  const sentences: SentenceScore[] = scored.length
    ? scored
    : // Without sentence scores, give every sentence the overall score
      splitSentences(input).map((sentence) => ({
        sentence,
        score: toPct(data.score),
      }));
  return { sentences, charactersUsed: input.length };
}

export type TextChunk = { text: string; sep: string };

// Cuts a word longer than the limit into slices, never inside a [[KEEP_N]] token
function sliceLongWord(word: string, maxChars: number): string[] {
  const parts: string[] = [];
  let rest = word;
  while (rest.length > maxChars) {
    let cut = maxChars;
    const open = rest.lastIndexOf("[[", cut);
    const close = rest.indexOf("]]", open);
    if (open > 0 && open < cut && close + 2 > cut) cut = open;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  parts.push(rest);
  return parts;
}

// Splits text into chunks under the limit, preferring sentence ends, then spaces.
// `sep` is what goes back after each chunk, so joining restores the text exactly.
export function chunkBySentence(text: string, maxChars: number): TextChunk[] {
  // Pieces with the separator that followed them in the original
  const pieces: TextChunk[] = [];
  const trimmed = text.trim();
  const re = /(?<=[.!?]["')\]]*)\s+/g;
  let last = 0;
  const sentences: TextChunk[] = [];
  for (const m of trimmed.matchAll(re)) {
    sentences.push({ text: trimmed.slice(last, m.index), sep: m[0] });
    last = m.index! + m[0].length;
  }
  sentences.push({ text: trimmed.slice(last), sep: "" });

  for (const sentence of sentences) {
    if (sentence.text.length <= maxChars) {
      pieces.push(sentence);
      continue;
    }
    // Too long: break between words, and slice any single word that is still too long
    const words = sentence.text.split(/(\s+)/);
    for (let i = 0; i < words.length; i += 2) {
      const sep = i + 1 < words.length ? words[i + 1] : sentence.sep;
      const slices = sliceLongWord(words[i], maxChars);
      slices.forEach((slice, j) =>
        pieces.push({ text: slice, sep: j < slices.length - 1 ? "" : sep }),
      );
    }
  }

  const chunks: TextChunk[] = [];
  let current: TextChunk | null = null;
  for (const piece of pieces) {
    if (!piece.text) {
      if (current) current.sep += piece.sep;
      continue;
    }
    if (
      current &&
      current.text.length + current.sep.length + piece.text.length <= maxChars
    ) {
      current = {
        text: current.text + current.sep + piece.text,
        sep: piece.sep,
      };
    } else {
      if (current) chunks.push(current);
      current = { ...piece };
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function joinChunks(chunks: TextChunk[], texts: string[]): string {
  return texts
    .map((t, i) => t + (i < texts.length - 1 ? chunks[i].sep || " " : ""))
    .join("");
}

async function rephraseChunk(text: string): Promise<string[]> {
  const data = await saplingPost<{
    results?: Array<{ replacement?: string }>;
  }>("/rephrase", { text, mapping: "paraphrase", num_results: 3 });
  return (data.results ?? [])
    .map((r) => r.replacement?.trim() ?? "")
    .filter(Boolean);
}

// Sapling paraphraser (works on trial keys), for text of any length.
// `pick` chooses among the candidates for each chunk, or returns null to keep the chunk as is.
// Returns null when nothing changed.
export async function saplingRephrase(
  text: string,
  pick: (original: string, candidates: string[]) => string | null,
): Promise<string | null> {
  const chunks = chunkBySentence(text, REPHRASE_MAX_CHARS);
  const out: string[] = [];
  let changed = false;
  for (const chunk of chunks) {
    const choice = pick(chunk.text, await rephraseChunk(chunk.text));
    if (choice && choice !== chunk.text) changed = true;
    out.push(choice ?? chunk.text);
  }
  return changed ? joinChunks(chunks, out) : null;
}

// Sapling Humanizer. Works only once Sapling enables it for the account (404 before that).
export async function saplingHumanize(text: string): Promise<string | null> {
  const chunks = chunkBySentence(text, HUMANIZE_MAX_CHARS);
  const out: string[] = [];
  let changed = false;
  for (const chunk of chunks) {
    // Sapling needs at least 20 words; shorter chunks stay as written
    if (countWords(chunk.text) < 20) {
      out.push(chunk.text);
      continue;
    }
    const data = await saplingPost<{ text?: string }>("/humanize", {
      text: chunk.text,
      genre: "student_essay",
    });
    const rewritten = data.text?.trim() || chunk.text;
    if (rewritten !== chunk.text) changed = true;
    out.push(rewritten);
  }
  return changed ? joinChunks(chunks, out) : null;
}

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}
