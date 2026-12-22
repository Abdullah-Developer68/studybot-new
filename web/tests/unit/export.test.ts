// @vitest-environment node
import { execFileSync } from "node:child_process";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  jsonToMarkdown,
  markdownToJson,
  withMarkdown,
} from "@/lib/editor/markdown-doc";
import { exportAssignmentToPdf } from "@/lib/document";
import { docxToPdf } from "@/lib/docx-to-pdf";
import {
  frontMatter,
  splitOutline,
  swapOpening,
  withFrontMatter,
} from "@/lib/export/front-matter";
import {
  setupFromDoc,
  setupFromTemplate,
  styleOfSetup,
} from "@/lib/export/page-setup";
import { type ExportTemplate, renderExport } from "@/lib/export/render";
import { shellDocx } from "@/lib/export/shell";
import { styleOfTemplate } from "@/lib/export/style";
import { patchDocx } from "@/lib/layout/docx-patch";
import { readDocxSource } from "@/lib/layout/docx-source";
import { patchPdf } from "@/lib/layout/pdf-patch";
import { readPdfSource } from "@/lib/layout/pdf-source";
import { openTemplate } from "@/lib/template-docx";
import type { AssignmentDoc } from "@/types/assignment";
import type { TemplatePageSetup } from "@/types/template";

const hasSoffice = (() => {
  try {
    execFileSync("soffice", ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const PNG = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
    "base64",
  ),
);

const EMPTY: AssignmentDoc = {
  font: "Times New Roman",
  fontSize: 12,
  lineSpacing: "double",
  metaLine: "",
  blocks: [],
};

const APA_SETUP: TemplatePageSetup = {
  paper: "Letter",
  margins: "2.54 cm",
  lineSpacing: "Double",
  font: "Times New Roman",
  fontSize: 12,
  headerLeft: "",
  headerRight: "1",
  footerLeft: "",
  footerRight: "",
};

const OUTLINE =
  "# {{paper_title}}\n\n{{student_name}}\n{{course}}\nInstructor: {{instructor}}\n{{due_date}}\n\n## Introduction\nHint.";

const data = {
  paper_title: "Tidal Energy",
  student_name: "Sara Malik",
  course: "ENV 301",
  due_date: "5 January 2027",
};

const md = (content: ReturnType<typeof withFrontMatter>) =>
  jsonToMarkdown({ type: "doc", content });
const nodes = (markdown: string) => markdownToJson(markdown).content ?? [];
const documentXml = (docx: Uint8Array) =>
  strFromU8(unzipSync(docx)["word/document.xml"]);

const builtIn: ExportTemplate = {
  id: "t1",
  category: "essay",
  description: "Title page, Times 12 pt",
  body: { markdown: OUTLINE },
  pageSetup: APA_SETUP,
  shell: null,
  addresses: {},
  data,
};

// A Word file with a cover of its own and two sections
async function uploadedDocx(): Promise<Uint8Array> {
  const centered = (text: string, size = 24) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text, size, font: "Georgia" })],
    });
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            heading: HeadingLevel.TITLE,
            children: [new TextRun("Osmosis in Potato Tissue")],
          }),
          centered("Omar Aziz"),
          centered("14 November 2026"),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            pageBreakBefore: true,
            children: [new TextRun("Introduction")],
          }),
          new Paragraph("Old text of the introduction."),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun("Method")],
          }),
          new Paragraph("Old text of the method."),
        ],
      },
    ],
  });
  return new Uint8Array(await Packer.toBuffer(doc));
}

describe("opening of a built-in template", () => {
  it("separates the lines with fields from the sections", () => {
    const { front, sections } = splitOutline(OUTLINE);
    expect(front).toHaveLength(5);
    expect(md(sections)).toBe("## Introduction\n\nHint.");
  });

  it("leaves out lines whose fields are empty", () => {
    const front = frontMatter({ markdown: OUTLINE, coverPage: false, data });
    expect(md(front)).not.toContain("Instructor");
    expect(md(front)).toContain("Sara Malik");
  });

  it("isn't added twice when only the date is another", () => {
    const front = frontMatter({ markdown: OUTLINE, coverPage: true, data });
    const written = withFrontMatter(nodes("# Tidal Energy\n\nText."), front);
    const later = frontMatter({
      markdown: OUTLINE,
      coverPage: true,
      data: { ...data, due_date: "9 March 2027" },
    });
    expect(withFrontMatter(written, later)).toBe(written);
    expect(md(written).match(/Tidal Energy/g)).toHaveLength(1);
  });

  it("keeps the title when a document leaves its template", () => {
    const from = frontMatter({ markdown: OUTLINE, coverPage: true, data });
    // Covers of uploaded files may show the title as plain text
    const plainTitle = from.map((n) =>
      n.type === "heading" ? { ...n, type: "paragraph", attrs: {} } : n,
    );
    const content = [...plainTitle, ...nodes("## One\n\nText.")];
    const left = swapOpening(content, {
      from: plainTitle,
      to: [],
      title: "Tidal Energy",
    });
    expect(md(left)).toBe("# Tidal Energy\n\n## One\n\nText.");
  });
});

describe("page setup", () => {
  it.each([
    ["APA", setupFromTemplate(APA_SETUP)],
    [
      "footer with a number",
      setupFromTemplate({
        ...APA_SETUP,
        paper: "A4",
        margins: "2 cm 3 cm",
        lineSpacing: "1.5",
        font: "Georgia",
        fontSize: 11,
        headerRight: "",
        footerRight: "Page 1",
      }),
    ],
    ["no template", setupFromDoc({ ...EMPTY, lineSpacing: "single" })],
  ])("looks the same in the editor as in the export: %s", async (_, setup) => {
    const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
    const shown = styleOfSetup(setup);
    const exported = await styleOfTemplate(shellDocx(setup));
    expect(plain(exported.page)).toEqual(plain(shown.page));
    expect(plain(exported.looks)).toEqual(plain(shown.looks));
  });
});

describe("exports", () => {
  const text = "# Tidal Energy\n\n## Introduction\n\nTides are **regular**.";

  it("follows a built-in template", async () => {
    const docx = await renderExport({
      title: "Tidal Energy",
      doc: withMarkdown(EMPTY, text),
      template: builtIn,
      images: new Map(),
      format: "docx",
    });
    const xml = documentXml(docx);
    expect(xml.match(/Tidal Energy/g)).toHaveLength(1);
    expect(xml).toContain("Sara Malik");
    expect(xml).toContain("ENV 301");
    expect(xml).toMatch(/w:pgSz[^>]*w:w="12240"/);
    expect(xml).not.toMatch(/\{\{|\*\*/);
  });

  it("replaces the cover and the text of an uploaded template", async () => {
    const shell = await uploadedDocx();
    const template: ExportTemplate = {
      ...builtIn,
      body: { markdown: "" },
      shell,
      data: {
        assignment_title: "Tidal Energy",
        student_name: "Sara Malik",
        due_date: "5 January 2027",
      },
    };
    const xml = documentXml(
      await renderExport({
        title: "Tidal Energy",
        doc: withMarkdown(EMPTY, text),
        template,
        images: new Map(),
        format: "docx",
      }),
    );
    expect(xml).toContain("Tidal Energy");
    expect(xml).toContain("5 January 2027");
    expect(xml).not.toMatch(/Osmosis|14 November|Old text/);
    // Sections get the look the template's own sections have
    expect(xml).toMatch(/w:val="Heading1"\/>(?:(?!<\/w:p>).)*Introduction/);
  });

  it("gives the cover its own look in the editor", async () => {
    const { cover, look, rest } = await openTemplate({
      template: await uploadedDocx(),
      fieldData: { assignment_title: "Tidal Energy" },
    });
    expect(md(cover)).toContain("Tidal Energy");
    expect(md(rest)).toContain("Old text of the method.");
    expect(look?.looks.length).toBeGreaterThanOrEqual(3);
    expect(look?.looks[2]).toMatchObject({ align: "center" });
  });
});

describe("imported Word files", () => {
  it("come back byte for byte when nothing was changed", async () => {
    const bytes = await uploadedDocx();
    const source = await readDocxSource(bytes, (key) => key);
    const content = markdownToJson(source.markdown);
    expect(patchDocx({ source, bytes, content, images: new Map() })).toBe(
      bytes,
    );
  });

  it("change only where the text was edited", async () => {
    const bytes = await uploadedDocx();
    const source = await readDocxSource(bytes, (key) => key);
    const edited = source.markdown
      .replace("Old text of the introduction.", "New words here.")
      .concat("\n\n![Pic](/pic.png){width=120}");
    const patched = patchDocx({
      source,
      bytes,
      content: markdownToJson(edited),
      images: new Map([
        ["/pic.png", { bytes: PNG, ext: "png" as const, width: 1, height: 1 }],
      ]),
    });
    const before = documentXml(bytes).match(/<w:p[ >].*?<\/w:p>/g)!;
    const after = documentXml(patched);
    expect(after).toContain("New words here.");
    expect(after).toContain("<w:drawing>");
    for (const paragraph of before.filter(
      (p) => !p.includes("introduction."),
    )) {
      expect(after).toContain(paragraph);
    }
  });
});

describe("imported PDF files", () => {
  const pdf = () =>
    exportAssignmentToPdf(
      "Physics",
      withMarkdown(EMPTY, "# Physics\n\nForce equals mass times acceleration."),
    ).then((bytes) => new Uint8Array(bytes));

  it("are read as Markdown", async () => {
    const source = await readPdfSource(await pdf(), (key) => key);
    expect(source.markdown).toContain("Force equals mass times acceleration.");
    expect(source.looks).toHaveLength(source.units.length);
  });

  it.skipIf(!hasSoffice)(
    "keep the rest of the page when a sentence is edited",
    async () => {
      const bytes = await pdf();
      const source = await readPdfSource(new Uint8Array(bytes), (key) => key);
      const shell = await readDocxSource(
        shellDocx(setupFromDoc(EMPTY)),
        (key) => key,
      );
      const patched = await patchPdf({
        source,
        bytes,
        content: markdownToJson(
          source.markdown.replace("mass times acceleration", "ma"),
        ),
        images: new Map(),
        shell,
        print: docxToPdf,
      });
      const again = await readPdfSource(new Uint8Array(patched!), (key) => key);
      expect(again.markdown).toContain("Force equals ma.");
      expect(again.markdown).toContain("Physics");
      expect(again.pages).toHaveLength(source.pages.length);
    },
    40_000,
  );
});
