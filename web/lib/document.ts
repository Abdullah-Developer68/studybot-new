import "server-only";
import React from "react";
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  PageBreak,
  Paragraph,
  TextRun,
} from "docx";
import {
  Document as PdfDocument,
  Page as PdfPage,
  StyleSheet,
  Text as PdfText,
  View as PdfView,
  renderToBuffer,
} from "@react-pdf/renderer";
import mammoth from "mammoth";
import * as xlsx from "xlsx";
import type { AssignmentDoc, DocBlock } from "@/types/assignment";

export function countDocWords(doc: AssignmentDoc | null | undefined): number {
  if (!doc || !Array.isArray(doc.blocks)) return 0;
  let total = 0;
  for (const block of doc.blocks) {
    if (block.text && block.text.trim()) {
      total += block.text.trim().split(/\s+/).length;
    }
    if (Array.isArray(block.rows)) {
      for (const row of block.rows) {
        for (const cell of row) {
          if (cell.trim()) total += cell.trim().split(/\s+/).length;
        }
      }
    }
  }
  return total;
}

export function docToPlainText(doc: AssignmentDoc): string {
  return (doc?.blocks ?? [])
    .filter((b) => typeof b.text === "string" && b.text.trim().length > 0)
    .map((b) => b.text.trim())
    .join("\n\n");
}

// Parses markdown text into AssignmentDoc blocks
export function markdownToBlocks(markdown: string): DocBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: DocBlock[] = [];
  let buffer: string[] = [];

  const flushParagraph = () => {
    const joined = buffer.join(" ").trim();
    if (joined) {
      blocks.push({
        id: crypto.randomUUID(),
        type: "paragraph",
        text: joined,
      });
    }
    buffer = [];
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushParagraph();
      continue;
    }
    if (line.startsWith("# ")) {
      flushParagraph();
      blocks.push({
        id: crypto.randomUUID(),
        type: "title",
        text: line.slice(2).trim(),
      });
    } else if (line.startsWith("## ") || line.startsWith("### ")) {
      flushParagraph();
      blocks.push({
        id: crypto.randomUUID(),
        type: "heading",
        text: line.replace(/^#{2,3}\s+/, "").trim(),
      });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      flushParagraph();
      blocks.push({
        id: crypto.randomUUID(),
        type: "bullet",
        text: line.slice(2).trim(),
      });
    } else if (/^\d+\.\s+/.test(line)) {
      flushParagraph();
      blocks.push({
        id: crypto.randomUUID(),
        type: "numbered",
        text: line.replace(/^\d+\.\s+/, "").trim(),
      });
    } else {
      buffer.push(line);
    }
  }
  flushParagraph();

  if (blocks.length === 0) {
    blocks.push({
      id: crypto.randomUUID(),
      type: "paragraph",
      text: "",
    });
  }
  return blocks;
}

function mapAlignment(align?: "left" | "center" | "right") {
  if (align === "center") return AlignmentType.CENTER;
  if (align === "right") return AlignmentType.RIGHT;
  return AlignmentType.LEFT;
}

export async function exportAssignmentToDocx(
  title: string,
  doc: AssignmentDoc,
): Promise<Buffer> {
  const children: Paragraph[] = [];

  if (doc.metaLine?.trim()) {
    children.push(
      new Paragraph({
        spacing: { after: 240 },
        children: [
          new TextRun({
            text: doc.metaLine,
            size: 18,
            color: "737373",
          }),
        ],
      }),
    );
  }

  let numberedIdx = 0;
  for (const block of doc?.blocks ?? []) {
    if (block.type !== "numbered") numberedIdx = 0;
    if (block.type === "page_break") {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      continue;
    }
    if (block.type === "title") {
      children.push(
        new Paragraph({
          heading: HeadingLevel.TITLE,
          alignment: mapAlignment(block.align),
          spacing: { after: 240 },
          children: [
            new TextRun({
              text: block.text,
              bold: true,
              size: 40,
            }),
          ],
        }),
      );
    } else if (block.type === "heading") {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          alignment: mapAlignment(block.align),
          spacing: { before: 240, after: 120 },
          children: [
            new TextRun({
              text: block.text,
              bold: true,
              size: 28,
            }),
          ],
        }),
      );
    } else if (block.type === "bullet") {
      children.push(
        new Paragraph({
          bullet: { level: 0 },
          spacing: { after: 100 },
          children: [new TextRun({ text: block.text, size: 22 })],
        }),
      );
    } else if (block.type === "numbered") {
      numberedIdx += 1;
      children.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({ text: `${numberedIdx}. ${block.text}`, size: 22 }),
          ],
        }),
      );
    } else if (block.type === "table" && Array.isArray(block.rows)) {
      for (const row of block.rows) {
        children.push(
          new Paragraph({
            spacing: { after: 80 },
            children: [new TextRun({ text: row.join(" | "), size: 20 })],
          }),
        );
      }
    } else {
      children.push(
        new Paragraph({
          alignment: mapAlignment(block.align),
          spacing: {
            after: 180,
            line:
              doc.lineSpacing === "double"
                ? 480
                : doc.lineSpacing === "1.5"
                  ? 360
                  : 276,
          },
          children: [
            new TextRun({
              text: block.text,
              bold: block.bold,
              italics: block.italic,
              size: (doc.fontSize || 11) * 2,
            }),
          ],
        }),
      );
    }
  }

  const wordDoc = new Document({
    title,
    sections: [{ children }],
  });

  return Packer.toBuffer(wordDoc);
}

const pdfStyles = StyleSheet.create({
  page: {
    paddingTop: 54,
    paddingBottom: 54,
    paddingHorizontal: 56,
    fontFamily: "Times-Roman",
    fontSize: 11,
    lineHeight: 1.65,
    color: "#111111",
  },
  meta: {
    fontSize: 9.5,
    color: "#737373",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontFamily: "Times-Bold",
    marginBottom: 14,
    lineHeight: 1.25,
  },
  heading: {
    fontSize: 13.5,
    fontFamily: "Times-Bold",
    marginTop: 14,
    marginBottom: 6,
  },
  paragraph: {
    marginBottom: 10,
  },
  bullet: {
    marginBottom: 6,
    paddingLeft: 12,
  },
  footer: {
    position: "absolute",
    bottom: 24,
    left: 56,
    right: 56,
    fontSize: 9,
    color: "#737373",
    textAlign: "right",
  },
});

export async function exportAssignmentToPdf(
  title: string,
  doc: AssignmentDoc,
): Promise<Buffer> {
  const elements: React.ReactElement[] = [];

  if (doc.metaLine?.trim()) {
    elements.push(
      React.createElement(
        PdfText,
        { key: "meta", style: pdfStyles.meta },
        doc.metaLine,
      ),
    );
  }

  let pdfNumberedIdx = 0;
  (doc?.blocks ?? []).forEach((block, index) => {
    if (block.type !== "numbered") pdfNumberedIdx = 0;
    if (block.type === "title") {
      elements.push(
        React.createElement(
          PdfText,
          { key: block.id || index, style: pdfStyles.title },
          block.text,
        ),
      );
    } else if (block.type === "heading") {
      elements.push(
        React.createElement(
          PdfText,
          { key: block.id || index, style: pdfStyles.heading },
          block.text,
        ),
      );
    } else if (block.type === "bullet") {
      elements.push(
        React.createElement(
          PdfText,
          { key: block.id || index, style: pdfStyles.bullet },
          `• ${block.text}`,
        ),
      );
    } else if (block.type === "numbered") {
      pdfNumberedIdx += 1;
      elements.push(
        React.createElement(
          PdfText,
          { key: block.id || index, style: pdfStyles.bullet },
          `${pdfNumberedIdx}. ${block.text}`,
        ),
      );
    } else if (block.type === "table" && Array.isArray(block.rows)) {
      block.rows.forEach((row, rIdx) => {
        elements.push(
          React.createElement(
            PdfText,
            {
              key: `${block.id || index}-r${rIdx}`,
              style: pdfStyles.paragraph,
            },
            row.join(" | "),
          ),
        );
      });
    } else if (block.type !== "page_break") {
      elements.push(
        React.createElement(
          PdfText,
          { key: block.id || index, style: pdfStyles.paragraph },
          block.text,
        ),
      );
    }
  });

  const pdfTree = React.createElement(
    PdfDocument,
    { title },
    React.createElement(
      PdfPage,
      { size: "A4", style: pdfStyles.page },
      React.createElement(PdfView, null, ...elements),
      React.createElement(PdfText, {
        style: pdfStyles.footer,
        render: ({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`,
        fixed: true,
      }),
    ),
  );

  return renderToBuffer(pdfTree);
}

// Extracts readable text or markdown from uploaded PDF, DOCX, XLSX, or text/MD files
export async function extractUploadedFileText(
  filename: string,
  buffer: Buffer,
): Promise<{ text: string; kind: string; pageHint: string }> {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "md";

  if (ext === "pdf") {
    const { extractText } = await import("unpdf");
    const result = await extractText(new Uint8Array(buffer), {
      mergePages: true,
    });
    const text =
      typeof result.text === "string"
        ? result.text
        : Array.isArray(result.text)
          ? (result.text as string[]).join("\n\n")
          : "";
    const pages = result.totalPages ?? 1;
    return {
      text: text.trim().slice(0, 40000),
      kind: "pdf",
      pageHint: `PDF · ${pages} ${pages === 1 ? "page" : "pages"}`,
    };
  }

  if (ext === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    const words = result.value.trim().split(/\s+/).filter(Boolean).length;
    const pages = Math.max(1, Math.round(words / 300));
    return {
      text: result.value.trim().slice(0, 40000),
      kind: "docx",
      pageHint: `DOCX · ~${pages} ${pages === 1 ? "page" : "pages"}`,
    };
  }

  if (ext === "xlsx") {
    const wb = xlsx.read(buffer, { type: "buffer" });
    const parts: string[] = [];
    for (const name of wb.SheetNames.slice(0, 4)) {
      const csv = xlsx.utils.sheet_to_csv(wb.Sheets[name]);
      parts.push(`### Sheet: ${name}\n${csv}`);
    }
    return {
      text: parts.join("\n\n").trim().slice(0, 40000),
      kind: "xlsx",
      pageHint: `XLSX · ${wb.SheetNames.length} sheets`,
    };
  }

  const text = buffer.toString("utf8").trim().slice(0, 40000);
  const validKind = (
    [
      "pdf",
      "docx",
      "xlsx",
      "pptx",
      "md",
      "png",
      "jpg",
      "jpeg",
      "gif",
      "webp",
      "heic",
      "svg",
    ] as const
  ).includes(ext as "md")
    ? ext
    : "md";

  return {
    text,
    kind: validKind,
    pageHint: `${ext.toUpperCase()} · ${Math.max(1, Math.round(buffer.length / 1024))} KB`,
  };
}
