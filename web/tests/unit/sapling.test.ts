// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHumanizeSession,
  humanizePassage,
  scanBlocks,
} from "@/lib/ai-text";
import { chunkBySentence } from "@/lib/sapling";
import type { DocBlock } from "@/types/assignment";

// OpenRouter is the last remote fallback; make it fail so the built-in rewriter is used
vi.mock("@/lib/openrouter", () => ({
  DEFAULT_MODEL_ID: "test",
  generateTextWithFallback: vi.fn(async () => {
    throw new Error("offline");
  }),
}));

const AI_TEXT =
  "Furthermore, it is important to note that technology plays a pivotal role in shaping modern society. Moreover, this comprehensive analysis underscores the significance of leveraging innovative solutions.";

type Call = { path: string; body: Record<string, unknown>; auth: string };
let calls: Call[] = [];
let handler: (path: string, body: Record<string, unknown>) => Response;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

beforeEach(() => {
  calls = [];
  vi.stubEnv("AI_TEXT_PROVIDER", "sapling");
  vi.stubEnv("SAPLING_API_KEY", "test-key");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname.replace("/api/v1", "");
      const body = JSON.parse(String(init.body));
      calls.push({
        path,
        body,
        auth: (init.headers as Record<string, string>).Authorization,
      });
      return handler(path, body);
    }),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const para = (text: string): DocBlock => ({ id: "a", type: "paragraph", text });

describe("Sapling detector", () => {
  it("uses Sapling's sentence scores when the key has credits", async () => {
    handler = () =>
      json(200, {
        score: 0.9,
        sentence_scores: [
          {
            sentence:
              "Furthermore, it is important to note that technology plays a pivotal role in shaping modern society.",
            score: 0.95,
          },
          {
            sentence:
              "Moreover, this comprehensive analysis underscores the significance of leveraging innovative solutions.",
            score: 0.4,
          },
        ],
      });
    const scan = await scanBlocks([para(AI_TEXT)]);
    expect(scan.provider).toBe("sapling");
    expect(scan.sentences.map((s) => s.score)).toEqual([95, 40]);
    expect(scan.aiPct + scan.mixedPct + scan.humanPct).toBe(100);
    expect(scan.aiPct).toBeGreaterThan(0);
    expect(scan.mixedPct).toBeGreaterThan(0);
    expect(scan.paragraphs[0]).toMatchObject({ blockId: "p-0", aiPct: 68 });
    // Key goes in the header and Sapling is asked not to keep the text
    expect(calls[0].auth).toBe("Bearer test-key");
    expect(calls[0].body).toMatchObject({
      sent_scores: true,
      zero_retention: true,
    });
    expect(calls[0].body).not.toHaveProperty("key");
  });

  it("falls back to the built-in detector on a trial key (402)", async () => {
    handler = () =>
      json(402, {
        code: "payment_required",
        msg: "AI Detector is excluded from the free API trial.",
      });
    const scan = await scanBlocks([para(AI_TEXT)]);
    expect(scan.provider).toBe("mock");
    expect(scan.aiPct).toBeGreaterThan(50);
    expect(scan.feedback).toMatch(/needs paid credits/);
  });
});

describe("Sapling humanize", () => {
  it("uses the Humanizer when the account has it", async () => {
    handler = (path) =>
      path === "/humanize"
        ? json(200, {
            text: "Tech shapes how we live now (Smith, 2021). Honestly, new ideas matter a lot here, and people see it every day in small ways too.",
          })
        : json(500, {});
    const text = `${AI_TEXT} This is backed by research (Smith, 2021) and more work beyond that.`;
    // The humanizer must keep the citation placeholder, so this output is rejected
    const res = await humanizePassage(text, {
      tone: "university",
      strength: "balanced",
      keepCitations: true,
    });
    expect(res.engine).not.toBe("sapling-humanize");
    expect(res.rewritten).toContain("(Smith, 2021)");
  });

  it("falls back to the paraphraser when the Humanizer is not enabled (404)", async () => {
    handler = (path, body) => {
      if (path === "/humanize") return json(404, { msg: "Not found." });
      const text = String(body.text);
      return json(200, {
        results: [
          // Drops the citation placeholder: must be skipped
          {
            replacement: "Tech matters. Plus this study shows new ideas help.",
          },
          {
            replacement: text
              .replace("Furthermore", "Also")
              .replace("Moreover", "Plus"),
          },
        ],
      });
    };
    const res = await humanizePassage(`${AI_TEXT} Prices rose (Smith, 2021).`, {
      tone: "university",
      strength: "balanced",
      keepCitations: true,
    });
    expect(res.engine).toBe("sapling-rephrase");
    expect(res.rewritten).toContain("(Smith, 2021)");
    expect(res.rewritten.startsWith("Also,")).toBe(true);
    const rephrase = calls.find((c) => c.path === "/rephrase")!;
    expect(rephrase.body).toMatchObject({
      mapping: "paraphrase",
      num_results: 3,
    });
  });

  it("sends long text in chunks under Sapling's 4,000 character limit", async () => {
    handler = (path, body) =>
      path === "/humanize"
        ? json(404, {})
        : json(200, {
            results: [
              { replacement: String(body.text).replace(/Moreover/g, "Plus") },
            ],
          });
    const long = Array.from({ length: 30 }, () => AI_TEXT).join(" ");
    const res = await humanizePassage(long, {
      tone: "university",
      strength: "quality",
      keepCitations: false,
    });
    const chunks = calls.filter((c) => c.path === "/rephrase");
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks)
      expect(String(c.body.text).length).toBeLessThanOrEqual(4000);
    expect(res.engine).toBe("sapling-rephrase");
    expect(res.rewritten).not.toContain("Moreover");
    expect(res.rewritten.split(/\s+/).length).toBe(long.split(/\s+/).length);
  });

  it("still humanizes when Sapling and OpenRouter both fail", async () => {
    handler = () =>
      json(402, { code: "trial_daily_limit", msg: "Daily limit" });
    const res = await humanizePassage(AI_TEXT, {
      tone: "university",
      strength: "more_human",
      keepCitations: true,
    });
    expect(res.engine).toBe("mock-humanize");
    expect(res.rewritten).not.toBe(AI_TEXT);
  });
});

describe("Sapling fixes from review", () => {
  it("matches a detector sentence that spans a heading and a paragraph", async () => {
    const body =
      "Furthermore, carbon pricing plays a pivotal role in modern climate policy.";
    handler = () =>
      json(200, {
        score: 0.95,
        sentence_scores: [{ sentence: `Introduction\n\n${body}`, score: 0.95 }],
      });
    const scan = await scanBlocks([
      { id: "h", type: "heading", text: "Introduction" },
      para(body),
    ]);
    expect(scan.provider).toBe("sapling");
    expect(scan.sentences.map((x) => x.sentence)).toEqual([
      "Introduction",
      body,
    ]);
    expect(scan.paragraphs).toEqual([
      expect.objectContaining({ blockId: "p-0", aiPct: 95, level: "ai" }),
    ]);
  });

  it("stops calling a Sapling endpoint that failed for good within one request", async () => {
    handler = (path) =>
      path === "/humanize"
        ? json(404, { msg: "Not found." })
        : json(402, { code: "trial_daily_limit", msg: "Daily limit" });
    const services = createHumanizeSession();
    const opts = {
      tone: "university",
      strength: "balanced" as const,
      keepCitations: true,
    };
    for (let i = 0; i < 3; i++) {
      const res = await humanizePassage(AI_TEXT, opts, services);
      expect(res.engine).toBe("mock-humanize");
    }
    expect(calls.filter((c) => c.path === "/humanize")).toHaveLength(1);
    expect(calls.filter((c) => c.path === "/rephrase")).toHaveLength(1);
  });

  it("doesn't send Sapling's humanizer a chunk under 20 words", async () => {
    handler = (path, body) =>
      path === "/humanize"
        ? json(200, { text: String(body.text).replace(/Moreover/g, "Plus") })
        : json(500, {});
    // One ~19,995-character sentence fills the first chunk; the 4-word line is left over
    const big = `Moreover ${"word ".repeat(3995)}end.`;
    const long = `${big} Short closing line here.`;
    const res = await humanizePassage(long, {
      tone: "university",
      strength: "balanced",
      keepCitations: false,
    });
    const sent = calls.filter((c) => c.path === "/humanize");
    expect(sent).toHaveLength(1);
    expect(String(sent[0].body.text).length).toBeLessThanOrEqual(20_000);
    expect(res.engine).toBe("sapling-humanize");
    expect(res.rewritten.endsWith("Short closing line here.")).toBe(true);
  });
});

describe("chunkBySentence", () => {
  const rejoin = (chunks: Array<{ text: string; sep: string }>) =>
    chunks.map((c) => c.text + c.sep).join("");

  it("never loses text and keeps decimals whole", () => {
    const text = "Rates rose 3.5 percent. Yes. Prices fell! Why? Done.";
    const chunks = chunkBySentence(text, 30);
    expect(rejoin(chunks)).toBe(text);
    expect(chunks.every((c) => c.text.length <= 30)).toBe(true);
    expect(chunks.some((c) => c.text.includes("3.5"))).toBe(true);
  });

  it("keeps every character when one word is longer than the limit", () => {
    const text = "12345678901 abc";
    const chunks = chunkBySentence(text, 10);
    expect(rejoin(chunks)).toBe(text);
    expect(chunks.every((c) => c.text.length <= 10)).toBe(true);
  });

  it("never cuts a citation placeholder in half", () => {
    const text = `${"x".repeat(8)}[[KEEP_0]]${"y".repeat(20)}`;
    const chunks = chunkBySentence(text, 12);
    expect(rejoin(chunks)).toBe(text);
    expect(chunks.some((c) => c.text.includes("[[KEEP_0]]"))).toBe(true);
  });

  it("keeps line breaks and spacing between chunks", () => {
    const text = "First line here.\nSecond line here.  Third one.";
    expect(rejoin(chunkBySentence(text, 20))).toBe(text);
  });
});
