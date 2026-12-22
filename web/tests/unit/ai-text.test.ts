// @vitest-environment node
import { describe, expect, it } from "vitest";
import { humanizePassage, scanBlocks } from "@/lib/ai-text";
import { mockDetectSentences, mockHumanize } from "@/lib/mock-ai-text";
import {
  buildParagraphResults,
  buildScanOutput,
  paragraphIds,
  verdictLabel,
} from "@/lib/scan-scoring";
import type { DocBlock } from "@/types/assignment";

const AI_TEXT =
  "In today's rapidly evolving world, it is important to note that technology plays a pivotal role in shaping society. Furthermore, it is crucial to delve into the multifaceted implications of these advancements. Moreover, this comprehensive analysis underscores the significance of leveraging innovative solutions. Additionally, stakeholders must navigate the intricate landscape of digital transformation.";

const HUMAN_TEXT =
  "I didn't expect the lab to take all afternoon. My partner forgot the beakers, so we borrowed some from the next bench. Honestly the results were a mess, but we got there.";

const block = (id: string, type: DocBlock["type"], text: string): DocBlock => ({
  id,
  type,
  text,
});

describe("mock detector", () => {
  it("scores stock AI prose high and casual prose low", () => {
    const ai = mockDetectSentences(AI_TEXT);
    const human = mockDetectSentences(HUMAN_TEXT);
    const avg = (xs: { score: number }[]) =>
      xs.reduce((s, x) => s + x.score, 0) / xs.length;
    expect(avg(ai)).toBeGreaterThanOrEqual(70);
    expect(avg(human)).toBeLessThan(35);
    for (const s of [...ai, ...human]) {
      expect(s.score).toBeGreaterThanOrEqual(0);
      expect(s.score).toBeLessThanOrEqual(100);
    }
  });
});

describe("scanBlocks (mock provider)", () => {
  it("returns totals that add up to 100 and per-paragraph scores", async () => {
    const blocks = [
      block("t", "title", "Technology essay"),
      block("e", "paragraph", ""),
      block("a", "paragraph", AI_TEXT),
      block("h", "paragraph", HUMAN_TEXT),
    ];
    const scan = await scanBlocks(blocks);
    expect(scan.provider).toBe("mock");
    expect(scan.aiPct + scan.mixedPct + scan.humanPct).toBe(100);
    expect(scan.aiPct).toBeGreaterThan(0);
    expect(scan.humanPct).toBeGreaterThan(0);
    // Ids count the empty paragraph too, so they match the editor's p-N ids
    const paras = scan.paragraphs;
    expect(paras.map((p) => p.blockId)).toEqual(["p-1", "p-2"]);
    expect(paras.map((p) => p.index)).toEqual([1, 2]);
    expect(paras[0].level).toBe("ai");
    expect(paras[1].level).toBe("human");
  });

  it("asks for more text when there is too little to scan", async () => {
    const scan = await scanBlocks([block("a", "paragraph", "Too short.")]);
    expect(scan.sentences).toHaveLength(0);
    expect(scan.feedback).toMatch(/more sentences/);
  });

  it("scores humanized text lower than the original", async () => {
    const before = await scanBlocks([block("a", "paragraph", AI_TEXT)]);
    const { rewritten, engine } = await humanizePassage(AI_TEXT, {
      tone: "university",
      strength: "more_human",
      keepCitations: true,
    });
    expect(engine).toBe("mock-humanize");
    expect(rewritten).not.toBe(AI_TEXT);
    const after = await scanBlocks([block("a", "paragraph", rewritten)]);
    expect(after.aiPct).toBeLessThan(before.aiPct);
  });

  it("keeps citations and quotes unchanged when humanizing", async () => {
    const text =
      'Furthermore, it is important to note that warming accelerates (Smith et al., 2021). As one report said, "the window is closing fast" [3].';
    const { rewritten } = await humanizePassage(text, {
      tone: "academic",
      strength: "balanced",
      keepCitations: true,
    });
    expect(rewritten).toContain("(Smith et al., 2021)");
    expect(rewritten).toContain('"the window is closing fast"');
    expect(rewritten).toContain("[3]");
  });
});

describe("scan scoring helpers", () => {
  it("weights mixed text in the verdict", () => {
    expect(verdictLabel(0, 10)).toBe("Likely human");
    expect(verdictLabel(0, 69)).toBe("Mixed signals");
    expect(verdictLabel(70, 0)).toBe("Likely AI");
  });

  it("keeps existing p- ids and numbers the rest by position", () => {
    const blocks = [
      block("x", "paragraph", "one"),
      block("p-9", "paragraph", "two"),
      block("h", "heading", "head"),
      block("y", "paragraph", "three"),
    ];
    expect([...paragraphIds(blocks).values()]).toEqual(["p-0", "p-9", "p-2"]);
    const results = buildParagraphResults(blocks, [
      { sentence: "three", score: 50 },
    ]);
    expect(results).toEqual([
      expect.objectContaining({ blockId: "p-2", index: 3, level: "mixed" }),
    ]);
  });

  it("reports no result, not 100% human, when nothing was scored", () => {
    expect(
      buildScanOutput({
        provider: "mock",
        blocks: [],
        sentences: [],
        charactersUsed: 0,
      }),
    ).toMatchObject({ aiPct: 0, mixedPct: 0, humanPct: 0 });
  });

  it("keeps verb forms right in the mock rewriter", () => {
    const out = mockHumanize(
      "The program facilitated growth and fostered trust among the members of the group.",
      "quality",
    );
    expect(out).toContain("helped");
    expect(out).toContain("built");
    expect(out).not.toMatch(/helpd|builded/);
  });
});
