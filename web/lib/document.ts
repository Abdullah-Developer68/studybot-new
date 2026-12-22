import "server-only";
import React from "react";
import {
  Document as PdfDocument,
  Page as PdfPage,
  StyleSheet,
  Text as PdfText,
  View as PdfView,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { AssignmentDoc } from "@/types/assignment";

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

// Plain PDF for machines without LibreOffice, which makes the real ones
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
