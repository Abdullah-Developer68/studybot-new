import { describe, expect, it } from "vitest";
import {
  countDocWords,
  docToPlainText,
  extractUploadedFileText,
  markdownToBlocks,
} from "@/lib/document";
import type { AssignmentDoc } from "@/types/assignment";

describe("document utilities", () => {
  it("counts words across text blocks and table cells", () => {
    const doc: AssignmentDoc = {
      font: "Times New Roman",
      fontSize: 12,
      lineSpacing: "double",
      metaLine: "BIO 101 · Sara Malik",
      blocks: [
        { id: "1", type: "title", text: "Cell Division Notes" },
        { id: "2", type: "paragraph", text: "Mitosis produces two cells." },
        {
          id: "3",
          type: "table",
          text: "",
          rows: [
            ["Stage", "Description"],
            ["Prophase", "Chromosomes condense"],
          ],
        },
      ],
    };

    expect(countDocWords(doc)).toBe(3 + 4 + 5);
    expect(countDocWords(null)).toBe(0);
    expect(countDocWords(undefined)).toBe(0);
  });

  it("converts AssignmentDoc to trimmed plain text", () => {
    const doc: AssignmentDoc = {
      font: "Times New Roman",
      fontSize: 12,
      lineSpacing: "1.5",
      metaLine: "",
      blocks: [
        { id: "1", type: "title", text: "  Lab Report  " },
        { id: "2", type: "page_break", text: "   " },
        { id: "3", type: "paragraph", text: "Methods and results." },
      ],
    };

    expect(docToPlainText(doc)).toBe("Lab Report\n\nMethods and results.");
  });

  it("parses markdown headings, lists, and multi-line paragraphs into DocBlocks", () => {
    const md = [
      "# Main Title",
      "",
      "## Section One",
      "Line one of paragraph",
      "line two of paragraph.",
      "",
      "- Bullet item A",
      "* Bullet item B",
      "1. First step",
      "2. Second step",
    ].join("\n");

    const blocks = markdownToBlocks(md);
    expect(blocks.map((b) => [b.type, b.text])).toEqual([
      ["title", "Main Title"],
      ["heading", "Section One"],
      ["paragraph", "Line one of paragraph line two of paragraph."],
      ["bullet", "Bullet item A"],
      ["bullet", "Bullet item B"],
      ["numbered", "First step"],
      ["numbered", "Second step"],
    ]);
  });

  it("returns a single empty paragraph block for blank markdown", () => {
    const blocks = markdownToBlocks("   \n\n  ");
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.type).toBe("paragraph");
    expect(blocks[0]?.text).toBe("");
  });

  it("extracts plain text from uploaded markdown/text buffers", async () => {
    const buf = Buffer.from("# Lecture 1\nNewton's laws of motion.", "utf8");
    const result = await extractUploadedFileText("notes.md", buf);

    expect(result.kind).toBe("md");
    expect(result.text).toContain("Newton's laws of motion.");
    expect(result.pageHint).toMatch(/^MD · \d+ KB$/);
  });
});
