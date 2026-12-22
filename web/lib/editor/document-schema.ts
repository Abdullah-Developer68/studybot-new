import {
  InputRule,
  Mark,
  Node,
  mergeAttributes,
  type AnyExtension,
  type JSONContent,
  type MarkdownToken,
} from "@tiptap/core";
import { Heading } from "@tiptap/extension-heading";
import TiptapImage from "@tiptap/extension-image";
import { Paragraph } from "@tiptap/extension-paragraph";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { Marked } from "marked";
import { isContentTag } from "./content-tag";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageBreak: {
      setPageBreak: () => ReturnType;
    };
  }
}

// Documents are stored as Markdown. The editor and the server share this schema, so both
// read and write the same Markdown. Layout Markdown has no syntax for uses small additions
// that the editor always draws as normal text and never shows as symbols:
//   ## Heading {align=center}            alignment
//   ![alt](src){width=320 align=left}    picture size and position
//   <!-- pagebreak -->                   page break
//   <!-- cols 120 200 --> above a table  column widths
//   {<} and {^} in a table cell          cell merged with the one to the left / above
//   <!-- keep 3 Table of contents -->    part of an uploaded file kept as it was
//   {{student_name}}                     template field (template editor only)

export type ImageAlign =
  "left" | "center" | "right" | "wrap-left" | "wrap-right";

const IMAGE_ALIGNS = new Set<string>([
  "left",
  "center",
  "right",
  "wrap-left",
  "wrap-right",
]);

const ALIGN_SUFFIX = /\s*\{align=(center|right|justify)\}\s*$/;
const ATTR_BLOCK = /^\{([^{}\n]*)\}/;

function alignSuffix(node: JSONContent): string {
  const align = node.attrs?.textAlign;
  return align === "center" || align === "right" || align === "justify"
    ? ` {align=${align}}`
    : "";
}

// Takes a trailing {align=...} off a block's inline tokens
function splitAlign(tokens: MarkdownToken[]): {
  tokens: MarkdownToken[];
  align: string | null;
} {
  const last = tokens.at(-1);
  if (last?.type !== "text") return { tokens, align: null };
  const text = last.text ?? "";
  const match = text.match(ALIGN_SUFFIX);
  if (!match) return { tokens, align: null };
  const rest = text.slice(0, match.index);
  return {
    align: match[1],
    tokens: rest
      ? [...tokens.slice(0, -1), { ...last, text: rest, raw: rest }]
      : tokens.slice(0, -1),
  };
}

// Text such as "1. Intro" or "# 5" at the start of a line is content, not a list or heading
export function escapeBlockStarts(markdown: string): string {
  return markdown
    .split("\n")
    .map((line) =>
      line
        .replace(
          /^(\s*(?:\d{1,9}|[A-Za-z]|[ivxlcdm]{2,7}|[IVXLCDM]{2,7}))([.)])(?=\s|$)/,
          "$1\\$2",
        )
        .replace(/^(\s*)([#+-])(?=[#+\s-]|$)/, "$1\\$2")
        .replace(/^(\s*)(=+)(\s*)$/, "$1\\$2$3")
        .replace(/^(\s*)\|/, "$1\\|"),
    )
    .join("\n");
}

function imageAttrs(token: MarkdownToken, attrBlock: string) {
  const attrs: Record<string, unknown> = {
    src: token.href ?? "",
    alt: token.text || null,
    title: token.title || null,
  };
  const width = attrBlock.match(/(?:^|\s)width=(\d{1,5})(?=\s|$)/);
  const align = attrBlock.match(/(?:^|\s)align=([a-z-]+)(?=\s|$)/);
  if (width) attrs.width = Number(width[1]);
  if (align && IMAGE_ALIGNS.has(align[1])) attrs.align = align[1];
  return attrs;
}

// An image, or a link that only wraps one
function imageToken(token: MarkdownToken): MarkdownToken | null {
  if (token.type === "image") return token;
  if (token.type === "link" && token.tokens?.length === 1) {
    return token.tokens[0].type === "image" ? token.tokens[0] : null;
  }
  return null;
}

const DocParagraph = Paragraph.extend({
  // <br> is a line break on the server too, where there is no HTML parser
  markdownTokenizer: {
    name: "lineBreakTag",
    level: "inline",
    start: (src) => src.search(/<br\s*\/?>/i),
    tokenize(src) {
      const match = src.match(/^<br\s*\/?>/i);
      return match ? { type: "br", raw: match[0] } : undefined;
    },
  },
  // Pictures are blocks in this editor, so a line mixing text and pictures is split
  parseMarkdown(token, helpers) {
    const source = token.tokens ?? [];
    if (!source.some(imageToken)) {
      const { tokens, align } = splitAlign(source);
      const only = tokens.length === 1 ? tokens[0] : null;
      if (only?.type === "text" && /^(&nbsp;|\u00a0)$/.test(only.text ?? "")) {
        return helpers.createNode("paragraph", undefined, []);
      }
      return helpers.createNode(
        "paragraph",
        align ? { textAlign: align } : undefined,
        helpers.parseInline(tokens),
      );
    }
    const out: JSONContent[] = [];
    let text: MarkdownToken[] = [];
    const flush = () => {
      const content = helpers.parseInline(text);
      if (content.some((n) => n.type !== "text" || n.text?.trim())) {
        out.push(helpers.createNode("paragraph", undefined, content));
      }
      text = [];
    };
    for (let i = 0; i < source.length; i++) {
      const image = imageToken(source[i]);
      if (!image) {
        text.push(source[i]);
        continue;
      }
      flush();
      const next = source[i + 1];
      const attrs =
        next?.type === "text" ? (next.text ?? "").match(ATTR_BLOCK) : null;
      out.push(
        helpers.createNode("image", imageAttrs(image, attrs?.[1] ?? "")),
      );
      if (attrs && next) {
        const rest = (next.text ?? "").slice(attrs[0].length);
        if (rest.trim()) text.push({ ...next, text: rest, raw: rest });
        i += 1;
      }
    }
    flush();
    return out;
  },
  renderMarkdown(node, helpers, ctx) {
    const parent = this.parent as
      ((n: JSONContent, h: unknown, c: unknown) => string) | null | undefined;
    const text = parent?.(node, helpers, ctx) ?? "";
    // An empty line needs a marker, or Markdown would drop it
    if (!node.content?.length)
      return ctx?.parentType === "doc" ? "&nbsp;" : text;
    // Leading spaces would turn the line into a code block
    const safe = escapeBlockStarts(text.replace(/^[ \t]+/, ""));
    return ctx?.parentType === "doc" ? safe + alignSuffix(node) : safe;
  },
});

const DocHeading = Heading.extend({
  parseMarkdown(token, helpers) {
    const { tokens, align } = splitAlign(token.tokens ?? []);
    return helpers.createNode(
      "heading",
      {
        level: Math.min(token.depth ?? 1, 3),
        ...(align ? { textAlign: align } : {}),
      },
      helpers.parseInline(tokens),
    );
  },
  renderMarkdown(node, helpers, ctx) {
    if (!node.content?.length) return "";
    const level = Number(node.attrs?.level ?? 1);
    // A heading is one line, so a line break inside it becomes a space
    const text = helpers
      .renderChildren(node.content)
      .replace(/ *\\?\n/g, " ")
      .trim();
    const suffix = ctx?.parentType === "doc" ? alignSuffix(node) : "";
    return `${"#".repeat(level)} ${text}${suffix}`;
  },
}).configure({ levels: [1, 2, 3] });

export const DocImage = TiptapImage.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) =>
          Number.parseInt(el.getAttribute("width") ?? "") || null,
      },
      align: {
        default: "center",
        parseHTML: (el) => el.getAttribute("data-align") ?? "center",
        renderHTML: (attrs) => ({ "data-align": attrs.align }),
      },
    };
  },
  parseMarkdown: (token, helpers) =>
    helpers.createNode("image", imageAttrs(token, "")),
  renderMarkdown: (node) => {
    const { src, alt, title, width, align } = node.attrs ?? {};
    const url = String(src ?? "")
      .replace(/ /g, "%20")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29");
    const label = String(alt ?? "")
      .replace(/\s+/g, " ")
      .replace(/([\\[\]])/g, "\\$1");
    const extra = [
      width ? `width=${Math.round(Number(width))}` : "",
      align && align !== "center" ? `align=${align}` : "",
    ].filter(Boolean);
    const quoted = title ? ` "${String(title).replace(/"/g, "&quot;")}"` : "";
    return `![${label}](${url}${quoted})${extra.length ? `{${extra.join(" ")}}` : ""}`;
  },
}).configure({ inline: false, allowBase64: true });

// Page break between blocks
export const PageBreak = Node.create({
  name: "pageBreak",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML() {
    return [{ tag: 'div[data-page-break="true"]' }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-page-break": "true",
        class: "tiptap-page-break",
      }),
      ["span", {}, "Page break"],
    ];
  },
  markdownTokenName: "pageBreak",
  markdownTokenizer: {
    name: "pageBreak",
    level: "block",
    start: (src) => src.indexOf("<!-- pagebreak -->"),
    tokenize(src) {
      const match = src.match(/^<!-- pagebreak -->[ \t]*(?:\n+|$)/);
      return match ? { type: "pageBreak", raw: match[0] } : undefined;
    },
  },
  parseMarkdown: (_token, helpers) => helpers.createNode("pageBreak"),
  renderMarkdown: () => "<!-- pagebreak -->",
  addCommands() {
    return {
      setPageBreak:
        () =>
        ({ commands }) =>
          commands.insertContent({ type: this.name }),
    };
  },
});

// Part of an uploaded file Markdown can't hold (text box, chart, equation, contents list).
// It stays in the original file and is exported from there unchanged.
export const KeptObject = Node.create({
  name: "keptObject",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    return { ref: { default: 0 }, label: { default: "Original content" } };
  },
  parseHTML() {
    return [
      {
        tag: "div[data-kept-object]",
        getAttrs: (el) => ({
          ref: Number(el.getAttribute("data-kept-object")) || 0,
          label: el.textContent || "Original content",
        }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      "div",
      {
        "data-kept-object": String(node.attrs.ref),
        class: "tiptap-kept-object",
      },
      ["span", {}, String(node.attrs.label)],
    ];
  },
  markdownTokenName: "keptObject",
  markdownTokenizer: {
    name: "keptObject",
    level: "block",
    start: (src) => src.indexOf("<!-- keep "),
    tokenize(src) {
      const match = src.match(
        /^<!-- keep (\d+)(?: ([^\n]*?))? -->[ \t]*(?:\n+|$)/,
      );
      return match
        ? { type: "keptObject", raw: match[0], ref: match[1], text: match[2] }
        : undefined;
    },
  },
  parseMarkdown: (token, helpers) =>
    helpers.createNode("keptObject", {
      ref: Number(token.ref),
      label: token.text || "Original content",
    }),
  renderMarkdown: (node) =>
    `<!-- keep ${node.attrs?.ref} ${String(node.attrs?.label ?? "").replace(/-->|\n/g, " ")} -->`,
});

// H₂O and x² as <sub> and <sup>, the usual Markdown spelling
function scriptMark(name: "subscript" | "superscript", tag: "sub" | "sup") {
  const pattern = new RegExp(`^<${tag}>([\\s\\S]*?)</${tag}>`, "i");
  return Mark.create({
    name,
    excludes: name === "subscript" ? "superscript" : "subscript",
    parseHTML: () => [{ tag }],
    renderHTML: ({ HTMLAttributes }) => [tag, HTMLAttributes, 0],
    markdownTokenName: name,
    markdownTokenizer: {
      name,
      level: "inline",
      start: (src) => src.toLowerCase().indexOf(`<${tag}>`),
      tokenize(src, _tokens, lexer) {
        const match = src.match(pattern);
        if (!match?.[1]) return undefined;
        return {
          type: name,
          raw: match[0],
          text: match[1],
          tokens: lexer.inlineTokens(match[1]),
        };
      },
    },
    parseMarkdown: (token, helpers) =>
      helpers.applyMark(name, helpers.parseInline(token.tokens ?? [])),
    renderMarkdown: (node, helpers) =>
      `<${tag}>${helpers.renderChildren(node)}</${tag}>`,
  });
}

// ---------- Tables ----------

const MERGE_LEFT = "{<}";
const MERGE_UP = "{^}";

type CellToken = { text: string; tokens: MarkdownToken[] };

type MarkdownHelpers = {
  parseInline: (tokens: MarkdownToken[]) => JSONContent[];
};

function gridFromToken(token: MarkdownToken) {
  const t = token as unknown as {
    header?: CellToken[];
    rows?: CellToken[][];
    align?: Array<string | null>;
  };
  const header = t.header ?? [];
  // Tables without a header row are written with an empty one
  const hasHeader = header.some((c) => c.text.trim() !== "");
  return {
    hasHeader,
    rows: hasHeader ? [header, ...(t.rows ?? [])] : (t.rows ?? []),
    align: t.align ?? [],
  };
}

function tableFromToken(
  token: MarkdownToken,
  widths: number[] | null,
  helpers: MarkdownHelpers,
): JSONContent {
  const { hasHeader, rows, align } = gridFromToken(token);
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const at = (r: number, c: number) => rows[r]?.[c]?.text.trim() ?? "";
  const content = rows.map((_, r) => {
    const cells: JSONContent[] = [];
    for (let c = 0; c < cols; c++) {
      const text = at(r, c);
      if ((text === MERGE_LEFT && c > 0) || (text === MERGE_UP && r > 0)) {
        continue;
      }
      let colspan = 1;
      while (c + colspan < cols && at(r, c + colspan) === MERGE_LEFT) {
        colspan += 1;
      }
      let rowspan = 1;
      while (r + rowspan < rows.length && at(r + rowspan, c) === MERGE_UP) {
        rowspan += 1;
      }
      const inline = helpers.parseInline(rows[r]?.[c]?.tokens ?? []);
      const colAlign = align[c];
      cells.push({
        type: hasHeader && r === 0 ? "tableHeader" : "tableCell",
        attrs: {
          colspan,
          rowspan,
          colwidth: widths ? widths.slice(c, c + colspan) : null,
        },
        content: splitAtBreaks(inline).map((nodes) => ({
          type: "paragraph",
          ...(colAlign && colAlign !== "left"
            ? { attrs: { textAlign: colAlign } }
            : {}),
          content: nodes,
        })),
      });
    }
    return { type: "tableRow", content: cells };
  });
  return { type: "table", content };
}

// <br> inside a cell separates paragraphs
function splitAtBreaks(inline: JSONContent[]): JSONContent[][] {
  const out: JSONContent[][] = [[]];
  for (const node of inline) {
    if (node.type === "hardBreak") out.push([]);
    else out[out.length - 1].push(node);
  }
  return out;
}

type GridCell = { text: string; align: string | null };

// Places cells on a full grid, with merge markers where a wider or taller cell covers
function renderTable(
  node: JSONContent,
  renderInline: (nodes: JSONContent[]) => string,
): string {
  const rows = node.content ?? [];
  if (!rows.length) return "";
  const grid: GridCell[][] = rows.map(() => []);
  const widths: number[] = [];
  rows.forEach((row, r) => {
    let c = 0;
    for (const cell of row.content ?? []) {
      while (grid[r][c]) c += 1;
      const colspan = Math.max(1, Number(cell.attrs?.colspan) || 1);
      const rowspan = Math.max(1, Number(cell.attrs?.rowspan) || 1);
      const colwidth = cell.attrs?.colwidth as number[] | null | undefined;
      const paragraphs = cell.content ?? [];
      const text = paragraphs
        .map((p) => (p.content?.length ? renderInline(p.content) : ""))
        .join("<br>")
        .replace(/[ \t]*\\?\n[ \t]*/g, "<br>")
        .replace(/\\.|\|/g, (m) => (m === "|" ? "\\|" : m))
        .replace(/\s+/g, " ")
        .trim();
      const align = (paragraphs[0]?.attrs?.textAlign as string) ?? null;
      for (let dr = 0; dr < rowspan && r + dr < rows.length; dr++) {
        for (let dc = 0; dc < colspan; dc++) {
          grid[r + dr][c + dc] = {
            text: dr === 0 && dc === 0 ? text : dc > 0 ? MERGE_LEFT : MERGE_UP,
            align,
          };
          if (dr === 0 && colwidth?.[dc]) widths[c + dc] = colwidth[dc];
        }
      }
      c += colspan;
    }
  });
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  const textRow = (r: GridCell[]) =>
    line(Array.from({ length: cols }, (_, c) => r[c]?.text ?? ""));
  const hasHeader =
    (rows[0].content ?? []).every((c) => c.type === "tableHeader") &&
    grid[0].some((c) => c?.text);
  const separator = Array.from({ length: cols }, (_, c) => {
    // A column is aligned when every cell of its own text is
    const own = grid
      .map((r) => r[c])
      .filter(
        (x) => x && x.text && x.text !== MERGE_LEFT && x.text !== MERGE_UP,
      );
    const align = own[0]?.align;
    const same = own.length > 0 && own.every((x) => x.align === align);
    if (same && align === "center") return ":---:";
    if (same && align === "right") return "---:";
    return "---";
  });
  const body = hasHeader ? grid.slice(1) : grid;
  const complete =
    widths.length === cols && Array.from(widths).every((w) => w > 0);
  return [
    ...(complete ? [`<!-- cols ${widths.map(Math.round).join(" ")} -->`] : []),
    hasHeader ? textRow(grid[0]) : line(Array(cols).fill("")),
    line(separator),
    ...body.map(textRow),
  ].join("\n");
}

const COLS_LINE = /^<!-- cols ([\d ]+) -->[ \t]*\n/;
const pipeTableTokenizer = Table.config.markdownTokenizer;

const DocTable = Table.extend({
  markdownTokenizer: {
    name: "table",
    level: "block",
    start(src) {
      const sized = src.indexOf("<!-- cols ");
      if (sized >= 0) return sized;
      const start = pipeTableTokenizer?.start;
      return typeof start === "function" ? start(src) : -1;
    },
    tokenize(src, tokens, lexer) {
      const cols = src.match(COLS_LINE);
      if (!cols) return pipeTableTokenizer?.tokenize(src, tokens, lexer);
      const rows = src
        .slice(cols[0].length)
        .match(/^(?:[ \t]*\|[^\n]*(?:\n|$))+/);
      const table = rows
        ? lexer.blockTokens(rows[0]).find((t) => t.type === "table")
        : undefined;
      if (!rows || !table) return undefined;
      return { ...table, raw: cols[0] + rows[0], widths: cols[1] };
    },
  },
  parseMarkdown(token, helpers) {
    const widths =
      typeof token.widths === "string"
        ? token.widths.trim().split(/\s+/).map(Number)
        : null;
    return tableFromToken(token, widths, helpers);
  },
  renderMarkdown(node, helpers) {
    return renderTable(node, (nodes) => helpers.renderChildren(nodes));
  },
}).configure({ resizable: true });

// {{field}} drawn as a labelled chip
export const TemplateFieldNode = Node.create({
  name: "templateField",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return { key: { default: "" } };
  },
  parseHTML() {
    return [
      {
        tag: "span[data-template-field]",
        getAttrs: (el) => ({ key: el.getAttribute("data-template-field") }),
      },
    ];
  },
  renderHTML({ node }) {
    return [
      "span",
      {
        "data-template-field": node.attrs.key,
        class: "tiptap-template-field",
      },
      fieldLabel(String(node.attrs.key)),
    ];
  },
  renderText: ({ node }) => `{{${node.attrs.key}}}`,
  // Typing {{name}} makes a field too
  addInputRules() {
    return [
      new InputRule({
        find: /\{\{\s*([\p{L}\p{N}_.-]{1,60})\s*\}\}$/u,
        handler: ({ state, range, match }) => {
          state.tr.replaceWith(
            range.from,
            range.to,
            this.type.create({ key: match[1] }),
          );
        },
      }),
    ];
  },
  markdownTokenName: "templateField",
  markdownTokenizer: {
    name: "templateField",
    level: "inline",
    start: (src) => src.indexOf("{{"),
    tokenize(src) {
      const match = src.match(/^\{\{\s*([\p{L}\p{N}_.\\-]+)\s*\}\}/u);
      return match
        ? {
            type: "templateField",
            raw: match[0],
            text: match[1].replace(/\\/g, ""),
          }
        : undefined;
    },
  },
  parseMarkdown: (token, helpers) =>
    helpers.createNode("templateField", { key: token.text }),
  renderMarkdown: (node) => `{{${node.attrs?.key}}}`,
});

export function fieldLabel(key: string): string {
  if (isContentTag(key)) return "Text of the assignment";
  return key
    .replace(/[._-]+/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

// Everything a document can hold. The editor adds its own interaction extensions on top.
export function documentExtensions(options?: {
  // The editor passes its own image node, with resize handles
  image?: AnyExtension;
  templateFields?: boolean;
  // Field chips with their own look
  field?: AnyExtension;
}): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: false,
      paragraph: false,
      link: { openOnClick: false },
    }),
    DocParagraph,
    DocHeading,
    TextAlign.configure({
      types: ["heading", "paragraph"],
      alignments: ["left", "center", "right", "justify"],
      defaultAlignment: null,
    }),
    scriptMark("subscript", "sub"),
    scriptMark("superscript", "sup"),
    DocTable,
    TableRow,
    TableHeader,
    TableCell,
    options?.image ?? DocImage,
    PageBreak,
    KeptObject,
    ...(options?.templateFields ? [options.field ?? TemplateFieldNode] : []),
  ];
}

// Tokenizers are added to a marked instance for good, so each schema gets its own
export function createMarked() {
  // Plain web addresses stay text: reading them as links would swallow escaped characters
  return new Marked({
    tokenizer: { url: () => undefined },
  }) as unknown as NonNullable<
    ConstructorParameters<typeof MarkdownManager>[0]
  >["marked"];
}

export function createMarkdownManager(options?: { templateFields?: boolean }) {
  return new MarkdownManager({
    marked: createMarked(),
    extensions: documentExtensions(options),
  });
}
