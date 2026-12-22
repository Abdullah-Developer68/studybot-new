// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  AlignmentType,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
} from "docx";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { docxToPdf } from "@/lib/docx-to-pdf";
import { docMarkdown, markdownToJson } from "@/lib/editor/markdown-doc";
import { documentToMarkdown } from "@/lib/file-parser";
import {
  buildFieldData,
  fillTextFields,
  inspectTemplate,
  renderAssignmentIntoTemplate,
  templateToDocx,
} from "@/lib/template-docx";
import type { AssignmentDoc } from "@/types/assignment";

// 1x1 transparent PNG
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

const hasSoffice = (() => {
  try {
    execFileSync("soffice", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

// The same steps an export takes: stored document -> Markdown -> editor JSON
const contentOf = (doc: AssignmentDoc) => markdownToJson(docMarkdown(doc));

async function buildTemplate(withSlot: boolean) {
  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 12240, height: 15840 },
            margin: { top: 1440, bottom: 1440, left: 1800, right: 1800 },
          },
        },
        headers: {
          default: new Header({
            children: [new Paragraph("{{student_name}} - {{course}}")],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ children: [PageNumber.CURRENT] })],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [
              new TextRun({ text: "{{paper_title}}", bold: true, size: 40 }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun("Submitted by {{student_name}}")],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun("Instructor: {{instructor}}")],
          }),
          ...(withSlot
            ? [
                new Paragraph({ pageBreakBefore: true, children: [] }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: "{{content}}",
                      font: "Arial",
                      size: 24,
                    }),
                  ],
                }),
              ]
            : []),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

const assignment: AssignmentDoc = {
  font: "Times New Roman",
  fontSize: 12,
  lineSpacing: "double",
  metaLine: "",
  blocks: [],
  tiptapJson: {
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 1 },
        content: [{ type: "text", text: "Climate Policy" }],
      },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Introduction" }],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Carbon pricing " },
          { type: "text", text: "works", marks: [{ type: "bold" }] },
          { type: "text", text: " when <rules> & limits hold." },
        ],
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Point A" }],
              },
              {
                type: "bulletList",
                content: [
                  {
                    type: "listItem",
                    content: [
                      {
                        type: "paragraph",
                        content: [{ type: "text", text: "Sub point" }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      {
        type: "orderedList",
        content: [
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "First" }] },
            ],
          },
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Second" }],
              },
            ],
          },
        ],
      },
      {
        type: "paragraph",
        content: [{ type: "text", text: "Between lists." }],
      },
      {
        type: "orderedList",
        content: [
          {
            type: "listItem",
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Again one" }],
              },
            ],
          },
        ],
      },
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              {
                type: "tableHeader",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Year" }],
                  },
                ],
              },
              {
                type: "tableHeader",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "Tonnes" }],
                  },
                ],
              },
            ],
          },
          {
            type: "tableRow",
            content: [
              {
                type: "tableCell",
                content: [
                  {
                    type: "paragraph",
                    content: [{ type: "text", text: "2024" }],
                  },
                ],
              },
            ],
          },
        ],
      },
      { type: "image", attrs: { src: PNG, alt: "Chart" } },
      { type: "pageBreak" },
      {
        type: "blockquote",
        content: [
          { type: "paragraph", content: [{ type: "text", text: "A quote." }] },
        ],
      },
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Conclusion" }],
      },
    ],
  },
};

const fieldData = buildFieldData(
  [
    { key: "paper_title", fillFrom: "assignment_title" },
    { key: "student_name", fillFrom: "student_name" },
    { key: "instructor", fillFrom: "instructor" },
  ],
  {
    assignment_title: "Climate Policy",
    student_name: "Sam Lee",
    course: "ENV 201",
    instructor: "Dr. Khan",
    university: "",
    due_date: "1 May 2026",
    custom: "",
  },
  {},
);

describe("inspectTemplate", () => {
  it("finds fields and the content slot", async () => {
    const info = await inspectTemplate(await buildTemplate(true));
    expect(info.hasContentSlot).toBe(true);
    const byKey = Object.fromEntries(
      info.fields.map((f) => [f.key, f.fillFrom]),
    );
    expect(byKey).toMatchObject({
      paper_title: "assignment_title",
      student_name: "student_name",
      instructor: "instructor",
      course: "course",
    });
    expect(byKey).not.toHaveProperty("content");
  });

  it("turns a Markdown template into a DOCX shell with the same tags", async () => {
    const shell = await templateToDocx(
      Buffer.from("# {{paper_title}}\n\nBy {{student_name}}\n\n{{content}}\n"),
      "md",
    );
    const info = await inspectTemplate(shell);
    expect(info.hasContentSlot).toBe(true);
    expect(info.fields.map((f) => f.key).sort()).toEqual([
      "paper_title",
      "student_name",
    ]);
  });
});

describe("templateToDocx with LibreOffice", () => {
  it.skipIf(!hasSoffice)(
    "keeps an ODT template's page break and tags",
    async () => {
      // Build an ODT from a DOCX so the test needs no fixture file
      const { sofficeConvert } = await import("@/lib/docx-to-pdf");
      const odt = await (async () => {
        const fs = await import("node:fs/promises");
        const os = await import("node:os");
        const path = await import("node:path");
        const { execFileSync } = await import("node:child_process");
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), "tpl-odt-"));
        await fs.writeFile(path.join(dir, "t.docx"), await buildTemplate(true));
        execFileSync(
          "soffice",
          [
            "--headless",
            "--convert-to",
            "odt",
            "--outdir",
            dir,
            path.join(dir, "t.docx"),
          ],
          { stdio: "ignore" },
        );
        const bytes = await fs.readFile(path.join(dir, "t.odt"));
        await fs.rm(dir, { recursive: true, force: true });
        return bytes;
      })();
      expect(sofficeConvert).toBeTypeOf("function");
      const shell = await templateToDocx(odt, "odt");
      const info = await inspectTemplate(shell);
      expect(info.hasContentSlot).toBe(true);
      const xml = strFromU8(unzipSync(shell)["word/document.xml"]);
      expect(xml).toMatch(/pageBreakBefore|w:type="page"/);
    },
    120_000,
  );
});

describe("renderAssignmentIntoTemplate", () => {
  it("fills the cover and puts the assignment at {{content}}", async () => {
    const out = await renderAssignmentIntoTemplate({
      template: await buildTemplate(true),
      content: contentOf(assignment),
      fieldData,
    });
    const pkg = unzipSync(new Uint8Array(out));
    const documentXml = strFromU8(pkg["word/document.xml"]);
    const headerXml = Object.keys(pkg)
      .filter((p) => /^word\/header\d*\.xml$/.test(p))
      .map((p) => strFromU8(pkg[p]))
      .join("");
    const plain = documentXml.replace(/<[^>]+>/g, "");

    // No tags or internal marker left anywhere
    expect(plain).not.toMatch(/\{\{|\}\}/);
    expect(documentXml).not.toContain("STUDYBOTCONTENTSLOT");
    expect(headerXml).toContain("Sam Lee - ENV 201");
    expect(plain).toContain("Submitted by Sam Lee");
    expect(plain).toContain("Instructor: Dr. Khan");
    // Title comes from the cover field only, not again from the body
    expect(plain.match(/Climate Policy/g)).toHaveLength(1);
    // Special characters are escaped, not dropped
    expect(plain).toContain("when &lt;rules&gt; &amp; limits hold.");

    // Cover comes before the body, and body keeps its order
    const order = [
      "Submitted by",
      "Introduction",
      "Point A",
      "Sub point",
      "First",
      "Again one",
      "Year",
      "A quote.",
      "Conclusion",
    ];
    const positions = order.map((t) => plain.indexOf(t));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);

    // Body text takes the look of the {{content}} line
    expect(documentXml).toMatch(
      /<w:rFonts[^>]*w:ascii="Arial"[^>]*\/>(?:(?!<\/w:r>)[\s\S])*Between lists\./,
    );

    // Word styles, lists, tables and images are all wired up
    const styles = strFromU8(pkg["word/styles.xml"]);
    expect(styles).toMatch(/w:styleId="Heading1"/);
    // Each numbered list gets its own restarting list: two lists, three levels each
    const countOverrides = (xml: string) =>
      xml.match(/<w:startOverride w:val="1"\/>/g)?.length ?? 0;
    const before = countOverrides(
      strFromU8(
        unzipSync(await buildTemplate(true))["word/numbering.xml"] ??
          new Uint8Array(),
      ),
    );
    expect(countOverrides(strFromU8(pkg["word/numbering.xml"])) - before).toBe(
      6,
    );
    expect(documentXml).toMatch(/<w:ilvl w:val="1"\/>/);
    expect(documentXml).toContain("<w:tblHeader/>");
    // The short second row is padded to two cells
    const rows = documentXml.match(/<w:tr>[\s\S]*?<\/w:tr>/g) ?? [];
    expect(rows.map((r) => r.match(/<w:tc>/g)?.length)).toEqual([2, 2]);
    expect(Object.keys(pkg)).toContain("word/media/studybot-image-1.png");
    expect(strFromU8(pkg["word/_rels/document.xml.rels"])).toContain(
      "media/studybot-image-1.png",
    );
    expect(strFromU8(pkg["[Content_Types].xml"])).toMatch(/Extension="png"/);
    expect(documentXml).toContain("<w:pageBreakBefore/>");
    // Page setup from the template is kept
    expect(documentXml).toMatch(/<w:pgMar[^>]*w:left="1800"/);

    // The file still reads as a valid document
    const md = await documentToMarkdown(out, "docx");
    expect(md).toContain("Introduction");
    expect(md).toContain("Conclusion");
  });

  it("keeps the cover and page setup when there is no {{content}}", async () => {
    const out = await renderAssignmentIntoTemplate({
      template: await buildTemplate(false),
      content: contentOf(assignment),
      fieldData,
    });
    const pkg = unzipSync(new Uint8Array(out));
    const documentXml = strFromU8(pkg["word/document.xml"]);
    const plain = documentXml.replace(/<[^>]+>/g, "");
    expect(plain).toContain("Submitted by Sam Lee");
    // The title sits on the cover, so it isn't repeated above the text
    expect(plain.match(/Climate Policy/g)).toHaveLength(1);
    expect(plain).toContain("Conclusion");
    expect(documentXml).toMatch(/<w:pgMar[^>]*w:left="1800"/);
    expect(documentXml).toMatch(/<w:sectPr[^>]*>[\s\S]*<w:headerReference/);
  });

  it("exports from plain blocks when there is no editor JSON", async () => {
    const out = await renderAssignmentIntoTemplate({
      template: await buildTemplate(true),
      content: contentOf({
        ...assignment,
        tiptapJson: undefined,
        blocks: [
          { id: "1", type: "title", text: "Climate Policy" },
          { id: "2", type: "heading", text: "Method" },
          { id: "3", type: "numbered", text: "Step one" },
          { id: "4", type: "numbered", text: "Step two" },
          {
            id: "5",
            type: "table",
            text: "",
            rows: [
              ["A", "B"],
              ["1", "2"],
            ],
          },
        ],
      }),
      fieldData,
    });
    const plain = strFromU8(
      unzipSync(new Uint8Array(out))["word/document.xml"],
    ).replace(/<[^>]+>/g, "");
    expect(plain).toContain("Method");
    expect(plain).toContain("Step two");
    expect(plain.match(/Climate Policy/g)).toHaveLength(1);
  });

  it.skipIf(!hasSoffice)(
    "converts the filled template to PDF with LibreOffice",
    async () => {
      const out = await renderAssignmentIntoTemplate({
        template: await buildTemplate(true),
        content: contentOf(assignment),
        fieldData,
      });
      const pdf = await docxToPdf(out);
      expect(pdf).not.toBeNull();
      expect(pdf!.subarray(0, 5).toString()).toBe("%PDF-");
      const md = await documentToMarkdown(pdf!, "pdf");
      expect(md).toContain("Submitted by Sam Lee");
      expect(md).toContain("Conclusion");
    },
    120_000,
  );
});

describe("renderAssignmentIntoTemplate edge cases", () => {
  const pack = async (children: Array<Paragraph | Table>) =>
    new Uint8Array(
      await Packer.toBuffer(new Document({ sections: [{ children }] })),
    );
  const render = async (template: Uint8Array, doc: AssignmentDoc) => {
    const out = await renderAssignmentIntoTemplate({
      template,
      content: contentOf(doc),
      fieldData,
    });
    return unzipSync(new Uint8Array(out));
  };
  const plainDoc = (blocks: AssignmentDoc["blocks"]): AssignmentDoc => ({
    ...assignment,
    tiptapJson: undefined,
    blocks,
  });

  it("does not link a numbering part when nothing is a list", async () => {
    const shell = await templateToDocx(
      Buffer.from("# {{paper_title}}\n\n{{content}}\n"),
      "md",
    );
    const pkg = await render(
      shell,
      plainDoc([{ id: "1", type: "paragraph", text: "Just text here." }]),
    );
    const rels = strFromU8(pkg["word/_rels/document.xml.rels"]);
    const types = strFromU8(pkg["[Content_Types].xml"]);
    if (!pkg["word/numbering.xml"]) {
      expect(rels).not.toContain("numbering");
      expect(types).not.toContain("numbering");
    }
    // Every relationship target exists in the package
    for (const m of rels.matchAll(/Target="([^"]+)"[^>]*?(?:\/>)/g)) {
      if (/TargetMode="External"/.test(m[0])) continue;
      expect(Object.keys(pkg)).toContain(
        `word/${m[1].replace(/^\/?word\//, "")}`,
      );
    }
  });

  it("keeps the cover when the slot tag is typed as {{Content}}", async () => {
    const template = await pack([
      new Paragraph("Cover for {{paper_title}}"),
      new Paragraph("{{Content}}"),
    ]);
    expect((await inspectTemplate(template)).hasContentSlot).toBe(true);
    const plain = strFromU8(
      (
        await render(
          template,
          plainDoc([{ id: "1", type: "paragraph", text: "Body text." }]),
        )
      )["word/document.xml"],
    ).replace(/<[^>]+>/g, "");
    expect(plain).toContain("Cover for Climate Policy");
    expect(plain).toContain("Body text.");
  });

  it("leaves a paragraph in a table cell slot when the assignment is empty", async () => {
    const template = await pack([
      new Table({
        rows: [
          new TableRow({
            children: [
              new TableCell({ children: [new Paragraph("{{content}}")] }),
            ],
          }),
        ],
      }),
    ]);
    const xml = strFromU8(
      (await render(template, plainDoc([])))["word/document.xml"],
    );
    const cells = xml.match(/<w:tc>[\s\S]*?<\/w:tc>/g) ?? [];
    expect(cells).toHaveLength(1);
    expect(cells[0]).toContain("<w:p");
  });

  it("keeps a page break set on the {{content}} line", async () => {
    const template = await pack([
      new Paragraph("Cover page"),
      new Paragraph({
        pageBreakBefore: true,
        children: [new TextRun("{{content}}")],
      }),
    ]);
    const xml = strFromU8(
      (
        await render(
          template,
          plainDoc([{ id: "1", type: "paragraph", text: "First body line." }]),
        )
      )["word/document.xml"],
    );
    expect(xml).toMatch(
      /<w:pageBreakBefore\/>(?:(?!<\/w:p>)[\s\S])*First body line\./,
    );
  });

  it("keeps an opening heading that isn't the cover title", async () => {
    const template = await pack([
      new Paragraph("{{paper_title}}"),
      new Paragraph("{{content}}"),
    ]);
    const plain = strFromU8(
      (
        await render(
          template,
          plainDoc([
            { id: "1", type: "title", text: "Chapter 1: Literature Review" },
            { id: "2", type: "paragraph", text: "Body." },
          ]),
        )
      )["word/document.xml"],
    ).replace(/<[^>]+>/g, "");
    expect(plain).toContain("Climate Policy");
    expect(plain).toContain("Chapter 1: Literature Review");
  });
});

describe("fillTextFields", () => {
  it("fills known keys, drops content tags and keeps unknown ones", () => {
    expect(
      fillTextFields("# {{ paper_title }}\n{{content}}\n{{unknown}}", {
        paper_title: "T",
      }),
    ).toBe("# T\n\n{{unknown}}");
  });
});
