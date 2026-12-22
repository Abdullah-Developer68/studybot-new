import type { Document } from "@xmldom/xmldom";
import { strToU8, zipSync } from "fflate";
import type { TextLook, UnitLook } from "@/types/layout";
import {
  type Ctx,
  type ImageData,
  type ImageMap,
  type Run,
  changedRunProps,
  createWriter,
  imageSize,
  imageXml,
  linkXml,
  runXml,
  runsFromInline,
  tableRows,
} from "./docx-writer";
import {
  DocumentRels,
  GAP_STYLE,
  W,
  children,
  esc,
  fragment,
  parseXml,
  serialize,
  setParagraphProp,
  writePart,
  type Pkg,
} from "./ooxml";
import type { PdfSource, RunningLine } from "./pdf-source";
import { type Unit, matchUnits } from "./units";

// Writes a PDF as a Word file with the same page size, margins, fonts, line heights, gaps,
// lists, tables and pictures. It is used when a PDF is downloaded as Word, and when a PDF is
// a template.

const twips = (points: number) => Math.round(points * 20);

function lookProps(look: TextLook, bold: boolean): string {
  const parts = [
    look.font
      ? `<w:rFonts w:ascii="${esc(look.font)}" w:hAnsi="${esc(look.font)}" w:cs="${esc(look.font)}"/>`
      : "",
    bold ? "<w:b/><w:bCs/>" : "",
    look.color && look.color !== "#000000"
      ? `<w:color w:val="${look.color.slice(1).toUpperCase()}"/>`
      : "",
    look.size
      ? `<w:sz w:val="${Math.round(look.size * 2)}"/><w:szCs w:val="${Math.round(look.size * 2)}"/>`
      : "",
  ].join("");
  return `<w:rPr>${parts}</w:rPr>`;
}

// Runs of a paragraph, cut wherever the text changes its look
function textXml(
  unit: { runs: Run[]; bold: boolean },
  look: UnitLook,
  ctx: Ctx,
): string {
  let at = 0;
  let out = "";
  for (const run of unit.runs) {
    const cuts = new Set([0, run.text.length]);
    for (const r of look.runs ?? []) {
      for (const p of [r.from - at, r.to - at]) {
        if (p > 0 && p < run.text.length) cuts.add(p);
      }
    }
    const points = [...cuts].sort((a, b) => a - b);
    let inner = "";
    const write = (text: string, own: TextLook) => {
      const base = parseXml(
        lookProps({ ...look, ...own }, unit.bold).replace(
          "<w:rPr>",
          `<w:rPr xmlns:w="${W}">`,
        ),
      ).documentElement!;
      // Lowered and raised text is already small in the PDF
      const props = changedRunProps(base, {}, run);
      inner += runXml({ text, lineBreak: run.lineBreak }, null).replace(
        "<w:r>",
        `<w:r>${props}`,
      );
    };
    if (run.lineBreak) write("", {});
    points.slice(1).forEach((end, i) => {
      const from = points[i];
      const own = look.runs?.find(
        (r) => r.from <= at + from && r.to >= at + end,
      );
      write(run.text.slice(from, end), {
        ...(own?.font && { font: own.font }),
        ...(own?.size && { size: own.size }),
        ...(own?.color && { color: own.color }),
      });
    });
    at += run.lineBreak ? 1 : run.text.length;
    out += run.link ? linkXml(run.link, inner, ctx.rels) : inner;
  }
  return out;
}

function headLines(lines: RunningLine[], left: number): string {
  return lines
    .map((line, i) => {
      const [first] = line.parts;
      const tabs = line.parts
        .slice(1)
        .map((p) => `<w:tab w:val="left" w:pos="${twips(p.x - left)}"/>`)
        .join("");
      const pitch = Math.max(
        line.bottom - line.top,
        i + 1 < lines.length ? lines[i + 1].baseline - line.baseline : 0,
      );
      const runs = line.parts
        .map((p, k) => {
          const props = lookProps(p, !!p.bold).replace(
            "</w:rPr>",
            `${p.italic ? "<w:i/>" : ""}</w:rPr>`,
          );
          const tab = k ? `<w:r>${props}<w:tab/></w:r>` : "";
          const text = (value: string) =>
            value
              ? `<w:r>${props}<w:t xml:space="preserve">${esc(value)}</w:t></w:r>`
              : "";
          const number = p.pageNumber ? p.text.match(/\d+/) : null;
          if (!number) return tab + text(p.text);
          const at = number.index ?? 0;
          return `${tab}${text(p.text.slice(0, at))}<w:fldSimple w:instr=" PAGE "><w:r>${props}<w:t>${number[0]}</w:t></w:r></w:fldSimple>${text(p.text.slice(at + number[0].length))}`;
        })
        .join("");
      return `<w:p><w:pPr>${tabs ? `<w:tabs>${tabs}</w:tabs>` : ""}<w:spacing w:before="0" w:after="0" w:line="${twips(pitch)}" w:lineRule="exact"/><w:ind w:left="${twips(first.x - left)}"/></w:pPr>${runs}</w:p>`;
    })
    .join("");
}

function pictureOf(bytes: Buffer): ImageData | null {
  const data = new Uint8Array(bytes);
  const ext =
    data[0] === 0x89
      ? "png"
      : data[0] === 0xff
        ? "jpeg"
        : data[0] === 0x47
          ? "gif"
          : null;
  if (!ext) return null;
  const [width, height] = imageSize(data, ext) ?? [600, 400];
  return { bytes: data, ext, width, height };
}

function tableNode(
  unit: Unit,
  look: UnitLook,
  heights: number[],
  // Space above the text in a cell
  pad: number,
  ctx: Ctx,
): string {
  const rows = tableRows(unit.node);
  const cols = Math.max(
    1,
    ...rows.map((r) => r.cells.reduce((n, c) => n + c.colspan, 0)),
  );
  const widths: number[] = [];
  for (const row of unit.node.content ?? []) {
    let c = 0;
    for (const cell of row.content ?? []) {
      const own = (cell.attrs?.colwidth as number[] | null) ?? [];
      own.forEach((w, i) => (widths[c + i] ??= w * 15));
      c += Number(cell.attrs?.colspan) || 1;
    }
  }
  for (let c = 0; c < cols; c++) widths[c] ??= 1200;
  const ruled = look.border && look.border !== "none";
  const line = (side: string) =>
    ruled
      ? `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${look.border!.slice(1).toUpperCase()}"/>`
      : `<w:${side} w:val="nil"/>`;
  const borders = ["top", "left", "bottom", "right", "insideH", "insideV"]
    .map(line)
    .join("");
  let covered: number[] = [];
  const body = rows
    .map((row, r) => {
      let c = 0;
      let k = 0;
      let cells = "";
      const next: number[] = [];
      while (c < cols) {
        const merged = covered[c] > 0;
        const cell = merged ? null : row.cells[k++];
        const span = cell?.colspan ?? 1;
        const width = widths.slice(c, c + span).reduce((a, b) => a + b, 0);
        const own = cell ? look.cells?.[r]?.[k - 1] : undefined;
        const rowspan = cell?.rowspan ?? 1;
        for (let i = 0; i < span; i++) {
          next[c + i] = merged ? covered[c] - 1 : rowspan - 1;
        }
        const merge = merged
          ? "<w:vMerge/>"
          : rowspan > 1
            ? `<w:vMerge w:val="restart"/>`
            : "";
        const fill = own?.fill
          ? `<w:shd w:val="clear" w:color="auto" w:fill="${own.fill.slice(1).toUpperCase()}"/>`
          : "";
        const paragraphs = cell?.paragraphs.length
          ? cell.paragraphs
          : [{ runs: [], align: undefined }];
        cells += `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}${merge}${fill}</w:tcPr>${paragraphs
          .map((p, i) => {
            const above = i ? 0 : pad;
            const jc = p.align
              ? `<w:jc w:val="${p.align === "justify" ? "both" : p.align}"/>`
              : "";
            return `<w:p><w:pPr><w:spacing w:before="${twips(above)}" w:after="0" w:line="240" w:lineRule="auto"/>${jc}</w:pPr>${textXml({ runs: p.runs, bold: row.header }, own ?? {}, ctx)}</w:p>`;
          })
          .join("")}</w:tc>`;
        c += span;
      }
      covered = next;
      const height = heights[r]
        ? `<w:trPr><w:cantSplit/><w:trHeight w:val="${twips(heights[r])}" w:hRule="atLeast"/>${row.header ? "<w:tblHeader/>" : ""}</w:trPr>`
        : `<w:trPr><w:cantSplit/>${row.header ? "<w:tblHeader/>" : ""}</w:trPr>`;
      return `<w:tr>${height}${cells}</w:tr>`;
    })
    .join("");
  const total = widths.reduce((a, b) => a + b, 0);
  // Word measures the indent to the cell's text, which stands 5.4pt inside the border
  const indent = twips((look.left ?? 0) + 5.4);
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblInd w:w="${indent}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${body}</w:tbl>`;
}

// Heights of the table's rows, shared evenly around their texts
function rowHeights(unit: Unit, source: PdfSource, index: number): number[] {
  const region = source.regions[index];
  const rows = unit.node.content?.length ?? 0;
  if (!region || !rows) return [];
  const tops: number[] = [];
  let k = 0;
  for (const row of unit.node.content ?? []) {
    const texts = (row.content ?? []).filter((c) =>
      c.content?.some((p) => p.content?.length),
    ).length;
    const lines = region.lines.slice(k, k + texts);
    k += texts;
    tops.push(lines.length ? Math.min(...lines.map((l) => l.top)) : Number.NaN);
  }
  const pad = Math.max(0, tops[0] - region.y0) || 0;
  return tops.map((t, r) => {
    const start = r === 0 ? region.y0 : t - pad;
    const end = r + 1 < rows ? tops[r + 1] - pad : region.y1;
    return Number.isFinite(end - start) ? Math.max(6, end - start) : 0;
  });
}

function cellPad(source: PdfSource, index: number): number {
  const region = source.regions[index];
  if (!region?.lines.length) return 0;
  return Math.max(
    0,
    Math.min(...region.lines.map((l) => l.top)) - region.y0 - 0.6,
  );
}

const KNOWN_LISTS: Record<string, string> = {
  "": "decimal",
  a: "lowerLetter",
  A: "upperLetter",
  i: "lowerRoman",
  I: "upperRoman",
};

export type BuiltDocx = {
  bytes: Uint8Array;
  // Part path of each picture -> its address in the document
  images: Record<string, string>;
};

// `shifts` corrects gaps after measuring how the file really comes out
function build(
  source: PdfSource,
  imageAddress: (key: string) => string | null,
  shifts: number[],
  breaks: boolean[],
): BuiltDocx {
  const { area, pages, units, looks } = source;
  const page = pages[0];
  const pkg: Pkg = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    ),
  };
  const rels = new DocumentRels(null);
  const REL =
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const document: Document = parseXml(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}"><w:body/></w:document>`,
  );
  const body = children(document.documentElement!, W, "body")[0];
  const left = area.x0;
  const headTop = source.headers[0]?.top ?? 36;
  const footBottom = source.footers.at(-1)?.bottom ?? page.height - 36;
  const top = Math.max(0, area.y0 - 2);
  const lowest = Math.max(
    ...source.regions.map((r) => r?.y1 ?? 0),
    page.height * 0.8,
  );
  const footTop = source.footers[0]?.top ?? page.height - 30;
  const bottom = Math.max(18, page.height - Math.min(footTop - 4, lowest + 8));

  const refs = [
    source.headers.length
      ? `<w:headerReference w:type="default" r:id="${rels.add(`${REL}/header`, "header1.xml")}"/>`
      : "",
    source.footers.length
      ? `<w:footerReference w:type="default" r:id="${rels.add(`${REL}/footer`, "footer1.xml")}"/>`
      : "",
  ].join("");
  const setup = (columns: string, continuous: boolean, first: boolean) =>
    `<w:sectPr xmlns:r="${REL}">${first ? refs : ""}${continuous ? `<w:type w:val="continuous"/>` : ""}<w:pgSz w:w="${twips(page.width)}" w:h="${twips(page.height)}"${page.width > page.height ? ` w:orient="landscape"` : ""}/><w:pgMar w:top="${twips(top)}" w:right="${twips(page.width - area.x1)}" w:bottom="${twips(bottom)}" w:left="${twips(left)}" w:header="${twips(headTop)}" w:footer="${twips(Math.max(0, page.height - footBottom))}" w:gutter="0"/>${columns}</w:sectPr>`;

  const main = source.units
    .map((u, i) => ({ u, look: looks[i] }))
    .filter(({ u }) => u.kind === "paragraph" && u.text.length > 60)[0]?.look;
  const heading = (level: number) => {
    const i = units.findIndex((u) => u.kind === "heading" && u.level === level);
    return i >= 0 ? looks[i] : { size: [18, 14, 12][level - 1] };
  };
  pkg["word/styles.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault>${lookProps({ font: main?.font ?? "Times New Roman", size: main?.size ?? 11 }, false)}</w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[
      1, 2, 3,
    ]
      .map(
        (n) =>
          `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${n - 1}"/></w:pPr>${lookProps(heading(n), true)}</w:style>`,
      )
      .join(
        "",
      )}<w:style w:type="paragraph" w:styleId="${GAP_STYLE}"><w:name w:val="Layout Gap"/><w:basedOn w:val="Normal"/></w:style></w:styles>`,
  );
  rels.add(`${REL}/styles`, "styles.xml");
  const types = parseXml(new TextDecoder().decode(pkg["[Content_Types].xml"]));
  const override = types.createElementNS(
    "http://schemas.openxmlformats.org/package/2006/content-types",
    "Override",
  );
  override.setAttribute("PartName", "/word/styles.xml");
  override.setAttribute(
    "ContentType",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml",
  );
  types.documentElement!.appendChild(override);
  writePart(pkg, "[Content_Types].xml", serialize(types));
  const part = (name: string, tag: string, lines: RunningLine[]) => {
    pkg[`word/${name}`] = strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${tag} xmlns:w="${W}">${headLines(lines, left) || "<w:p/>"}</w:${tag}>`,
    );
  };
  part("header1.xml", "hdr", source.headers);
  part("footer1.xml", "ftr", source.footers);

  // One list definition per list, with the indents measured on the page
  const lists = new Map<string, { id: number; xml: string }>();
  const listOf = (unit: Unit, look: UnitLook) => {
    const key = `${unit.listId}`;
    const found = lists.get(key);
    if (found) return found.id;
    const id = lists.size + 1;
    const label = look.label ?? "";
    const core = label.replace(/^(\W*)[A-Za-z0-9]+(\W*)$/, "$1%N$2");
    const text = unit.ordered
      ? (core.includes("%N") ? core : "%N.").replace("%N", `%${unit.level + 1}`)
      : label || "\u2022";
    const format = unit.ordered ? KNOWN_LISTS[unit.listStyle] : "bullet";
    lists.set(key, {
      id,
      xml: `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/>${Array.from({ length: unit.level + 1 }, (_, l) => `<w:lvl w:ilvl="${l}"><w:start w:val="${l === unit.level ? unit.listStart : 1}"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${esc(l === unit.level ? text : `%${l + 1}.`)}"/><w:lvlJc w:val="left"/></w:lvl>`).join("")}</w:abstractNum>`,
    });
    return id;
  };

  const map: ImageMap = new Map();
  for (const [key, bytes] of source.pictures) {
    const data = pictureOf(bytes);
    if (data) map.set(imageAddress(key) ?? key, data);
  }
  body.appendChild(fragment(setup("", false, true), document)[0]);
  pkg["word/document.xml"] = strToU8(serialize(document));
  pkg["word/numbering.xml"] = strToU8(`<w:numbering xmlns:w="${W}"/>`);
  rels.add(`${REL}/numbering`, "numbering.xml");
  const ctx = createWriter({
    pkg,
    document,
    rels,
    sectPr: children(body, W, "sectPr")[0],
    images: map,
  });

  const images: Record<string, string> = {};
  const paragraph = (index: number): string => {
    const unit = units[index];
    const look = looks[index];
    const before = Math.max(0, (look.before ?? 0) + (shifts[index] ?? 0));
    const pageBreak = breaks[index] ? "<w:pageBreakBefore/>" : "";
    if (unit.kind === "image") {
      const src = String(unit.node.attrs?.src ?? "");
      const known = new Set(Object.keys(pkg));
      const xml = imageXml(
        {
          kind: "image",
          src,
          alt: "",
          width: Number(unit.node.attrs?.width) || null,
          align: unit.node.attrs?.align ?? "center",
        },
        ctx,
      );
      const media = Object.keys(pkg).find((k) => !known.has(k));
      if (media) images[media] = src;
      if (!xml) return "";
      const [p] = fragment(xml, document);
      setParagraphProp(
        p,
        "spacing",
        `<w:spacing w:before="${twips(before)}" w:after="0" w:line="240" w:lineRule="auto"/>`,
      );
      setParagraphProp(p, "keepNext", null);
      if (look.left) {
        setParagraphProp(p, "ind", `<w:ind w:left="${twips(look.left)}"/>`);
      }
      if (pageBreak) setParagraphProp(p, "pageBreakBefore", pageBreak);
      return serialize(p);
    }
    if (unit.kind === "table") {
      // Word has no gap before a table, so an empty line of that height makes it
      const gap = Math.max(1, before);
      return `<w:p><w:pPr><w:pStyle w:val="${GAP_STYLE}"/>${pageBreak}<w:spacing w:before="0" w:after="0" w:line="${twips(gap)}" w:lineRule="exact"/></w:pPr></w:p>${tableNode(unit, look, rowHeights(unit, source, index), cellPad(source, index), ctx)}`;
    }
    const isHeading = unit.kind === "heading";
    const hanging = look.firstLine && look.firstLine < 0 ? -look.firstLine : 0;
    const indent = [
      `w:left="${twips(look.left ?? 0)}"`,
      look.right ? `w:right="${twips(look.right)}"` : "",
      hanging
        ? `w:hanging="${twips(hanging)}"`
        : look.firstLine
          ? `w:firstLine="${twips(look.firstLine)}"`
          : "",
    ].join(" ");
    const jc =
      look.align && look.align !== "left"
        ? `<w:jc w:val="${look.align === "justify" ? "both" : look.align}"/>`
        : "";
    const list =
      unit.kind === "listItem"
        ? `<w:numPr><w:ilvl w:val="${unit.level}"/><w:numId w:val="${listOf(unit, look)}"/></w:numPr>`
        : "";
    const tabs = hanging
      ? `<w:tabs><w:tab w:val="left" w:pos="${twips(look.left ?? 0)}"/></w:tabs>`
      : "";
    return `<w:p><w:pPr>${isHeading ? `<w:pStyle w:val="Heading${unit.level}"/>` : ""}${pageBreak}<w:widowControl w:val="0"/>${list}${tabs}<w:spacing w:before="${twips(before)}" w:after="0" w:line="${twips(look.linePoints ?? (look.size ?? 11) * 1.2)}" w:lineRule="exact"/><w:ind ${indent}/>${jc}</w:pPr>${textXml({ runs: runsFromInline(unit.node.content), bold: isHeading && !!look.bold }, look, ctx)}</w:p>`;
  };

  const out: string[] = [];
  const columnBreak = `<w:r><w:br w:type="column"/></w:r>`;
  // Ends the text so far as a section of its own, so its columns differ from what follows
  let openColumns = "";
  let sections = 0;
  const closeSection = (columns: string) => {
    const xml = setup(columns, sections > 0 && !startsPage, sections === 0);
    sections += 1;
    startsPage = false;
    const last = out.at(-1);
    if (
      last?.endsWith("</w:p>") &&
      !last.includes("<w:sectPr") &&
      last.includes("<w:pPr>")
    ) {
      const at = last.lastIndexOf("<w:pPr>");
      const end = last.indexOf("</w:pPr>", at);
      out[out.length - 1] = `${last.slice(0, end)}${xml}${last.slice(end)}`;
    } else {
      out.push(
        `<w:p><w:pPr><w:pStyle w:val="${GAP_STYLE}"/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${xml}</w:pPr></w:p>`,
      );
    }
  };
  let startsPage = false;
  for (const p of pages) {
    for (const band of p.bands) {
      const many = band.columns.length > 1;
      if (many !== !!openColumns || many) {
        if (out.length) closeSection(openColumns);
        openColumns = "";
      }
      if (many) {
        const cols = band.columns;
        const right = Math.max(area.x1, cols.at(-1)!.x1);
        openColumns = `<w:cols w:num="${cols.length}" w:equalWidth="0">${cols
          .map((c, i) => {
            const from = i ? c.x0 : left;
            const to = i + 1 < cols.length ? c.x1 : right;
            const space = i + 1 < cols.length ? cols[i + 1].x0 - c.x1 : 0;
            return `<w:col w:w="${twips(to - from)}" w:space="${twips(space)}"/>`;
          })
          .join("")}</w:cols>`;
      }
      band.columns.forEach((column, c) => {
        column.units.forEach((index, k) => {
          const xml = paragraph(index);
          if (!xml) return;
          out.push(
            c && !k ? xml.replace("</w:pPr>", `</w:pPr>${columnBreak}`) : xml,
          );
        });
      });
    }
  }
  const last = children(body, W, "sectPr")[0];
  if (openColumns) {
    closeSection(openColumns);
    openColumns = "";
  }
  body.removeChild(last);
  // Word files need a paragraph at the very end
  if (!out.length || out.at(-1)!.endsWith("</w:tbl>")) {
    out.push(
      `<w:p><w:pPr><w:pStyle w:val="${GAP_STYLE}"/><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`,
    );
  }
  for (const node of fragment(out.join(""), document)) body.appendChild(node);
  body.appendChild(
    fragment(setup(openColumns, sections > 0, sections === 0), document)[0],
  );

  pkg["word/numbering.xml"] = strToU8(
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}">${[...lists.values()].map((l) => l.xml).join("")}${[...lists.values()].map((l) => `<w:num w:numId="${l.id}"><w:abstractNumId w:val="${l.id}"/></w:num>`).join("")}</w:numbering>`,
  );
  writePart(pkg, "word/document.xml", serialize(document));
  writePart(pkg, "word/_rels/document.xml.rels", serialize(rels.doc));
  return { bytes: zipSync(pkg, { level: 6 }), images };
}

// Builds the Word file, then prints it and corrects the gaps until every paragraph stands
// where it does in the PDF. Without a printer (LibreOffice) the first version is used.
export async function pdfToDocx(
  source: PdfSource,
  imageAddress: (key: string) => string | null,
  print: (docx: Uint8Array) => Promise<Uint8Array | null>,
  read: (pdf: Uint8Array) => Promise<PdfSource>,
): Promise<BuiltDocx> {
  const count = source.units.length;
  const shifts: number[] = Array(count).fill(0);
  const breaks = source.looks.map((l) => !!l.pageBreak);
  let best = build(source, imageAddress, shifts, breaks);
  for (let round = 0; round < 2; round++) {
    const printed = await print(best.bytes);
    if (!printed) return best;
    const result = await read(printed);
    const matches = matchUnits(result.units, source.units);
    let worst = 0;
    let previous = 0;
    let page = 0;
    source.units.forEach((_, i) => {
      const want = source.regions[i];
      const match = matches[i];
      const got = match ? result.regions[match.source] : null;
      if (!want || !got) return;
      if (want.page !== page) {
        page = want.page;
        previous = 0;
      }
      if (got.page !== want.page) return;
      const y = (r: NonNullable<typeof want>) => r.lines[0]?.baseline ?? r.y0;
      const off = y(want) - y(got);
      shifts[i] += off - previous;
      previous = off;
      worst = Math.max(worst, Math.abs(off));
    });
    if (worst < 0.4) return best;
    best = build(source, imageAddress, shifts, breaks);
  }
  return best;
}
