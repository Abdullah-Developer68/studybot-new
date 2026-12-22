import { strToU8, zipSync } from "fflate";
import { PAGE_NUMBER, PAPER, type ShellSetup, textLooks } from "./page-setup";

// Builds an empty Word file with a template's page setup. Built-in and hand-made templates have
// no file of their own, so this stands in for one and exports follow it like an uploaded one.

const W =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

const esc = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function runningRuns(text: string): string {
  const at = text.match(PAGE_NUMBER);
  const run = (t: string) =>
    t ? `<w:r><w:t xml:space="preserve">${esc(t)}</w:t></w:r>` : "";
  if (!at || at.index === undefined) return run(text);
  return `${run(text.slice(0, at.index))}<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>${run(text.slice(at.index + at[0].length))}`;
}

function runningPart(
  kind: "hdr" | "ftr",
  texts: [string, string, string],
  width: number,
) {
  const tab = "<w:r><w:tab/></w:r>";
  const style = kind === "hdr" ? "Header" : "Footer";
  return `${XML}<w:${kind} ${W}><w:p><w:pPr><w:pStyle w:val="${style}"/><w:tabs><w:tab w:val="center" w:pos="${Math.round(width / 2)}"/><w:tab w:val="right" w:pos="${width}"/></w:tabs></w:pPr>${runningRuns(texts[0])}${tab}${runningRuns(texts[1])}${tab}${runningRuns(texts[2])}</w:p></w:${kind}>`;
}

function stylesXml(setup: ShellSetup): string {
  const { font, fontSize, line, after } = setup;
  const looks = textLooks(setup);
  const name = esc(font);
  const half = Math.round(fontSize * 2);
  const fonts = `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}" w:eastAsia="${name}"/>`;
  const spacing = `w:line="${Math.round(line * 240)}" w:lineRule="auto"`;
  const heading = (level: 1 | 2 | 3, extra = "") => {
    const look = looks[`heading${level}`];
    const size = Math.round(look.size * 2);
    return `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="${look.before * 20}" w:after="${look.after * 20}"/><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:bCs/>${extra}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr></w:style>`;
  };
  const title = Math.round(looks.title.size * 2);
  return `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${fonts}<w:color w:val="000000"/><w:sz w:val="${half}"/><w:szCs w:val="${half}"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="${Math.round(after * 20)}" ${spacing}/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="${looks.title.after * 20}"/><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:bCs/><w:sz w:val="${title}"/><w:szCs w:val="${title}"/></w:rPr></w:style>${heading(1)}${heading(2)}${heading(3, "<w:i/><w:iCs/>")}<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720"/><w:contextualSpacing/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:ind w:left="720" w:right="720"/></w:pPr><w:rPr><w:i/><w:iCs/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:style></w:styles>`;
}

// A Word file holding only {{content}}, set up as asked
export function shellDocx(setup: ShellSetup): Uint8Array {
  const paper = PAPER[setup.paper];
  const [w, h] = [paper.width, paper.height].map((n) => Math.round(n * 20));
  const [top, right, bottom, left] = setup.margins.map((m) =>
    Math.round(m * 20),
  );
  const width = w - left - right;
  const parts: Record<string, string> = {};
  const rels: string[] = [
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ];
  const types: string[] = [];
  let refs = "";
  const add = (kind: "hdr" | "ftr", texts: [string, string, string]) => {
    if (!texts.some((t) => t.trim())) return;
    const word = kind === "hdr" ? "header" : "footer";
    const id = `rId${rels.length + 1}`;
    parts[`word/${word}1.xml`] = runningPart(kind, texts, width);
    rels.push(
      `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${word}" Target="${word}1.xml"/>`,
    );
    types.push(
      `<Override PartName="/word/${word}1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${word}+xml"/>`,
    );
    refs += `<w:${word}Reference w:type="default" r:id="${id}"/>`;
  };
  add("hdr", setup.header);
  add("ftr", setup.footer);
  const start =
    setup.startNumber && setup.startNumber !== 1
      ? `<w:pgNumType w:start="${setup.startNumber}"/>`
      : "";
  const first = setup.differentFirstPage ? "<w:titlePg/>" : "";
  const edge = (margin: number) => Math.min(708, Math.round(margin / 2));
  const files: Record<string, string> = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${types.join("")}</Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`,
    "word/styles.xml": stylesXml(setup),
    "word/document.xml": `${XML}<w:document ${W}><w:body><w:p><w:r><w:t>{{content}}</w:t></w:r></w:p><w:sectPr>${refs}<w:pgSz w:w="${w}" w:h="${h}"/><w:pgMar w:top="${top}" w:right="${right}" w:bottom="${bottom}" w:left="${left}" w:header="${edge(top)}" w:footer="${edge(bottom)}" w:gutter="0"/>${start}${first}</w:sectPr></w:body></w:document>`,
    ...parts,
  };
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])),
    { level: 6 },
  );
}
