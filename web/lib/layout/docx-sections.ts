import type { Element } from "@xmldom/xmldom";
import type { DocxSource } from "./docx-source";
import { W, children, serialize, setParagraphProp, wAttr } from "./ooxml";

// Sections of a Word file: parts with their own page size, margins, columns and headers.

type Section = {
  // Elements that belong to it, first and last
  from: number;
  to: number;
  // Null for the last one, whose setup ends the document body
  paragraph: Element | null;
  sect: Element | null;
  text: number;
  columns: number;
};

function sectOf(p: Element | undefined): Element | null {
  const pPr = p?.localName === "p" ? children(p, W, "pPr")[0] : undefined;
  return (pPr && children(pPr, W, "sectPr")[0]) ?? null;
}

function sectionsOf(source: DocxSource): Section[] {
  const { elements, units, body } = source;
  const out: Section[] = [];
  let from = 0;
  let text = 0;
  const close = (
    to: number,
    paragraph: Element | null,
    sect: Element | null,
  ) => {
    const cols = sect && children(sect, W, "cols")[0];
    out.push({
      from,
      to,
      paragraph,
      sect,
      text,
      columns: Number(cols && wAttr(cols, "num")) || 1,
    });
    from = to + 1;
    text = 0;
  };
  elements.forEach((element, i) => {
    for (const u of element.units) text += units[u].text.length;
    const p = element.nodes.at(-1);
    const sect = sectOf(p);
    if (sect) close(i, p!, sect);
  });
  close(elements.length - 1, null, children(body, W, "sectPr")[0] ?? null);
  return out;
}

const mostText = (sections: Section[]) =>
  sections.reduce((a, b) => (b.text > a.text ? b : a));

// Page setup of the section holding most of the text
export function mainSection(source: DocxSource): Element | null {
  return mostText(sectionsOf(source)).sect;
}

// Units before a body set in columns, such as a paper's title and authors
export function unitsBeforeColumns(source: DocxSource): number {
  const sections = sectionsOf(source);
  const main = mostText(sections);
  if (main.columns < 2 || !main.from) return 0;
  return source.elements
    .slice(0, main.from)
    .reduce((n, e) => n + e.units.length, 0);
}

// Gives everything after the cover one page setup: that of the section holding most text.
// Without this, a template's columns would vanish along with the text that carried them.
export function keepBodySection(source: DocxSource, coverUnits: number) {
  const { elements, owners, body } = source;
  let start = 0;
  for (let i = 0; i < coverUnits; i++) {
    start = Math.max(start, (owners[i]?.element ?? -1) + 1);
  }
  // A break right after the cover still belongs to it
  while (
    start < elements.length &&
    !elements[start].units.length &&
    coverUnits > 0
  ) {
    const { nodes } = elements[start];
    const ends = sectOf(nodes.at(-1));
    start += 1;
    if (!ends) continue;
    // New text is written before the parts that follow the cover, so the break moves up
    const last = elements.slice(0, start - 1).findLast((e) => e.units.length);
    const p = last?.nodes.at(-1);
    if (last && p?.localName === "p") {
      setParagraphProp(p, "sectPr", serialize(ends));
      elements[start - 1].nodes = [];
    } else if (last) {
      last.nodes = [...last.nodes, ...nodes];
      elements[start - 1].nodes = [];
    }
    break;
  }
  const sections = sectionsOf(source);
  const rest = sections.filter((s) => s.to >= start || !s.paragraph);
  const main = mostText(rest);
  if (main.sect) {
    const final = main.sect.cloneNode(true) as Element;
    const known = new Set<string>();
    const key = (el: Element) => `${el.localName}:${wAttr(el, "type")}`;
    const refs = (el: Element) => [
      ...children(el, W, "headerReference"),
      ...children(el, W, "footerReference"),
    ];
    for (const ref of refs(final)) known.add(key(ref));
    // A section without headers of its own shows those of the section before, so it needs
    // copies when that one goes
    for (const section of rest.slice(0, rest.indexOf(main)).reverse()) {
      for (const ref of section.sect ? refs(section.sect) : []) {
        if (known.has(key(ref))) continue;
        known.add(key(ref));
        final.insertBefore(ref.cloneNode(true), final.firstChild);
      }
    }
    for (const old of children(body, W, "sectPr")) body.removeChild(old);
    body.appendChild(final);
  }
  for (const element of elements.slice(start)) {
    const p = element.nodes.at(-1);
    const sect = sectOf(p);
    if (sect) sect.parentNode!.removeChild(sect);
    // Spacers and breaks of the text that is replaced
    if (!element.units.length) element.nodes = [];
  }
}
