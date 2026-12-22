import type { AttachmentCategory, AttachmentKind } from "@/types/chat";

type FileKindSpec = {
  kind: AttachmentKind;
  category: AttachmentCategory;
  mediaType: string;
};

// Every upload type StudyBot accepts, keyed by file extension.
// Documents are parsed to Markdown; PDFs, images, audio and video go to OpenRouter as files.
const FILE_KINDS: Record<string, FileKindSpec> = {
  pdf: { kind: "pdf", category: "pdf", mediaType: "application/pdf" },

  docx: {
    kind: "docx",
    category: "document",
    mediaType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  pptx: {
    kind: "pptx",
    category: "document",
    mediaType:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  },
  xlsx: {
    kind: "xlsx",
    category: "document",
    mediaType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  odt: {
    kind: "odt",
    category: "document",
    mediaType: "application/vnd.oasis.opendocument.text",
  },
  ods: {
    kind: "ods",
    category: "document",
    mediaType: "application/vnd.oasis.opendocument.spreadsheet",
  },
  odp: {
    kind: "odp",
    category: "document",
    mediaType: "application/vnd.oasis.opendocument.presentation",
  },
  rtf: { kind: "rtf", category: "document", mediaType: "application/rtf" },
  csv: { kind: "csv", category: "document", mediaType: "text/csv" },
  md: { kind: "md", category: "document", mediaType: "text/markdown" },
  txt: { kind: "txt", category: "document", mediaType: "text/plain" },
  html: { kind: "html", category: "document", mediaType: "text/html" },
  epub: {
    kind: "epub",
    category: "document",
    mediaType: "application/epub+zip",
  },
  tex: { kind: "tex", category: "document", mediaType: "application/x-tex" },

  // Image formats OpenRouter accepts
  png: { kind: "png", category: "image", mediaType: "image/png" },
  jpg: { kind: "jpg", category: "image", mediaType: "image/jpeg" },
  jpeg: { kind: "jpeg", category: "image", mediaType: "image/jpeg" },
  webp: { kind: "webp", category: "image", mediaType: "image/webp" },
  gif: { kind: "gif", category: "image", mediaType: "image/gif" },

  // Audio formats OpenRouter accepts (sent base64-encoded)
  mp3: { kind: "mp3", category: "audio", mediaType: "audio/mpeg" },
  wav: { kind: "wav", category: "audio", mediaType: "audio/wav" },
  m4a: { kind: "m4a", category: "audio", mediaType: "audio/x-m4a" },
  aac: { kind: "aac", category: "audio", mediaType: "audio/aac" },
  ogg: { kind: "ogg", category: "audio", mediaType: "audio/ogg" },
  flac: { kind: "flac", category: "audio", mediaType: "audio/flac" },
  aiff: { kind: "aiff", category: "audio", mediaType: "audio/aiff" },

  // Video formats OpenRouter accepts
  mp4: { kind: "mp4", category: "video", mediaType: "video/mp4" },
  webm: { kind: "webm", category: "video", mediaType: "video/webm" },
  mov: { kind: "mov", category: "video", mediaType: "video/quicktime" },
  mpeg: { kind: "mpeg", category: "video", mediaType: "video/mpeg" },
};

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

// Value for the <input type="file" accept> attribute
export const UPLOAD_ACCEPT = Object.keys(FILE_KINDS)
  .map((ext) => `.${ext}`)
  .join(",");

// Templates can be any document or a PDF; each is turned into a DOCX shell for export
export const TEMPLATE_ACCEPT = Object.entries(FILE_KINDS)
  .filter(([, spec]) => spec.category === "document" || spec.category === "pdf")
  .map(([ext]) => `.${ext}`)
  .join(",");

export function fileKindFromName(fileName: string): FileKindSpec | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return FILE_KINDS[ext] ?? null;
}

export function fileKindFromKind(kind: string): FileKindSpec | null {
  return FILE_KINDS[kind] ?? null;
}

export function maxBytesFor(category: AttachmentCategory): number {
  return category === "document" ? MAX_DOCUMENT_BYTES : MAX_MEDIA_BYTES;
}

// Short label shown under a file chip, e.g. "PDF · 240 KB"
export function describeFile(kind: string, sizeBytes: number): string {
  const kb = Math.max(1, Math.round(sizeBytes / 1024));
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
  return `${kind.toUpperCase()} · ${size}`;
}
