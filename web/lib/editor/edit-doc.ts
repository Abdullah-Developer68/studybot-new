import type { JSONContent } from "@tiptap/core";
import { NON_PARAGRAPH_NODES } from "@/lib/tiptap-doc";
import {
  inlineText,
  mapCharacters,
  matchUnits,
  unitsOf,
} from "@/lib/layout/units";
import { markdownForModel } from "./markdown-doc";

// Changes a model made to a document, applied without losing what the model never saw:
// formatting, pictures, page breaks and parts kept from an uploaded file.

type Marks = NonNullable<JSONContent["marks"]>;

const markKey = (marks: Marks) => JSON.stringify(marks);

// New text for a paragraph; words that stayed keep their bold, italics and links
export function replaceText(node: JSONContent, text: string): JSONContent {
  const marksAt: Marks[] = [];
  for (const child of node.content ?? []) {
    for (let i = 0; i < inlineText(child).length; i++)
      marksAt.push(child.marks ?? []);
  }
  const map = mapCharacters(inlineText(node), text);
  const known = Array.from(map, (from) => (from >= 0 ? marksAt[from] : null));
  // A new word is formatted only when the words on both sides are
  const next: Array<Marks | null> = [];
  let seen: Marks | null = null;
  for (let i = known.length - 1; i >= 0; i--) {
    next[i] = seen;
    seen = known[i] ?? seen;
  }
  let before: Marks | null = null;
  const content: JSONContent[] = [];
  let run = "";
  let runMarks: Marks = [];
  const flush = () => {
    if (run) {
      content.push({
        type: "text",
        text: run,
        ...(runMarks.length ? { marks: runMarks } : {}),
      });
    }
    run = "";
  };
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") {
      flush();
      content.push({ type: "hardBreak" });
      continue;
    }
    const after = next[i] ?? before ?? [];
    const marks: Marks =
      known[i] ??
      (before ?? after).filter((m) =>
        after.some((o) => markKey([o]) === markKey([m])),
      );
    if (markKey(marks) !== markKey(runMarks)) flush();
    runMarks = marks;
    run += text[i];
    before = known[i] ?? before;
  }
  flush();
  return { ...node, content };
}

// Goes through the paragraphs in the order their "p-N" ids count them
function mapParagraphs(
  json: JSONContent,
  change: (node: JSONContent, id: string) => JSONContent[],
): JSONContent {
  let index = 0;
  const content = (json.content ?? []).flatMap((node) => {
    if (NON_PARAGRAPH_NODES.has(node.type ?? "")) return [node];
    const id = `p-${index}`;
    index += 1;
    return change(node, id);
  });
  return { ...json, content };
}

export function paragraphById(
  json: JSONContent,
  id: string,
): JSONContent | null {
  let found: JSONContent | null = null;
  mapParagraphs(json, (node, at) => {
    if (at === id) found = node;
    return [node];
  });
  return found;
}

export function replaceParagraph(
  json: JSONContent,
  id: string,
  nodes: JSONContent[],
): JSONContent {
  return mapParagraphs(json, (node, at) => (at === id ? nodes : [node]));
}

// Puts rewritten texts back, keyed by paragraph id
export function rewriteParagraphs(
  json: JSONContent,
  texts: ReadonlyMap<string, string>,
): JSONContent {
  return mapParagraphs(json, (node, id) => {
    const text = texts.get(id);
    if (text === undefined || !node.content) return [node];
    if (node.type !== "blockquote") return [replaceText(node, text)];
    // A quote holds paragraphs, not bare text
    const inner = node.content[0] ?? { type: "paragraph" };
    const whole = {
      ...inner,
      content: node.content.flatMap((p) => p.content ?? []),
    };
    return [{ ...node, content: [replaceText(whole, text)] }];
  });
}

const OBJECT_LINE =
  /!\[(?:\\.|[^\]\\])*\]\([^()\s]*(?:\s+"[^"]*")?\)(?:\{[^{}\n]*\})?|<!-- (?:pagebreak|keep \d+[^\n]*?) -->/g;

// Text for a model, with pictures and page breaks shortened to tokens it can't damage
export function toModelText(markdown: string): {
  text: string;
  restore: (answer: string) => string;
} {
  const objects: string[] = [];
  const short = markdown.replace(OBJECT_LINE, (match) => {
    objects.push(match);
    const kind = match.startsWith("!")
      ? "picture"
      : match.includes("pagebreak")
        ? "page-break"
        : "object";
    return `[[${kind}-${objects.length}]]`;
  });
  return {
    text: markdownForModel(short),
    restore: (answer) =>
      answer
        .replace(
          /[ \t]*\\?\[\\?\[(?:picture|page-break|object)-(\d+)\\?\]\\?\][ \t]*/g,
          (_, n) => (objects[n - 1] ? `\n\n${objects[n - 1]}\n\n` : ""),
        )
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
  };
}

// Models like to wrap a document in a code block or announce it
export function cleanModelMarkdown(answer: string): string {
  const text = answer.replace(/\r\n?/g, "\n").trim();
  const fenced = text.match(/^```(?:markdown|md)?[ \t]*\n([\s\S]*?)\n?```$/i);
  if (fenced && !/^```/m.test(fenced[1])) return fenced[1].trim();
  const open = text.match(/^```(?:markdown|md)[ \t]*\n([\s\S]*)$/i);
  if (open && !/^```/m.test(open[1])) return open[1].trim();
  return text;
}

const SILENT = new Set(["pageBreak", "keptObject", "image"]);
const isBlank = (n: JSONContent) =>
  n.type === "paragraph" && !inlineText(n).trim();

// For each unit, the top-level node it belongs to
function owners(nodes: JSONContent[]): number[] {
  return nodes.flatMap((node, i) =>
    unitsOf({ type: "doc", content: [node] }).map(() => i),
  );
}

function withOldLook(node: JSONContent, old: JSONContent): JSONContent {
  if (node.type !== old.type) return node;
  if (node.type === "paragraph" || node.type === "heading") {
    const align = node.attrs?.textAlign ?? old.attrs?.textAlign;
    return align
      ? { ...node, attrs: { ...node.attrs, textAlign: align } }
      : node;
  }
  if (node.type !== "table") return node;
  const oldRow = old.content?.[0]?.content ?? [];
  const row = node.content?.[0]?.content ?? [];
  if (oldRow.length !== row.length) return node;
  // Same columns, so the same widths
  return {
    ...node,
    content: node.content?.map((r) => ({
      ...r,
      content: r.content?.map((cell, i) =>
        cell.attrs?.colwidth || r.content?.length !== oldRow.length
          ? cell
          : {
              ...cell,
              attrs: {
                ...cell.attrs,
                colwidth: oldRow[i].attrs?.colwidth ?? null,
              },
            },
      ),
    })),
  };
}

// Gives an edited document back the alignment and widths a model doesn't see, the empty lines
// between its parts, and, unless they were meant to go, the pictures and page breaks
export function keepLayout(
  before: JSONContent,
  after: JSONContent,
  keepObjects: boolean,
): JSONContent {
  const old = before.content ?? [];
  const now = after.content ?? [];
  const oldOwner = owners(old);
  const nowOwner = owners(now);
  const partnerOf = new Map<number, number>();
  const taken = new Map<number, number>();
  matchUnits(unitsOf(before), unitsOf(after)).forEach((match, t) => {
    if (!match) return;
    const to = nowOwner[t];
    const from = oldOwner[match.source];
    if (partnerOf.has(to) || taken.has(from)) return;
    partnerOf.set(to, from);
    taken.set(from, to);
  });

  // What to put back after each node of the edited document (-1 is the start)
  const extra = new Map<number, JSONContent[]>();
  const add = (at: number, node: JSONContent) =>
    extra.set(at, [...(extra.get(at) ?? []), node]);
  let last = -1;
  let direct = true;
  old.forEach((node, i) => {
    const partner = taken.get(i);
    if (partner !== undefined) {
      last = partner;
      direct = true;
    } else if (isBlank(node)) {
      if (direct) add(last, node);
    } else if (SILENT.has(node.type ?? "")) {
      if (keepObjects) add(last, node);
    } else {
      direct = false;
    }
  });
  return {
    ...after,
    content: [
      ...(extra.get(-1) ?? []),
      ...now.flatMap((node, i) => {
        const from = partnerOf.get(i);
        return [
          from === undefined ? node : withOldLook(node, old[from]),
          ...(extra.get(i) ?? []),
        ];
      }),
    ],
  };
}
