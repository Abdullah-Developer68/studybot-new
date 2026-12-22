import type { PageStyle, StyledKind, TextLook, UnitLook } from "@/types/layout";

// Turns the measured look of a page into CSS, so the editor shows what the export will.

type FontInfo = {
  // Stand-in loaded by the app, and the kind of font to fall back to
  stack: string;
  // Height of a single-spaced line, as a share of the text size
  line: number;
};

const FONTS: Array<[RegExp, FontInfo]> = [
  [
    /^times|^liberation serif|^tinos/i,
    { stack: "var(--font-tinos), serif", line: 1.149 },
  ],
  [
    /^arial|^helvetica|^liberation sans|^arimo/i,
    { stack: "var(--font-arimo), sans-serif", line: 1.149 },
  ],
  [
    /^calibri|^carlito/i,
    { stack: "var(--font-carlito), sans-serif", line: 1.221 },
  ],
  [/^cambria|^caladea/i, { stack: "var(--font-caladea), serif", line: 1.172 }],
  [/^georgia|^gelasio/i, { stack: "var(--font-gelasio), serif", line: 1.136 }],
  [
    /^courier|^liberation mono|^cousine/i,
    { stack: "var(--font-cousine), monospace", line: 1.133 },
  ],
  [/^source serif/i, { stack: "var(--font-source-serif), serif", line: 1.255 }],
  [/^geist/i, { stack: "var(--font-geist-sans), sans-serif", line: 1.3 }],
];

function fontInfo(font: string | undefined): FontInfo {
  const known = FONTS.find(([pattern]) => pattern.test(font ?? ""));
  if (known) return known[1];
  const serif = /serif|roman|garamond|palatino|baskerville|book/i.test(
    font ?? "",
  );
  return serif && !/sans/i.test(font ?? "")
    ? { stack: "var(--font-tinos), serif", line: 1.17 }
    : { stack: "var(--font-arimo), sans-serif", line: 1.17 };
}

// Names come from uploaded files, so nothing but plain names and colours is let through
const safeName = (name: string) =>
  name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim();
const safeColor = (color: string) =>
  /^#[0-9a-f]{3,8}$/i.test(color) ? color : "";
const pt = (n: number) => `${Math.round(n * 100) / 100}pt`;

type Css = Array<[string, string | undefined | false]>;

const join = (css: Css) =>
  css
    .filter((entry): entry is [string, string] => !!entry[1])
    .map(([name, value]) => `${name}:${value}`)
    .join(";");

export function textCss(look: TextLook): string {
  const color = look.color && safeColor(look.color);
  const highlight = look.highlight && safeColor(look.highlight);
  return join([
    [
      "font-family",
      look.font && `"${safeName(look.font)}", ${fontInfo(look.font).stack}`,
    ],
    ["font-size", look.size ? pt(look.size) : undefined],
    ["color", color],
    ["background-color", highlight],
    [
      "font-weight",
      look.bold === undefined ? undefined : look.bold ? "700" : "400",
    ],
    [
      "font-style",
      look.italic === undefined ? undefined : look.italic ? "italic" : "normal",
    ],
    ["text-transform", look.caps && "uppercase"],
  ]);
}

// Gaps between paragraphs add up in Word, while CSS margins would melt into one
export function unitCss(
  look: UnitLook,
  options?: { indent?: boolean },
): string {
  const fill = look.fill && safeColor(look.fill);
  const indent = options?.indent ?? true;
  return [
    textCss(look),
    join([
      ["text-align", look.align],
      ["padding-top", pt(look.before ?? 0)],
      ["margin", "0"],
      ["margin-bottom", pt(look.after ?? 0)],
      [
        "line-height",
        look.linePoints
          ? pt(look.linePoints)
          : look.line
            ? String(
                Math.round(look.line * fontInfo(look.font).line * 1000) / 1000,
              )
            : undefined,
      ],
      ["padding-left", indent && pt(Math.max(0, look.left ?? 0))],
      ["padding-right", indent && pt(Math.max(0, look.right ?? 0))],
      ["text-indent", indent ? pt(look.firstLine ?? 0) : "0"],
      ["background-color", fill],
    ]),
  ]
    .filter(Boolean)
    .join(";");
}

const TARGET: Record<StyledKind, string> = {
  paragraph: "p",
  heading1: "h1",
  heading2: "h2",
  heading3: "h3",
  listItem: "li > p",
  quote: "blockquote p",
};

// Style sheet for one page, limited to the element with this class
export function pageCss(scope: string, { page, looks }: PageStyle): string {
  const root = `.${scope}`;
  const text = `${root} .studybot-tiptap`;
  const narrow = (side: number) => `min(${pt(side)}, 7vw)`;
  const { listItem, paragraph } = looks;
  const indent = Math.max(12, listItem.left ?? 36);
  const rules = (Object.keys(TARGET) as StyledKind[]).map(
    (kind) =>
      `${text} ${TARGET[kind]}{${unitCss(looks[kind], { indent: kind !== "listItem" })}}`,
  );
  return [
    `${root}{width:${pt(page.width)};min-height:${pt(page.height)};padding:${pt(page.top)} ${narrow(page.right)} ${pt(page.bottom)} ${narrow(page.left)}}`,
    ...rules,
    `${root}{--list-indent:${pt(indent)};--inner-indent:${pt(Math.min(36, indent))}}`,
    `${text} :is(ul,ol){margin:0;padding-left:var(--list-indent)}`,
    `${text} li :is(ul,ol){padding-left:var(--inner-indent)}`,
    `${text} li{${textCss(listItem)}}`,
    ...(listItem.tight
      ? [`${text} li:not(:last-child) > p{margin-bottom:0}`]
      : []),
    `${text} :is(td,th) p{${unitCss({ ...paragraph, line: 1.15, linePoints: undefined, before: 0, after: 0, firstLine: 0, left: 0, right: 0, align: undefined })}}`,
    `${text} th p{font-weight:700}`,
  ].join("\n");
}

// Header and footer are kept as one line with tabs between their left, middle and right part
export function runningParts(line: string | undefined): string[] {
  return line?.trim() ? line.split("\t").slice(0, 3) : [];
}
