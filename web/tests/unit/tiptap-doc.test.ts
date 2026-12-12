import { describe, expect, it } from "vitest";
import {
  applyRewrittenBlocksToTiptap,
  blocksToTiptapJson,
  tiptapJsonToBlocks,
} from "@/lib/tiptap-doc";
import type { DocBlock } from "@/types/assignment";

describe("tiptap-doc utilities", () => {
  it("converts rich DocBlock items to Tiptap JSON and back", () => {
    const blocks: DocBlock[] = [
      { id: "b1", type: "title", text: "Essay Title", align: "center" },
      { id: "b2", type: "heading", text: "Introduction" },
      {
        id: "b3",
        type: "paragraph",
        text: "First paragraph with bold style.",
        bold: true,
        italic: true,
        underline: true,
      },
      { id: "b4", type: "bullet", text: "Key bullet point" },
      { id: "b5", type: "numbered", text: "Numbered step one" },
      {
        id: "b6",
        type: "table",
        text: "",
        rows: [
          ["Metric", "Value"],
          ["Score", "98"],
        ],
      },
      {
        id: "b7",
        type: "image",
        text: "Cell diagram",
        imageUrl: "https://example.com/cell.png",
        imageAlt: "Cell diagram",
      },
      { id: "b8", type: "page_break", text: "" },
    ];

    const json = blocksToTiptapJson(blocks);
    expect(json.type).toBe("doc");
    expect(json.content).toHaveLength(8);
    expect(json.content?.[0]).toMatchObject({
      type: "heading",
      attrs: { level: 1, textAlign: "center" },
    });
    expect(json.content?.[2]?.content?.[0]?.marks).toEqual([
      { type: "bold" },
      { type: "italic" },
      { type: "underline" },
    ]);

    const roundTripped = tiptapJsonToBlocks(json);
    expect(roundTripped.map((b) => b.type)).toEqual([
      "title",
      "heading",
      "paragraph",
      "bullet",
      "numbered",
      "table",
      "image",
      "page_break",
    ]);
    expect(roundTripped[0]?.text).toBe("Essay Title");
    expect(roundTripped[2]?.id).toBe("p-0");
    expect(roundTripped[5]?.rows).toEqual([
      ["Metric", "Value"],
      ["Score", "98"],
    ]);
    expect(roundTripped[6]?.imageUrl).toBe("https://example.com/cell.png");
  });

  it("returns a single empty paragraph when given an empty block list", () => {
    const json = blocksToTiptapJson([]);
    expect(json).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });

  it("returns empty blocks for undefined or empty Tiptap JSON", () => {
    expect(tiptapJsonToBlocks(undefined)).toEqual([]);
    expect(tiptapJsonToBlocks({ type: "doc" })).toEqual([]);
  });

  it("applies rewritten paragraphs without modifying headings or tables", () => {
    const originalBlocks: DocBlock[] = [
      { id: "h1", type: "heading", text: "Background" },
      { id: "p1", type: "paragraph", text: "Original first paragraph." },
      { id: "p2", type: "paragraph", text: "Original second paragraph." },
    ];
    const doc = blocksToTiptapJson(originalBlocks);
    const rewrites = new Map<string, string>([
      ["p-1", "Rewritten second paragraph with clearer flow."],
    ]);

    const updated = applyRewrittenBlocksToTiptap(doc, rewrites, originalBlocks);
    const extracted = tiptapJsonToBlocks(updated);

    expect(extracted[0]?.text).toBe("Background");
    expect(extracted[1]?.text).toBe("Original first paragraph.");
    expect(extracted[2]?.text).toBe(
      "Rewritten second paragraph with clearer flow.",
    );
  });

  it("falls back to blocksToTiptapJson when existing Tiptap JSON is missing", () => {
    const fallback: DocBlock[] = [
      { id: "p0", type: "paragraph", text: "Fallback text" },
    ];
    const updated = applyRewrittenBlocksToTiptap(
      undefined,
      new Map(),
      fallback,
    );
    expect(tiptapJsonToBlocks(updated)[0]?.text).toBe("Fallback text");
  });
});
