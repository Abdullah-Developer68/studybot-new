// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  cleanModelMarkdown,
  keepLayout,
  rewriteParagraphs,
  toModelText,
} from "@/lib/editor/edit-doc";
import { jsonToMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import { tiptapJsonToBlocks } from "@/lib/tiptap-doc";

const rewrite = (markdown: string, texts: Record<string, string>) => {
  const json = markdownToJson(markdown);
  const byId = new Map(
    tiptapJsonToBlocks(json).flatMap((b) =>
      texts[b.text] ? [[b.id, texts[b.text]] as const] : [],
    ),
  );
  return jsonToMarkdown(rewriteParagraphs(json, byId));
};

describe("rewriting paragraphs", () => {
  it("changes only the given paragraph", () => {
    expect(
      rewrite("## Background\n\nFirst one.\n\nSecond one.", {
        "Second one.": "Clearer second one.",
      }),
    ).toBe("## Background\n\nFirst one.\n\nClearer second one.");
  });

  it("finds the right paragraph after a quote, and keeps a quote a quote", () => {
    expect(
      rewrite("> Quote.\n\nPara A.\n\nPara B.", {
        "Quote.": "New quote.",
        "Para A.": "Para A rewritten.",
      }),
    ).toBe("> New quote.\n\nPara A rewritten.\n\nPara B.");
  });

  it("keeps the formatting of words that stay", () => {
    expect(
      rewrite("The **water potential** was low.", {
        "The water potential was low.":
          "Here the water potential was very low.",
      }),
    ).toBe("Here the **water potential** was very low.");
  });
});

describe("text for a model", () => {
  const source =
    "Before.\n\n![Pic](/api/files/1){width=200 align=wrap-right}\n\n<!-- pagebreak -->\n\nAfter.";

  it("hides pictures and page breaks and puts them back", () => {
    const { text, restore } = toModelText(source);
    expect(text).not.toContain("/api/files/1");
    expect(text).toContain("[[picture-1]]");
    expect(restore(text)).toBe(source);
  });

  it("removes a code block around the whole answer only", () => {
    expect(cleanModelMarkdown("```markdown\n# Title\n\nText\n```")).toBe(
      "# Title\n\nText",
    );
    const withCode = "Text\n\n```js\nlet a;\n```";
    expect(cleanModelMarkdown(withCode)).toBe(withCode);
  });

  it("puts a picture back that an edit lost", () => {
    const after = markdownToJson("Before, edited.\n\nAfter.");
    const kept = jsonToMarkdown(
      keepLayout(markdownToJson(source), after, true),
    );
    expect(kept).toContain("![Pic](/api/files/1){width=200 align=wrap-right}");
    expect(kept).toContain("Before, edited.");
    const dropped = keepLayout(markdownToJson(source), after, false);
    expect(jsonToMarkdown(dropped)).not.toContain("![Pic]");
  });
});
