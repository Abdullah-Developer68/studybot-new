import type { Element } from "@xmldom/xmldom";
import type { DocxSource, SourceElement, Token } from "./docx-source";
import {
  type Ctx,
  type Run,
  blockFromUnit,
  blockXml,
  changedRunProps,
  linkXml,
  runXml,
  runsFromInline,
  takeBreak,
  takeFloating,
} from "./docx-writer";
import { W, children, fragment, setParagraphProp, wAttr } from "./ooxml";
import type { Unit } from "./units";

// New text copies the look of similar text that is already in the file: a new heading looks
// like the file's other headings of that level, a new list item like its other list items.

type Donor = {
  source: number;
  unit: Unit;
  p: Element;
  // Formatting of the run holding most of the text, and the editor marks it stands for
  rPr: Element | null;
  marks: Partial<Run>;
  bodyLook: boolean;
};

function mainRun(tokens: Token[]): Element | null {
  const counts = new Map<Element, number>();
  for (const t of tokens) {
    if (t.run && !t.node && t.text.trim()) {
      counts.set(t.run, (counts.get(t.run) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Editor marks that cover most of a unit's text
function mainMarks(unit: Unit): Partial<Run> {
  const runs = runsFromInline(unit.node.content);
  const total = runs.reduce((n, r) => n + r.text.length, 0);
  const out: Partial<Run> = {};
  for (const key of ["bold", "italic", "underline", "strike"] as const) {
    const marked = runs
      .filter((r) => r[key])
      .reduce((n, r) => n + r.text.length, 0);
    if (marked > total / 2) out[key] = true;
  }
  return out;
}

export class Donors {
  private donors: Donor[] = [];
  private source: DocxSource;
  private ctx: Ctx;

  constructor(
    source: DocxSource,
    ctx: Ctx,
    // Limits which parts of the file may lend their look
    usable: (element: number) => boolean = () => true,
  ) {
    this.source = source;
    this.ctx = ctx;
    const body = this.bodyKey(usable);
    source.units.forEach((unit, i) => {
      const owner = source.owners[i];
      if (owner?.role.type !== "text" || !unit.text.trim()) return;
      if (!usable(owner.element)) return;
      const element: SourceElement = source.elements[owner.element];
      if (element.kind !== "paragraph" || unit.kind === "keptObject") return;
      const run = mainRun(element.tokens);
      this.donors.push({
        source: i,
        unit,
        p: element.nodes[0],
        rPr: run ? (children(run, W, "rPr")[0] ?? null) : null,
        marks: mainMarks(unit),
        bodyLook: unit.kind === "paragraph" && this.lookKey(i) === body,
      });
    });
    // Text written without a donor still follows the body text
    const main = this.donors.find((d) => d.bodyLook);
    if (main) {
      const pPr = children(main.p, W, "pPr")[0];
      const style = pPr && children(pPr, W, "pStyle")[0];
      ctx.bodyStyleId ??= style ? wAttr(style, "val") : null;
      ctx.bodyRunProps ??= main.rPr;
    }
  }

  private lookKey(i: number): string {
    const { font, size, color, line, linePoints, align } = this.source.looks[i];
    return JSON.stringify([font, size, color, line, linePoints, align]);
  }

  // The look most of the text has
  private bodyKey(usable: (element: number) => boolean): string {
    const counts = new Map<string, number>();
    this.source.units.forEach((u, i) => {
      const owner = this.source.owners[i];
      if (u.kind !== "paragraph" || !owner || !usable(owner.element)) return;
      const key = this.lookKey(i);
      counts.set(key, (counts.get(key) ?? 0) + u.text.length);
    });
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }

  private pick(unit: Unit, near: number): Donor | null {
    const same = this.donors.filter(
      (d) =>
        d.unit.kind === unit.kind &&
        d.unit.level === unit.level &&
        d.unit.ordered === unit.ordered &&
        d.unit.listStyle === unit.listStyle,
    );
    if (!same.length) return null;
    const align = (u: Unit) => u.node.attrs?.textAlign ?? "left";
    const pool = [
      same.filter((d) => d.bodyLook && align(d.unit) === align(unit)),
      same.filter((d) => d.bodyLook && align(unit) === "left"),
      same.filter((d) => align(d.unit) === align(unit)),
      same,
    ].find((list) => list.length)!;
    // One heading with a large gap above it, such as the first of a paper, sets no example
    const gap = (d: Donor) => this.source.looks[d.source].before ?? 0;
    const gaps = pool.map(gap).sort((a, b) => a - b);
    const usual = gaps[Math.floor((gaps.length - 1) / 2)];
    const typical = pool.filter((d) => gap(d) <= usual * 2 + 6);
    return typical.reduce((best, d) =>
      Math.abs(d.source - near) < Math.abs(best.source - near) ? d : best,
    );
  }

  // Writes a unit that isn't in the file. `near` is the original unit it stands closest to;
  // `sameList` is a list item of the file this one was added to.
  write(unit: Unit, near: number, sameList: number | null): Element[] {
    const document = this.source.document;
    const kept =
      sameList === null
        ? null
        : (this.donors.find((d) => d.source === sameList) ?? null);
    const donor =
      kept &&
      kept.unit.level === unit.level &&
      kept.unit.ordered === unit.ordered
        ? kept
        : this.pick(unit, near);
    if (!donor) {
      const block = blockFromUnit(unit);
      return block ? fragment(blockXml(block, this.ctx), document) : [];
    }
    const p = donor.p.cloneNode(false) as Element;
    const pPr = children(donor.p, W, "pPr")[0];
    if (pPr) p.appendChild(pPr.cloneNode(true));
    for (const prop of ["sectPr", "pageBreakBefore", "framePr", "pPrChange"]) {
      setParagraphProp(p, prop, null);
    }
    const wanted = unit.node.attrs?.textAlign ?? "left";
    const has = donor.unit.node.attrs?.textAlign ?? "left";
    // Justified body text stays justified: Markdown from a chat never says so
    if (
      wanted !== has &&
      !(wanted === "left" && (has === "justify" || unit.kind === "heading")) &&
      unit.kind !== "listItem"
    ) {
      const jc = wanted === "justify" ? "both" : wanted;
      setParagraphProp(p, "jc", `<w:jc w:val="${jc}"/>`);
    }
    // Word restarts a sub-list by itself, so one inside the donor's own list needs no new number
    const inside =
      unit.level > 0 &&
      this.listNear(near) !== null &&
      this.listNear(near) === this.source.look.listId(donor.p);
    if (unit.kind === "listItem" && unit.ordered && donor !== kept && !inside) {
      // A separate numbered list starts again at 1
      const numId = this.ctx.numbering.numIdFor({
        ...unit,
        level: Math.min(unit.level, 2),
      });
      setParagraphProp(
        p,
        "numPr",
        `<w:numPr><w:ilvl w:val="${Math.min(unit.level, 2)}"/><w:numId w:val="${numId}"/></w:numPr>`,
      );
    }
    if (takeBreak(this.ctx)) {
      setParagraphProp(p, "pageBreakBefore", "<w:pageBreakBefore/>");
    }
    const xml = this.runs(unit, donor);
    for (const node of fragment(takeFloating(this.ctx) + xml, document)) {
      p.appendChild(node);
    }
    return [p];
  }

  private listNear(near: number): string | null {
    const owner = this.source.owners[near];
    if (!owner || this.source.units[near].kind !== "listItem") return null;
    return this.source.look.listId(
      this.source.elements[owner.element].nodes[0],
    );
  }

  private runs(unit: Unit, donor: Donor): string {
    const runs = runsFromInline(unit.node.content);
    let out = "";
    for (let i = 0; i < runs.length;) {
      const href = runs[i].link;
      let inner = "";
      do {
        const run = runs[i];
        // Text of a kind that is always bold in the file is bold when added too
        const now = { ...run };
        for (const key of Object.keys(donor.marks) as Array<
          "bold" | "italic" | "underline" | "strike"
        >) {
          now[key] = true;
        }
        const rPr = changedRunProps(donor.rPr, donor.marks, now);
        inner += runXml(
          { text: run.text, lineBreak: run.lineBreak },
          null,
        ).replace("<w:r>", `<w:r>${rPr}`);
        i += 1;
      } while (i < runs.length && runs[i].link === href);
      out += href ? linkXml(href, inner, this.ctx.rels) : inner;
    }
    return out;
  }
}
