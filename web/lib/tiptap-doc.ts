import type { JSONContent } from "@tiptap/react";
import type { DocBlock } from "@/types/assignment";

function extractNodeText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  return node.content.map(extractNodeText).join("");
}

function makeTextContent(
  text: string,
  marks?: Array<{ type: string }>,
): JSONContent[] | undefined {
  if (!text) return undefined;
  return [
    marks && marks.length > 0
      ? { type: "text", text, marks }
      : { type: "text", text },
  ];
}

// Converts legacy or AI-generated DocBlock[] into Tiptap JSONContent
export function blocksToTiptapJson(blocks: DocBlock[]): JSONContent {
  const content: JSONContent[] = [];

  for (const block of blocks) {
    const marks: Array<{ type: string }> = [];
    if (block.bold) marks.push({ type: "bold" });
    if (block.italic) marks.push({ type: "italic" });
    if (block.underline) marks.push({ type: "underline" });
    const textAlign = block.align ?? "left";

    if (block.type === "page_break") {
      content.push({ type: "pageBreak" });
      continue;
    }

    if (block.type === "title") {
      content.push({
        type: "heading",
        attrs: { level: 1, textAlign },
        content: makeTextContent(block.text, marks),
      });
      continue;
    }

    if (block.type === "heading") {
      content.push({
        type: "heading",
        attrs: { level: 2, textAlign },
        content: makeTextContent(block.text, marks),
      });
      continue;
    }

    if (block.type === "bullet") {
      content.push({
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: makeTextContent(block.text, marks),
              },
            ],
          },
        ],
      });
      continue;
    }

    if (block.type === "numbered") {
      content.push({
        type: "orderedList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: makeTextContent(block.text, marks),
              },
            ],
          },
        ],
      });
      continue;
    }

    if (block.type === "table" && Array.isArray(block.rows)) {
      content.push({
        type: "table",
        content: block.rows.map((row, rowIdx) => ({
          type: "tableRow",
          content: row.map((cell) => ({
            type: rowIdx === 0 ? "tableHeader" : "tableCell",
            content: [
              {
                type: "paragraph",
                content: makeTextContent(cell),
              },
            ],
          })),
        })),
      });
      continue;
    }

    if (block.type === "image" && block.imageUrl) {
      content.push({
        type: "image",
        attrs: {
          src: block.imageUrl,
          alt: block.imageAlt ?? block.text ?? "Figure",
        },
      });
      continue;
    }

    content.push({
      type: "paragraph",
      attrs: { textAlign },
      content: makeTextContent(block.text, marks),
    });
  }

  if (content.length === 0) {
    content.push({ type: "paragraph" });
  }

  return { type: "doc", content };
}

// Extracts synchronized DocBlock[] from Tiptap JSON for Sapling scan, humanizer, and DOCX/PDF export
export function tiptapJsonToBlocks(json: JSONContent | undefined): DocBlock[] {
  if (!json || !Array.isArray(json.content)) return [];

  const blocks: DocBlock[] = [];
  let paraIdx = 0;

  json.content.forEach((node, idx) => {
    const align =
      (node.attrs?.textAlign as "left" | "center" | "right") ?? undefined;

    if (node.type === "pageBreak") {
      blocks.push({ id: `pb-${idx}`, type: "page_break", text: "" });
      return;
    }

    if (node.type === "heading") {
      const level = Number(node.attrs?.level ?? 2);
      blocks.push({
        id: `h-${idx}`,
        type: level === 1 ? "title" : "heading",
        text: extractNodeText(node),
        align,
      });
      return;
    }

    if (node.type === "bulletList" || node.type === "orderedList") {
      const itemType = node.type === "bulletList" ? "bullet" : "numbered";
      (node.content ?? []).forEach((li, liIdx) => {
        blocks.push({
          id: `li-${idx}-${liIdx}`,
          type: itemType,
          text: extractNodeText(li),
        });
      });
      return;
    }

    if (node.type === "table") {
      const rows = (node.content ?? []).map((row) =>
        (row.content ?? []).map((cell) => extractNodeText(cell)),
      );
      blocks.push({
        id: `tbl-${idx}`,
        type: "table",
        text: "",
        rows,
      });
      return;
    }

    if (node.type === "image") {
      blocks.push({
        id: `img-${idx}`,
        type: "image",
        text: String(node.attrs?.alt ?? "Figure"),
        imageUrl: String(node.attrs?.src ?? ""),
        imageAlt: String(node.attrs?.alt ?? ""),
      });
      return;
    }

    const text = extractNodeText(node);
    const id = `p-${paraIdx}`;
    paraIdx += 1;
    blocks.push({
      id,
      type: "paragraph",
      text,
      align,
    });
  });

  return blocks;
}

// Applies rewritten paragraph texts back into Tiptap JSON without losing other nodes or styles
export function applyRewrittenBlocksToTiptap(
  json: JSONContent | undefined,
  rewrittenByBlockId: Map<string, string>,
  fallbackBlocks: DocBlock[],
): JSONContent {
  if (!json || !Array.isArray(json.content)) {
    return blocksToTiptapJson(fallbackBlocks);
  }

  let paraIdx = 0;
  const nextContent = json.content.map((node) => {
    if (node.type === "paragraph") {
      const blockId = `p-${paraIdx}`;
      paraIdx += 1;
      const replacement = rewrittenByBlockId.get(blockId);
      if (replacement !== undefined) {
        return {
          ...node,
          content: replacement ? [{ type: "text", text: replacement }] : [],
        };
      }
    }
    return node;
  });

  return { ...json, content: nextContent };
}
