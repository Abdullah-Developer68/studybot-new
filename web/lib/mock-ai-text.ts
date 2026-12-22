import type { HumanizeStrength, SentenceScore } from "@/types/assignment";

// Mock stand-in for a paid AI detector and humanizer (ZeroGPT-style).
// Scores come from simple writing signals, so they are repeatable: stiff, formal
// "AI-sounding" prose scores high, and text after mockHumanize scores lower.

const AI_PHRASES = [
  "furthermore",
  "moreover",
  "additionally",
  "in conclusion",
  "in summary",
  "it is important to note",
  "it is worth noting",
  "plays a crucial role",
  "plays a pivotal role",
  "plays a vital role",
  "pivotal",
  "paramount",
  "intricate",
  "delve",
  "tapestry",
  "landscape",
  "multifaceted",
  "comprehensive",
  "fundamental",
  "foster",
  "underscore",
  "underscoring",
  "highlighting",
  "showcasing",
  "notably",
  "utilize",
  "facilitate",
  "leverage",
  "seamless",
  "robust",
  "realm",
  "navigate",
  "ever-evolving",
  "in today's world",
  "serves as",
  "a testament to",
  "crucial",
  "vital",
  "significant",
  "numerous",
];

const TRANSITION_START =
  /^(furthermore|moreover|additionally|in conclusion|overall|ultimately|notably|importantly|consequently|thus|hence)\b/i;

const CONTRACTION = /\b\w+'(s|t|re|ve|ll|d|m)\b/i;
const FIRST_PERSON = /\b(i|i'm|i've|my|me|we|our|us)\b/i;

// Splits text into sentences, keeping each one exactly as written
export function splitSentences(text: string): string[] {
  return text
    .split(/\n+/)
    .flatMap((line) => line.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3);
}

function wordsOf(sentence: string): string[] {
  return sentence.split(/\s+/).filter(Boolean);
}

function sentenceScore(sentence: string, lowBurstiness: boolean): number {
  const lower = sentence.toLowerCase();
  const words = wordsOf(sentence);
  let score = 0.3;

  const hits = AI_PHRASES.filter((p) => lower.includes(p)).length;
  score += Math.min(0.5, hits * 0.18);
  if (TRANSITION_START.test(sentence)) score += 0.15;

  const avgWordLength =
    words.reduce((sum, w) => sum + w.replace(/\W/g, "").length, 0) /
    Math.max(1, words.length);
  if (avgWordLength > 5.4) score += 0.1;
  if (words.length >= 18 && words.length <= 40) score += 0.08;
  if ((sentence.match(/,/g) ?? []).length >= 3) score += 0.05;
  if (!CONTRACTION.test(sentence) && words.length >= 12) score += 0.08;

  if (CONTRACTION.test(sentence)) score -= 0.18;
  if (FIRST_PERSON.test(sentence)) score -= 0.12;
  if (/[?!]$/.test(sentence)) score -= 0.08;
  if (words.length < 8) score -= 0.12;
  if (lowBurstiness) score += 0.08;

  return Math.max(0.02, Math.min(0.98, score));
}

// Scores every sentence 0-100, like a detector's per-sentence output
export function mockDetectSentences(text: string): SentenceScore[] {
  const sentences = splitSentences(text);
  const lengths = sentences.map((s) => wordsOf(s).length);
  const mean = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
  const variance =
    lengths.reduce((sum, l) => sum + (l - mean) ** 2, 0) /
    Math.max(1, lengths.length);
  // Even sentence lengths ("low burstiness") read as machine-written
  const lowBurstiness = sentences.length >= 3 && Math.sqrt(variance) < 4;

  return sentences.map((sentence) => ({
    sentence,
    score: Math.round(sentenceScore(sentence, lowBurstiness) * 100),
  }));
}

const PLAIN_SWAPS: Array<[RegExp, string]> = [
  [/\bit is important to note that\s*/gi, ""],
  [/\bit is worth noting that\s*/gi, ""],
  [/\bin conclusion,\s*/gi, "All in all, "],
  [/\bin summary,\s*/gi, "So, "],
  [/\bfurthermore,\s*/gi, "Also, "],
  [/\bmoreover,\s*/gi, "Plus, "],
  [/\badditionally,\s*/gi, "On top of that, "],
  [/\bnotably,\s*/gi, ""],
  [/\bplays a (crucial|pivotal|vital) role in\b/gi, "matters a lot for"],
  [/\bdelve into\b/gi, "look at"],
  [/\butilize(s|d)?\b/gi, "use$1"],
  [/\bfacilitated\b/gi, "helped"],
  [/\bfacilitates\b/gi, "helps"],
  [/\bfacilitate\b/gi, "help"],
  [/\bleverage(s|d)?\b/gi, "use$1"],
  [/\bpivotal\b/gi, "key"],
  [/\bparamount\b/gi, "huge"],
  [/\bintricate\b/gi, "complex"],
  [/\bmultifaceted\b/gi, "many-sided"],
  [/\bcomprehensive\b/gi, "thorough"],
  [/\bfundamental\b/gi, "basic"],
  [/\bfostered\b/gi, "built"],
  [/\bfosters\b/gi, "builds"],
  [/\bfoster\b/gi, "build"],
  [/\bnumerous\b/gi, "many"],
  [/\bcrucial\b/gi, "important"],
  [/\bvital\b/gi, "important"],
  [/\bsignificant\b/gi, "big"],
  [/\bseamless(ly)?\b/gi, "smooth$1"],
  [/\brobust\b/gi, "solid"],
  [/\brealm\b/gi, "area"],
  [/\blandscape\b/gi, "scene"],
  [/\bserves as\b/gi, "is"],
  [/,\s*(highlighting|underscoring|showcasing)\b/gi, ", which shows"],
  [/\b(underscores|highlights|showcases)\b/gi, "shows"],
];

const CONTRACTIONS: Array<[RegExp, string]> = [
  [/\bit is\b/gi, "it's"],
  [/\bthat is\b/gi, "that's"],
  [/\bthere is\b/gi, "there's"],
  [/\bdo not\b/gi, "don't"],
  [/\bdoes not\b/gi, "doesn't"],
  [/\bdid not\b/gi, "didn't"],
  [/\bis not\b/gi, "isn't"],
  [/\bare not\b/gi, "aren't"],
  [/\bcannot\b/gi, "can't"],
  [/\bwill not\b/gi, "won't"],
  [/\bthey are\b/gi, "they're"],
  [/\bwe are\b/gi, "we're"],
];

// Keeps the first letter's case of the text being replaced
function keepCase(match: string, replacement: string): string {
  if (!replacement) return replacement;
  const first = match[0];
  return first === first.toUpperCase()
    ? replacement[0].toUpperCase() + replacement.slice(1)
    : replacement[0].toLowerCase() + replacement.slice(1);
}

function applySwaps(text: string, swaps: Array<[RegExp, string]>): string {
  let out = text;
  for (const [pattern, replacement] of swaps) {
    out = out.replace(pattern, (match, ...groups) => {
      const filled = replacement.replace(/\$(\d)/g, (_, n) => {
        const g = groups[Number(n) - 1];
        return typeof g === "string" ? g : "";
      });
      return keepCase(match, filled);
    });
  }
  return out;
}

// Splits very long sentences at a natural joint to vary rhythm
function splitLongSentences(text: string): string {
  return text.replace(/[^.!?]+[.!?]+/g, (sentence) => {
    if (wordsOf(sentence).length < 26) return sentence;
    const joint = sentence.match(/,\s+(and|but|which|while)\s+/i);
    if (!joint || joint.index === undefined) return sentence;
    const head = sentence.slice(0, joint.index).trimEnd();
    let tail = sentence.slice(joint.index + joint[0].length);
    tail = tail.charAt(0).toUpperCase() + tail.slice(1);
    const word = joint[1].toLowerCase();
    const lead =
      word === "which" ? "This " : word === "while" ? "Meanwhile, " : "";
    return `${head}. ${lead}${lead ? tail.charAt(0).toLowerCase() + tail.slice(1) : tail}`;
  });
}

// Rewrites text so it reads less machine-written. Stronger settings change more.
export function mockHumanize(text: string, strength: HumanizeStrength): string {
  let out = applySwaps(text, PLAIN_SWAPS);
  if (strength !== "quality") out = applySwaps(out, CONTRACTIONS);
  if (strength === "more_human") out = splitLongSentences(out);
  // Tidy spacing and re-capitalise sentence starts left lower-case by removals
  return out
    .replace(/\s{2,}/g, " ")
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, lead, c) => lead + c.toUpperCase())
    .trim();
}
