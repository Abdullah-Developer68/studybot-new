import "server-only";
import { OfficeConverter, type SupportedFileType } from "officeparser";
import type { AttachmentKind } from "@/types/chat";

// Keeps one huge upload from bloating the files table
const MAX_MARKDOWN_CHARS = 200_000;

// Plain text is valid Markdown, so .txt goes through the Markdown parser
function officeFileType(kind: AttachmentKind): SupportedFileType {
  return kind === "txt" ? "md" : (kind as SupportedFileType);
}

// Converts any document officeparser supports (PDF, Office, ODF, RTF, CSV, HTML, EPUB, LaTeX) to Markdown.
// Images are dropped so base64 data never reaches the model as text.
export async function documentToMarkdown(
  buffer: Buffer,
  kind: AttachmentKind,
): Promise<string> {
  const { value } = await OfficeConverter.convert(buffer, "md", {
    parseConfig: {
      fileType: officeFileType(kind),
      extractAttachments: false,
    },
    generatorConfig: {
      includeImages: "none",
    },
  });
  return String(value).trim().slice(0, MAX_MARKDOWN_CHARS);
}
