import type { JSONContent } from "@tiptap/core";

// A document as a flat list of units: one per paragraph, heading, list item, table or picture.
// Units are how an edited document is compared with the file it came from. A unit that did not
// change is exported from the original file as it is, so its layout cannot shift.

export type UnitKind =
  | "heading"
  | "paragraph"
  | "listItem"
  | "quote"
  | "code"
  | "table"
  | "image"
  | "pageBreak"
  | "keptObject"
  | "rule";

export type Unit = {
  kind: UnitKind;
  // Heading level (1-3) or list depth (from 0)
  level: number;
  ordered: boolean;
  // Which list an item belongs to
  listId: number;
  // First number of that list, and "a", "A", "i" or "I" when it isn't counted 1, 2, 3
  listStart: number;
  listStyle: string;
  node: JSONContent;
  text: string;
  // Equal signatures mean equal content and formatting
  signature: string;
};

export type Match = {
  // Index of the matching unit in the original
  source: number;
  // Same content and formatting, not only the same place
  exact: boolean;
  // Same content but in another place
  moved: boolean;
};

const squash = (text: string) => text.replace(/[\s\u00a0]+/g, " ");

export function inlineText(node: JSONContent | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "hardBreak") return "\n";
  if (node.type === "templateField") return `{{${node.attrs?.key}}}`;
  return (node.content ?? []).map(inlineText).join("");
}

// Inline content with merged neighbours, single spaces and marks in a fixed order
function inlineSignature(node: JSONContent): string {
  const parts: Array<{ text: string; marks: string }> = [];
  const visit = (n: JSONContent) => {
    if (n.type === "text" || n.type === "hardBreak" || !n.content) {
      const text = n.type === "text" ? (n.text ?? "") : inlineText(n);
      const marks =
        n.type === "text"
          ? (n.marks ?? [])
              .map((m) =>
                m.type === "link" ? `link:${m.attrs?.href ?? ""}` : m.type,
              )
              .sort()
              .join(",")
          : "";
      const last = parts.at(-1);
      if (last?.marks === marks) last.text += text;
      else parts.push({ text, marks });
      return;
    }
    n.content.forEach(visit);
  };
  (node.content ?? []).forEach(visit);
  return squash(parts.map((p) => `${p.text}\u0001${p.marks}\u0002`).join(""))
    .replace(/^ /, "")
    .replace(/ \u0001([^\u0002]*)\u0002$/, "\u0001$1\u0002");
}

function alignKey(node: JSONContent): string {
  const align = node.attrs?.textAlign;
  return align && align !== "left" ? String(align) : "";
}

// Column widths in pixels, when every column has one
export function tableWidths(node: JSONContent): number[] {
  for (const row of node.content ?? []) {
    const widths = (row.content ?? []).flatMap(
      (cell) => (cell.attrs?.colwidth as number[] | null) ?? [0],
    );
    if (widths.length && widths.every((w) => w > 0))
      return widths.map(Math.round);
  }
  return [];
}

function tableSignature(node: JSONContent): string {
  const rows = (node.content ?? [])
    .map((row) =>
      (row.content ?? [])
        .map(
          (cell) =>
            `${cell.attrs?.colspan ?? 1}x${cell.attrs?.rowspan ?? 1}:` +
            (cell.content ?? []).map(inlineSignature).join("\u0003"),
        )
        .join("\u0004"),
    )
    .join("\u0005");
  return `${tableWidths(node).join(" ")}\u0006${rows}`;
}

export function tableText(node: JSONContent): string {
  return (node.content ?? [])
    .map((row) => (row.content ?? []).map(inlineText).join(" "))
    .join("\n");
}

function makeUnit(
  kind: UnitKind,
  node: JSONContent,
  extra: Partial<
    Pick<Unit, "level" | "ordered" | "listId" | "listStart" | "listStyle">
  > = {},
): Unit {
  const level = extra.level ?? 0;
  const ordered = extra.ordered ?? false;
  let text = "";
  let detail: string;
  switch (kind) {
    case "table":
      text = tableText(node);
      detail = tableSignature(node);
      break;
    case "image":
      detail = `${node.attrs?.src}|${node.attrs?.width ?? ""}|${node.attrs?.align ?? "center"}`;
      break;
    case "keptObject":
      detail = String(node.attrs?.ref);
      break;
    case "pageBreak":
    case "rule":
      detail = "";
      break;
    default:
      text = inlineText(node);
      detail = `${alignKey(node)}|${inlineSignature(node)}`;
  }
  return {
    kind,
    level,
    ordered,
    listId: extra.listId ?? 0,
    listStart: extra.listStart ?? 1,
    listStyle: extra.listStyle ?? "",
    node,
    text,
    signature: `${kind}|${level}|${ordered ? 1 : 0}${extra.listStyle ?? ""}|${detail}`,
  };
}

// Visits every unit of a document in reading order
export function walkUnits(
  doc: JSONContent,
  visit: (unit: Unit, node: JSONContent) => void,
) {
  let lists = 0;
  const block = (node: JSONContent, quote: boolean) => {
    switch (node.type) {
      case "heading":
        visit(
          makeUnit("heading", node, { level: Number(node.attrs?.level) || 1 }),
          node,
        );
        return;
      case "paragraph":
        visit(makeUnit(quote ? "quote" : "paragraph", node), node);
        return;
      case "bulletList":
      case "orderedList":
        lists += 1;
        list(node, 0, lists, quote);
        return;
      case "blockquote":
        (node.content ?? []).forEach((child) => block(child, true));
        return;
      case "codeBlock":
        visit(makeUnit("code", node), node);
        return;
      case "table":
        visit(makeUnit("table", node), node);
        return;
      case "image":
        visit(makeUnit("image", node), node);
        return;
      case "pageBreak":
        visit(makeUnit("pageBreak", node), node);
        return;
      case "keptObject":
        visit(makeUnit("keptObject", node), node);
        return;
      case "horizontalRule":
        visit(makeUnit("rule", node), node);
        return;
      default:
        (node.content ?? []).forEach((child) => block(child, quote));
    }
  };
  const list = (
    node: JSONContent,
    level: number,
    listId: number,
    quote: boolean,
  ) => {
    const ordered = node.type === "orderedList";
    const listStart = Number(node.attrs?.start) || 1;
    const type = String(node.attrs?.type ?? "");
    const listStyle = /^[aAiI]$/.test(type) ? type : "";
    for (const item of node.content ?? []) {
      let first = true;
      for (const child of item.content ?? []) {
        if (child.type === "bulletList" || child.type === "orderedList") {
          lists += 1;
          list(child, level + 1, lists, quote);
        } else if (first && child.type === "paragraph") {
          visit(
            makeUnit("listItem", child, {
              level,
              ordered,
              listId,
              listStart,
              listStyle,
            }),
            child,
          );
        } else {
          block(child, quote);
        }
        first = false;
      }
    }
  };
  (doc.content ?? []).forEach((node) => block(node, false));
}

export function unitsOf(doc: JSONContent): Unit[] {
  const out: Unit[] = [];
  walkUnits(doc, (unit) => out.push(unit));
  return out;
}

// The number each item of a numbered list shows, null for everything else
export function itemNumbers(units: Unit[]): Array<number | null> {
  const next = new Map<number, number>();
  return units.map((u) => {
    if (u.kind !== "listItem" || !u.ordered) return null;
    const number = next.get(u.listId) ?? u.listStart;
    next.set(u.listId, number + 1);
    return number;
  });
}

// ---------- Matching ----------

const TEXT_KINDS = new Set<UnitKind>([
  "heading",
  "paragraph",
  "listItem",
  "quote",
  "code",
]);

const isText = (u: Unit) => TEXT_KINDS.has(u.kind);

// Beyond this many comparisons the exact algorithm gets slow, so a greedy one is used
const MAX_CELLS = 4_000_000;

// Longest common subsequence as index pairs
export function commonPairs<T>(
  a: T[],
  b: T[],
  same: (x: T, y: T) => boolean,
): Array<[number, number]> {
  const pairs: Array<[number, number]> = [];
  let start = 0;
  while (start < a.length && start < b.length && same(a[start], b[start])) {
    pairs.push([start, start]);
    start += 1;
  }
  let endA = a.length;
  let endB = b.length;
  const tail: Array<[number, number]> = [];
  while (endA > start && endB > start && same(a[endA - 1], b[endB - 1])) {
    endA -= 1;
    endB -= 1;
    tail.push([endA, endB]);
  }
  const n = endA - start;
  const m = endB - start;
  if (n > 0 && m > 0) {
    if (n * m <= MAX_CELLS) {
      const width = m + 1;
      const table = new Uint32Array((n + 1) * width);
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          table[i * width + j] = same(a[start + i], b[start + j])
            ? table[(i + 1) * width + j + 1] + 1
            : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (same(a[start + i], b[start + j])) {
          pairs.push([start + i, start + j]);
          i += 1;
          j += 1;
        } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
          i += 1;
        } else {
          j += 1;
        }
      }
    } else {
      let from = start;
      for (let j = start; j < endB; j++) {
        for (let i = from; i < Math.min(endA, from + 400); i++) {
          if (!same(a[i], b[j])) continue;
          pairs.push([i, j]);
          from = i + 1;
          break;
        }
      }
    }
  }
  return pairs.concat(tail.reverse());
}

function words(text: string): string[] {
  return squash(text).trim().toLowerCase().split(" ").filter(Boolean);
}

// Share of words two texts have in common, 0 to 1
export function similarity(a: string, b: string): number {
  const x = words(a);
  const y = words(b);
  if (!x.length || !y.length) return x.length === y.length ? 1 : 0;
  const counts = new Map<string, number>();
  for (const w of x) counts.set(w, (counts.get(w) ?? 0) + 1);
  let shared = 0;
  for (const w of y) {
    const left = counts.get(w) ?? 0;
    if (left > 0) {
      shared += 1;
      counts.set(w, left - 1);
    }
  }
  return (2 * shared) / (x.length + y.length);
}

function pairScore(a: Unit, b: Unit): number {
  if (a.kind === "image" && b.kind === "image") {
    return a.node.attrs?.src === b.node.attrs?.src ? 1 : 0;
  }
  if (a.kind === "table" && b.kind === "table") {
    return similarity(a.text, b.text);
  }
  if (!isText(a) || !isText(b)) return 0;
  const score = similarity(a.text, b.text);
  return a.kind === b.kind && a.level === b.level ? score : score * 0.85;
}

const sameShape = (a: Unit, b: Unit) =>
  a.kind === b.kind && a.level === b.level && a.ordered === b.ordered;

// Pairs what is left between two exact matches: units that were edited in place
function pairGap(
  source: Unit[],
  target: Unit[],
  sources: number[],
  targets: number[],
): Array<[number, number]> {
  if (!sources.length || !targets.length) return [];
  // Same shapes in the same order: every unit was rewritten where it stands
  if (
    sources.length === targets.length &&
    sources.every((s, i) => sameShape(source[s], target[targets[i]]))
  ) {
    return sources
      .map((s, i) => [s, targets[i]] as [number, number])
      .filter(([s, t]) => {
        const kind = source[s].kind;
        if (kind === "image") return pairScore(source[s], target[t]) > 0;
        return kind !== "keptObject";
      });
  }
  if (sources.length * targets.length > 250_000) return [];
  const n = sources.length;
  const m = targets.length;
  const score = (i: number, j: number) => {
    const s = pairScore(source[sources[i]], target[targets[j]]);
    return s >= 0.35 ? s : 0;
  };
  const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const scores = Array.from({ length: n }, (_, i) =>
    Float64Array.from({ length: m }, (_, j) => score(i, j)),
  );
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      best[i][j] = Math.max(
        best[i + 1][j],
        best[i][j + 1],
        scores[i][j] > 0 ? scores[i][j] + best[i + 1][j + 1] : 0,
      );
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (scores[i][j] > 0 && best[i][j] === scores[i][j] + best[i + 1][j + 1]) {
      pairs.push([sources[i], targets[j]]);
      i += 1;
      j += 1;
    } else if (best[i][j] === best[i + 1][j]) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return pairs;
}

// For every unit of the edited document, the unit of the original it comes from (or null)
export function matchUnits(
  source: Unit[],
  target: Unit[],
): Array<Match | null> {
  const result: Array<Match | null> = target.map(() => null);
  const usedSources = new Set<number>();
  const take = (s: number, t: number, exact: boolean, moved: boolean) => {
    result[t] = { source: s, exact, moved };
    usedSources.add(s);
  };

  const anchors = commonPairs(
    source,
    target,
    (a, b) => a.signature === b.signature,
  );
  for (const [s, t] of anchors) take(s, t, true, false);

  // Content that was moved elsewhere, such as a dragged picture
  const spare = new Map<string, number[]>();
  source.forEach((u, s) => {
    if (usedSources.has(s) || (isText(u) && !u.text.trim())) return;
    if (u.kind === "pageBreak" || u.kind === "rule") return;
    spare.set(u.signature, [...(spare.get(u.signature) ?? []), s]);
  });
  target.forEach((u, t) => {
    if (result[t]) return;
    const s = spare.get(u.signature)?.shift();
    if (s !== undefined) take(s, t, true, true);
  });

  // Edited in place: what is left between two neighbouring anchors
  let fromS = 0;
  let fromT = 0;
  for (const [s, t] of [
    ...anchors,
    [source.length, target.length] as [number, number],
  ]) {
    const sources: number[] = [];
    const targets: number[] = [];
    for (let i = fromS; i < s; i++) if (!usedSources.has(i)) sources.push(i);
    for (let i = fromT; i < t; i++) if (!result[i]) targets.push(i);
    for (const [a, b] of pairGap(source, target, sources, targets)) {
      take(a, b, false, false);
    }
    fromS = s + 1;
    fromT = t + 1;
  }

  // A picture that was both moved and resized still is the same picture
  target.forEach((u, t) => {
    if (result[t] || u.kind !== "image") return;
    const s = source.findIndex(
      (x, i) =>
        !usedSources.has(i) &&
        x.kind === "image" &&
        x.node.attrs?.src === u.node.attrs?.src,
    );
    if (s >= 0) take(s, t, false, true);
  });
  return result;
}

// ---------- Characters ----------

const TOKEN = /\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu;

// For every character of the edited text, the index of the original character it comes from.
// New characters are -1. This lets edited paragraphs keep the colours and fonts of old words.
export function mapCharacters(before: string, after: string): Int32Array {
  const map = new Int32Array(after.length).fill(-1);
  const split = (text: string) =>
    Array.from(text.matchAll(TOKEN), (m) => ({ at: m.index, text: m[0] }));
  const a = split(before);
  const b = split(after);
  const blank = (t: string) => /^\s/.test(t);
  const pairs = commonPairs(
    a,
    b,
    (x, y) => x.text === y.text || (blank(x.text) && blank(y.text)),
  );
  for (const [i, j] of pairs) {
    for (let k = 0; k < b[j].text.length; k++) {
      map[b[j].at + k] = a[i].at + Math.min(k, a[i].text.length - 1);
    }
  }
  return map;
}
