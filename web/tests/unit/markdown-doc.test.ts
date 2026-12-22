// @vitest-environment node
import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import {
  docMarkdown,
  jsonToMarkdown,
  markdownForModel,
  markdownToJson,
} from "@/lib/editor/markdown-doc";

const text = (t: string, ...marks: string[]): JSONContent => ({
  type: "text",
  text: t,
  ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}),
});
const p = (...content: JSONContent[]): JSONContent => ({
  type: "paragraph",
  content,
});
const doc = (...content: JSONContent[]): JSONContent => ({
  type: "doc",
  content,
});

// Marks in a fixed order and no empty attributes, so two documents can be compared
function canon(node: JSONContent): unknown {
  const attrs = Object.fromEntries(
    Object.entries(node.attrs ?? {}).filter(
      ([k, v]) =>
        v !== null &&
        v !== undefined &&
        !((k === "colspan" || k === "rowspan") && v === 1) &&
        !(k === "align" && v === "center") &&
        !(k === "start" && v === 1),
    ),
  );
  return {
    type: node.type,
    ...(Object.keys(attrs).length ? { attrs } : {}),
    ...(node.text !== undefined ? { text: node.text } : {}),
    ...(node.marks?.length
      ? { marks: node.marks.map((m) => m.type).sort() }
      : {}),
    ...(node.content?.length ? { content: node.content.map(canon) } : {}),
  };
}

function expectRoundTrip(json: JSONContent) {
  const markdown = jsonToMarkdown(json);
  const back = markdownToJson(markdown);
  expect(canon(back), markdown).toEqual(canon(json));
  // Saving again changes nothing
  expect(jsonToMarkdown(back)).toBe(markdown);
  return markdown;
}

describe("Markdown documents", () => {
  it("keeps text formatting", () => {
    expectRoundTrip(
      doc(
        {
          type: "heading",
          attrs: { level: 1, textAlign: "center" },
          content: [text("Osmosis in "), text("Solanum", "italic")],
        },
        p(
          text("Water (H"),
          text("2", "subscript"),
          text("O) moves "),
          text("down", "bold", "italic"),
          text(" its "),
          text("gradient", "underline"),
          text(" by x"),
          text("2", "superscript"),
          text(" and "),
          text("a*b_c", "code"),
        ),
      ),
    );
  });

  it("keeps text that looks like Markdown as plain text", () => {
    for (const line of [
      "1. Introduction",
      "2) Methods",
      "# 5 is the sample",
      "- 0.4 g lost",
      "+14.3 percent",
      "+ added",
      "> quoted",
      "| not a table",
      "=====",
      "---",
      "5 * 3 = 15 and snake_case_name and [1] and ~3",
      "<b>not html</b> & 5 < 6",
      "{{paper_title}}",
      "http://example.com/a_b_c",
      "\\alpha is a backslash",
      "`tick",
    ]) {
      expectRoundTrip(doc(p(text(line))));
      expectRoundTrip(doc(p(text("before")), p(text(line)), p(text("after"))));
    }
  });

  it("keeps empty lines, page breaks and kept objects", () => {
    expectRoundTrip(
      doc(
        p(text("One")),
        p(),
        p(),
        p(text("Two")),
        { type: "pageBreak" },
        {
          type: "keptObject",
          attrs: { ref: 3, label: "Table of contents" },
        },
        p(text("Three")),
      ),
    );
  });

  it("keeps the size and position of pictures", () => {
    const markdown = expectRoundTrip(
      doc(
        p(text("Before")),
        {
          type: "image",
          attrs: {
            src: "/api/files/3f0c",
            alt: "Figure [1]",
            width: 320,
            align: "wrap-right",
          },
        },
        { type: "image", attrs: { src: "/api/files/a", alt: "Plain" } },
        p(text("After")),
      ),
    );
    expect(markdown).toContain("{width=320 align=wrap-right}");
  });

  it("splits a line that mixes text and a picture", () => {
    const json = markdownToJson("See ![Cell](/a.png){width=90} here");
    expect(json.content?.map((n) => n.type)).toEqual([
      "paragraph",
      "image",
      "paragraph",
    ]);
    expect(json.content?.[1].attrs?.width).toBe(90);
  });

  it("keeps lists, nested lists and quotes", () => {
    const li = (...content: JSONContent[]): JSONContent => ({
      type: "listItem",
      content,
    });
    expectRoundTrip(
      doc(
        {
          type: "bulletList",
          content: [
            li(p(text("Tubers")), {
              type: "bulletList",
              content: [li(p(text("Paper towels")))],
            }),
            li(p(text("Balance"))),
          ],
        },
        p(text("Steps")),
        {
          type: "orderedList",
          attrs: { start: 1 },
          content: [li(p(text("Cut"))), li(p(text("Weigh", "bold")))],
        },
        { type: "blockquote", content: [p(text("Quoted line"))] },
      ),
    );
  });

  it("keeps tables with merged cells, widths and line breaks", () => {
    const cell = (
      t: string,
      attrs: Record<string, unknown> = {},
      type = "tableCell",
    ): JSONContent => ({
      type,
      attrs,
      content: t.split("\n").map((l) => (l ? p(text(l)) : p())),
    });
    const markdown = expectRoundTrip(
      doc(
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                cell("Group", { colwidth: [120] }, "tableHeader"),
                cell("Mass | g", { colwidth: [90] }, "tableHeader"),
                cell("Note", { colwidth: [200] }, "tableHeader"),
              ],
            },
            {
              type: "tableRow",
              content: [
                cell("A", { rowspan: 2, colwidth: [120] }),
                cell("2.5\n2.6", { colwidth: [90] }),
                cell("", { colwidth: [200] }),
              ],
            },
            {
              type: "tableRow",
              content: [cell("Both", { colspan: 2, colwidth: [90, 200] })],
            },
          ],
        },
        p(text("After")),
      ),
    );
    expect(markdown).toContain("<!-- cols 120 90 200 -->");
  });

  it("keeps a table without a header row", () => {
    const cell = (t: string): JSONContent => ({
      type: "tableCell",
      content: [p(text(t))],
    });
    expectRoundTrip(
      doc({
        type: "table",
        content: [
          { type: "tableRow", content: [cell("a"), cell("b")] },
          { type: "tableRow", content: [cell("c"), cell("d")] },
        ],
      }),
    );
  });

  it("reads template fields only when asked to", () => {
    const md = "# {{paper_title}}\n\nBy {{student_name}} for {{course}}";
    const json = markdownToJson(md, { templateFields: true });
    expect(json.content?.[0].content?.[0]).toMatchObject({
      type: "templateField",
      attrs: { key: "paper_title" },
    });
    expect(jsonToMarkdown(json, { templateFields: true })).toBe(md);
  });

  it("converts documents saved before Markdown was stored", () => {
    expect(
      docMarkdown({
        font: "",
        fontSize: 11,
        lineSpacing: "single",
        metaLine: "",
        blocks: [
          { id: "1", type: "title", text: "Essay" },
          { id: "2", type: "bullet", text: "Point" },
        ],
      }),
    ).toBe("# Essay\n\n- Point");
  });

  it("removes layout notes before text goes to a model", () => {
    expect(
      markdownForModel(
        "# T {align=center}\n\n&nbsp;\n\n<!-- cols 10 20 -->\n| a | b |\n| --- | --- |",
      ),
    ).toBe("# T\n\n| a | b |\n| --- | --- |");
  });
});
