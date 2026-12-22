import { describe, expect, it } from "vitest";
import { withMarkdown } from "@/lib/editor/markdown-doc";
import { countDocWords } from "@/lib/word-count";
import type { AssignmentDoc } from "@/types/assignment";

const EMPTY: AssignmentDoc = {
  font: "Times New Roman",
  fontSize: 12,
  lineSpacing: "double",
  metaLine: "",
  blocks: [],
};

describe("assignment documents", () => {
  it("counts words across text blocks and table cells", () => {
    const doc = withMarkdown(
      EMPTY,
      [
        "# Cell Division Notes",
        "",
        "Mitosis produces two cells.",
        "",
        "| Stage | Description |",
        "| --- | --- |",
        "| Prophase | Chromosomes condense |",
        "",
        "![A long picture description](/api/files/x)",
      ].join("\n"),
    );
    expect(countDocWords(doc)).toBe(3 + 4 + 5);
    expect(countDocWords(null)).toBe(0);
    expect(countDocWords(undefined)).toBe(0);
  });

  it("derives the blocks from the Markdown", () => {
    const { blocks } = withMarkdown(
      EMPTY,
      [
        "# Main Title",
        "",
        "## Section One",
        "",
        "Line one of paragraph",
        "line two of paragraph.",
        "",
        "- Bullet item A",
        "- Bullet item B",
        "",
        "1. First step",
        "2. Second step",
      ].join("\n"),
    );
    expect(blocks.map((b) => [b.type, b.text.replace(/\s+/g, " ")])).toEqual([
      ["title", "Main Title"],
      ["heading", "Section One"],
      ["paragraph", "Line one of paragraph line two of paragraph."],
      ["bullet", "Bullet item A"],
      ["bullet", "Bullet item B"],
      ["numbered", "First step"],
      ["numbered", "Second step"],
    ]);
  });

  it("drops the editor JSON older documents were saved with", () => {
    const old = { ...EMPTY, tiptapJson: { type: "doc" } };
    expect(withMarkdown(old, "Text")).not.toHaveProperty("tiptapJson");
  });
});
