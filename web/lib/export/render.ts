import "server-only";
import type { JSONContent } from "@tiptap/core";
import { exportAssignmentToPdf } from "@/lib/document";
import { docxToPdf } from "@/lib/docx-to-pdf";
import {
  docMarkdown,
  markdownToJson,
  withJson,
} from "@/lib/editor/markdown-doc";
import { patchDocx } from "@/lib/layout/docx-patch";
import { readDocxSource } from "@/lib/layout/docx-source";
import type { ImageMap } from "@/lib/layout/docx-writer";
import { patchPdf } from "@/lib/layout/pdf-patch";
import { readPdfSource } from "@/lib/layout/pdf-source";
import {
  openTemplate,
  renderAssignmentIntoTemplate,
} from "@/lib/template-docx";
import type { AssignmentDoc } from "@/types/assignment";
import type { DocumentLayout } from "@/types/layout";
import type { TemplateBody, TemplatePageSetup } from "@/types/template";
import { frontMatter, hasCoverPage, swapOpening } from "./front-matter";
import { setupFromDoc, setupFromTemplate } from "./page-setup";
import { shellDocx } from "./shell";

// Every export goes through here, so chat messages and assignments follow a template the same way.

export type ExportFormat = "pdf" | "docx";

export type ExportTemplate = {
  id: string;
  category: string;
  description: string | null;
  body: TemplateBody;
  pageSetup: TemplatePageSetup;
  // Word file of an uploaded template
  shell: Uint8Array | null;
  // Address of each picture that came with it
  addresses: Record<string, string>;
  data: Record<string, string>;
};

export type ExportSource = {
  bytes: Uint8Array;
  // Word copy of a PDF
  docx: Uint8Array | null;
  layout: DocumentLayout;
};

export type ExportRequest = {
  title: string;
  doc: AssignmentDoc;
  // Template to follow, if any
  template: ExportTemplate | null;
  // Template the document was written in, when that is another one
  madeWith?: ExportTemplate | null;
  // File the document was imported from
  source?: ExportSource | null;
  images: ImageMap;
  format: ExportFormat;
};

// What a template puts before the text. A cover before {{content}} stays in the Word file.
export async function openingOf(
  template: ExportTemplate,
): Promise<JSONContent[]> {
  const { shell, body, data, addresses } = template;
  if (shell) {
    if (body.hasContentSlot) return [];
    return (await openTemplate({ template: shell, fieldData: data, addresses }))
      .cover;
  }
  return frontMatter({
    markdown: template.body.markdown ?? "",
    coverPage: hasCoverPage(template),
    data: template.data,
  });
}

async function fillTemplate(
  content: JSONContent[],
  { template, madeWith, images, title }: ExportRequest,
): Promise<Uint8Array> {
  const own = template!;
  // The opening of the template it was written in gives way to this one's
  const from =
    madeWith && madeWith.id !== own.id ? await openingOf(madeWith) : [];
  // An uploaded template adds its own cover while it is filled
  const to = own.shell ? [] : await openingOf(own);
  const nodes = swapOpening(content, { from, to, title });
  return renderAssignmentIntoTemplate({
    template: own.shell ?? shellDocx(setupFromTemplate(own.pageSetup)),
    content: { type: "doc", content: nodes },
    images,
    fieldData: own.data,
    addresses: own.addresses,
  });
}

const addressIn =
  (images: Record<string, string> | undefined) => (key: string) =>
    images?.[key] ?? `file:${key}`;

async function docxFromSource(
  content: JSONContent,
  { bytes, docx, layout }: ExportSource,
  images: ImageMap,
): Promise<Uint8Array | null> {
  const file = layout.source === "pdf" ? docx : bytes;
  if (!file) return null;
  const source = await readDocxSource(
    file,
    addressIn(layout.source === "pdf" ? layout.wordImages : layout.images),
  );
  return patchDocx({ source, bytes: file, content, images });
}

async function pdfFromSource(
  content: JSONContent,
  { bytes, docx, layout }: ExportSource,
  images: ImageMap,
): Promise<Uint8Array | null> {
  if (layout.source !== "pdf" || !docx) return null;
  try {
    const [source, shell] = await Promise.all([
      readPdfSource(bytes, addressIn(layout.images)),
      readDocxSource(docx, addressIn(layout.wordImages)),
    ]);
    return await patchPdf({
      source,
      bytes,
      content,
      images,
      shell,
      print: docxToPdf,
    });
  } catch (err) {
    // The Word copy still gives a close result
    console.error("[export] writing into the PDF failed:", err);
    return null;
  }
}

export async function renderExport(
  request: ExportRequest,
): Promise<Uint8Array> {
  const { doc, template, source, images, format, title } = request;
  const json = markdownToJson(docMarkdown(doc));
  const content = json.content ?? [];

  if (!template && source && format === "pdf") {
    const pdf = await pdfFromSource(json, source, images);
    if (pdf) return pdf;
  }
  let docx: Uint8Array | null = null;
  if (template) docx = await fillTemplate(content, request);
  else if (source) docx = await docxFromSource(json, source, images);
  docx ??= await renderAssignmentIntoTemplate({
    template: shellDocx(setupFromDoc(doc)),
    content: json,
    images,
    fieldData: {},
  });
  if (format === "docx") return docx;
  // Without LibreOffice on the server, the built-in PDF writer steps in
  return (
    (await docxToPdf(docx)) ?? exportAssignmentToPdf(title, withJson(doc, json))
  );
}
