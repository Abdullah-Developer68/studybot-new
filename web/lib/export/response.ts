import type { ExportFormat } from "./render";

const TYPES: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

function plainName(name: string): string {
  return (
    name
      .replace(/[^a-zA-Z0-9-_ ]+/g, "")
      .trim()
      .replace(/\s+/g, "-") || "assignment"
  );
}

export function fileResponse(
  bytes: Uint8Array,
  title: string,
  format: ExportFormat,
  inline = false,
): Response {
  // Titles in other alphabets keep their name in browsers that read filename*
  const full = encodeURIComponent(`${title.trim() || "assignment"}.${format}`);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": TYPES[format],
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${plainName(title)}.${format}"; filename*=UTF-8''${full.replace(/'/g, "%27")}`,
      "Cache-Control": "private, no-store",
    },
  });
}
