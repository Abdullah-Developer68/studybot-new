// @vitest-environment node
import { describe, expect, it } from "vitest";
import { exportAssignmentToPdf } from "@/lib/document";
import { renderExport } from "@/lib/export/render";
import {
  describeFile,
  fileKindFromName,
  maxBytesFor,
  UPLOAD_ACCEPT,
} from "@/lib/file-kinds";
import { documentToMarkdown } from "@/lib/file-parser";
import type { AssignmentDoc } from "@/types/assignment";

const sampleDoc: AssignmentDoc = {
  font: "Times New Roman",
  fontSize: 12,
  lineSpacing: "single",
  metaLine: "",
  blocks: [
    { id: "1", type: "heading", text: "Newton's Laws" },
    {
      id: "2",
      type: "paragraph",
      text: "Force equals mass times acceleration.",
    },
  ],
};

describe("file kinds", () => {
  it("classifies uploads by extension", () => {
    expect(fileKindFromName("Notes.DOCX")?.category).toBe("document");
    expect(fileKindFromName("slides.pdf")?.category).toBe("pdf");
    expect(fileKindFromName("photo.jpg")?.mediaType).toBe("image/jpeg");
    expect(fileKindFromName("lecture.m4a")?.category).toBe("audio");
    expect(fileKindFromName("lab.mov")?.mediaType).toBe("video/quicktime");
    expect(fileKindFromName("virus.exe")).toBeNull();
    expect(fileKindFromName("no-extension")).toBeNull();
  });

  it("allows larger media than documents", () => {
    expect(maxBytesFor("video")).toBeGreaterThan(maxBytesFor("document"));
    expect(UPLOAD_ACCEPT).toContain(".pptx");
    expect(UPLOAD_ACCEPT).toContain(".mp4");
    expect(describeFile("pdf", 2048)).toBe("PDF · 2 KB");
  });
});

describe("documentToMarkdown", () => {
  it("parses Markdown and plain text", async () => {
    const md = await documentToMarkdown(
      Buffer.from("# Lecture 1\n\nNewton's laws of motion."),
      "md",
    );
    expect(md).toContain("# Lecture 1");

    const txt = await documentToMarkdown(
      Buffer.from("Plain notes about entropy."),
      "txt",
    );
    expect(txt).toContain("Plain notes about entropy.");
  });

  it("turns CSV into a Markdown table", async () => {
    const md = await documentToMarkdown(
      Buffer.from("Year,Score\n2024,81\n2025,88\n"),
      "csv",
    );
    expect(md).toMatch(/\|\s*Year\s*\|\s*Score\s*\|/);
    expect(md).toContain("88");
  });

  it("keeps DOCX headings as Markdown headings", async () => {
    const docx = await renderExport({
      title: "Physics",
      doc: sampleDoc,
      template: null,
      images: new Map(),
      format: "docx",
    });
    const md = await documentToMarkdown(Buffer.from(docx), "docx");
    expect(md).toMatch(/^#+ .*Newton's Laws/m);
    expect(md).toContain("Force equals mass times acceleration.");
  });

  it("extracts text from a PDF", async () => {
    const pdf = await exportAssignmentToPdf("Physics", sampleDoc);
    const md = await documentToMarkdown(pdf, "pdf");
    expect(md).toContain("Force equals mass times acceleration.");
  }, 20_000);
});
