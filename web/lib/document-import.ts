import "server-only";
import { inArray } from "drizzle-orm";
import { unzipSync } from "fflate";
import { db } from "@/drizzle";
import { files } from "@/drizzle/schema";
import {
  imageAddress,
  imageIdOf,
  normalizeImage,
  storeImage,
} from "@/lib/document-images";
import { docxToPdf, sofficeConvert } from "@/lib/docx-to-pdf";
import { fileKindFromKind } from "@/lib/file-kinds";
import { documentToMarkdown } from "@/lib/file-parser";
import { docxLayout, readDocxSource } from "@/lib/layout/docx-source";
import { pdfToDocx } from "@/lib/layout/pdf-docx";
import { pdfLayout, readPdfSource } from "@/lib/layout/pdf-source";
import { deleteUserFile, uploadUserFile } from "@/lib/storage";
import type { AttachmentKind } from "@/types/chat";
import type { DocumentLayout } from "@/types/layout";

// Turns an uploaded file into an editable document: Markdown for the text, and the file itself
// kept beside it for the layout.

export const DOCX_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// LibreOffice turns these into Word files without losing their layout
const VIA_WORD = new Set<AttachmentKind>(["odt", "rtf", "html"]);

export type ImportedDocument = {
  markdown: string;
  // Null for plain text formats, which have no layout to keep
  layout: DocumentLayout | null;
  sourceFileId: string | null;
  // Word copy of a PDF, or the Word file itself
  layoutFileId: string | null;
  docx: Uint8Array | null;
};

// Everything saved during one import, so a failure can take it all back
class Saved {
  private paths: string[] = [];
  private ids: string[] = [];
  private userId: string;

  constructor(userId: string) {
    this.userId = userId;
  }

  async file(params: {
    name: string;
    kind: AttachmentKind;
    bytes: Uint8Array;
    mediaType: string;
    text?: string;
  }): Promise<string> {
    const path = await uploadUserFile({
      userId: this.userId,
      fileName: params.name,
      bytes: Buffer.from(params.bytes),
      mediaType: params.mediaType,
    });
    this.paths.push(path);
    const [row] = await db
      .insert(files)
      .values({
        userId: this.userId,
        kind: params.kind,
        name: params.name,
        sizeBytes: params.bytes.byteLength,
        r2Key: path,
        extractedText: params.text,
        parseStatus: "ready",
      })
      .returning({ id: files.id });
    this.ids.push(row.id);
    return row.id;
  }

  async picture(
    id: string,
    name: string,
    bytes: Uint8Array,
    crop?: number[] | null,
  ) {
    const image = await normalizeImage(
      bytes,
      crop && { left: crop[0], top: crop[1], right: crop[2], bottom: crop[3] },
    );
    await storeImage({ userId: this.userId, id, name, image });
    this.ids.push(id);
  }

  async undo() {
    if (!this.ids.length) return;
    const rows = await db
      .delete(files)
      .where(inArray(files.id, this.ids))
      .returning({ path: files.r2Key })
      .catch(() => []);
    const paths = new Set([...this.paths, ...rows.map((r) => r.path)]);
    await Promise.all([...paths].map((p) => deleteUserFile(p).catch(() => {})));
  }
}

// Gives every picture of a file an address before the picture itself is saved
function addressBook() {
  const images: Record<string, string> = {};
  return {
    images,
    address: (key: string) =>
      (images[key] ??= imageAddress(crypto.randomUUID())),
  };
}

async function importDocx(bytes: Uint8Array, saved: Saved) {
  const { images, address } = addressBook();
  const source = await readDocxSource(bytes, address);
  const parts = unzipSync(bytes);
  await Promise.all(
    [...source.images].map(async ([key, { path, crop }]) => {
      const id = imageIdOf(images[key]);
      if (!id || !parts[path]) return;
      try {
        await saved.picture(id, path.split("/").pop()!, parts[path], crop);
      } catch (err) {
        console.error(`[document-import] picture ${path} was skipped:`, err);
      }
    }),
  );
  return { markdown: source.markdown, layout: docxLayout(source, images) };
}

async function importPdf(bytes: Uint8Array, saved: Saved) {
  const { images, address } = addressBook();
  const source = await readPdfSource(bytes, address);
  if (!source.units.some((u) => u.text.trim())) {
    throw new ImportError(
      "This PDF only holds scanned pages, so there is no text to edit.",
    );
  }
  const [built] = await Promise.all([
    pdfToDocx(source, address, docxToPdf, (b) => readPdfSource(b, address)),
    ...[...source.pictures].map(([key, picture]) => {
      const id = imageIdOf(images[key]);
      return id ? saved.picture(id, `${key}.png`, picture) : undefined;
    }),
  ]);
  return {
    markdown: source.markdown,
    layout: { ...pdfLayout(source, images), wordImages: built.images },
    docx: built.bytes,
  };
}

// A problem worth telling the user about in these words
export class ImportError extends Error {}

export async function importDocument(params: {
  userId: string;
  name: string;
  kind: AttachmentKind;
  bytes: Uint8Array;
}): Promise<
  ImportedDocument & {
    undo: () => Promise<void>;
    // Saves one more file that belongs to this import
    keep: (file: Parameters<Saved["file"]>[0]) => Promise<string>;
  }
> {
  const { userId, name, kind, bytes } = params;
  const saved = new Saved(userId);
  const own = {
    undo: () => saved.undo(),
    keep: (file: Parameters<Saved["file"]>[0]) => saved.file(file),
  };
  const base = name.replace(/\.[^.]+$/, "") || "document";
  const mediaType =
    fileKindFromKind(kind)?.mediaType ?? "application/octet-stream";
  try {
    if (kind === "pdf") {
      const { markdown, layout, docx } = await importPdf(bytes, saved);
      const [sourceFileId, layoutFileId] = await Promise.all([
        saved.file({ name, kind, bytes, mediaType, text: markdown }),
        saved.file({
          name: `${base}.docx`,
          kind: "docx",
          bytes: docx,
          mediaType: DOCX_TYPE,
        }),
      ]);
      return { markdown, layout, sourceFileId, layoutFileId, docx, ...own };
    }
    const converted = VIA_WORD.has(kind)
      ? await sofficeConvert(bytes, kind, "docx")
      : null;
    const docx =
      kind === "docx" ? bytes : converted ? new Uint8Array(converted) : null;
    if (docx) {
      const { markdown, layout } = await importDocx(docx, saved);
      const id = await saved.file({
        name: `${base}.docx`,
        kind: "docx",
        bytes: docx,
        mediaType: DOCX_TYPE,
        text: markdown,
      });
      return {
        markdown,
        layout,
        sourceFileId: id,
        layoutFileId: null,
        docx,
        ...own,
      };
    }
    return {
      markdown: await documentToMarkdown(Buffer.from(bytes), kind),
      layout: null,
      sourceFileId: null,
      layoutFileId: null,
      docx: null,
      ...own,
    };
  } catch (err) {
    await own.undo();
    throw err;
  }
}
