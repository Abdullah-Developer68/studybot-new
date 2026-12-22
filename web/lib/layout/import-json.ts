import type { JSONContent } from "@tiptap/core";
import { jsonToMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import type { RunLook } from "@/types/layout";
import { type Unit, mapCharacters, matchUnits, unitsOf } from "./units";

// Steps shared by the Word and PDF readers.

export type ListItem = {
  info: {
    level: number;
    ordered: boolean;
    // Number of the item in its list, from 1
    position: number;
    // "a", "A", "i" or "I" for lists counted in letters or Roman numerals
    style?: string;
  };
  content: JSONContent;
};

// Builds nested editor lists from paragraphs that each know their level
export function buildLists(items: ListItem[]): JSONContent[] {
  const out: JSONContent[] = [];
  const stack: Array<{ list: JSONContent; level: number; next: number }> = [];
  for (const { info, content } of items) {
    while (stack.length && stack.at(-1)!.level > info.level) stack.pop();
    const type = info.ordered ? "orderedList" : "bulletList";
    let top = stack.at(-1);
    if (
      top?.level === info.level &&
      // A number that doesn't follow the last one starts another list
      (top.list.type !== type || (info.ordered && top.next !== info.position))
    ) {
      stack.pop();
      top = stack.at(-1);
    }
    if (!top || top.level < info.level) {
      const list: JSONContent = {
        type,
        ...(info.ordered
          ? { attrs: { start: info.position, type: info.style ?? null } }
          : {}),
        content: [],
      };
      const parent = top?.list.content?.at(-1);
      if (parent) parent.content!.push(list);
      else out.push(list);
      top = { list, level: info.level, next: info.position };
      stack.push(top);
    }
    top.next = info.position + 1;
    top.list.content!.push({ type: "listItem", content: [content] });
  }
  return out;
}

// Saves imported content as Markdown and finds, for every unit of the result, the node it
// was made from. Markdown may merge or drop a few odd units, so they are lined up if needed.
export function toMarkdownUnits(content: JSONContent[]): {
  markdown: string;
  units: Unit[];
  origins: Array<JSONContent | null>;
} {
  const json: JSONContent = {
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  };
  const markdown = jsonToMarkdown(json);
  const written = unitsOf(json);
  const units = unitsOf(markdownToJson(markdown));
  const same =
    written.length === units.length &&
    written.every((u, i) => u.kind === units[i].kind);
  if (same) return { markdown, units, origins: written.map((u) => u.node) };
  const matches = matchUnits(written, units);
  return {
    markdown,
    units,
    origins: matches.map((m) => (m ? written[m.source].node : null)),
  };
}

// Character positions of a file's text, moved onto the text the document ended up with
export function alignRuns(
  runs: RunLook[] | undefined,
  fileText: string,
  unitText: string,
): RunLook[] | undefined {
  if (!runs?.length || fileText === unitText) return runs;
  const map = mapCharacters(fileText, unitText);
  const out: RunLook[] = [];
  for (const run of runs) {
    let from = -1;
    let to = -1;
    map.forEach((source, i) => {
      if (source < run.from || source >= run.to) return;
      if (from < 0) from = i;
      to = i + 1;
    });
    if (from >= 0) out.push({ ...run, from, to });
  }
  return out.length ? out : undefined;
}
