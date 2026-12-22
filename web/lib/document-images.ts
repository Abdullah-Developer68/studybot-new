import "server-only";
import type { JSONContent } from "@tiptap/core";
import { and, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/drizzle";
import { files } from "@/drizzle/schema";
import type { ImageData, ImageMap } from "@/lib/layout/docx-writer";
import {
  deleteUserFile,
  downloadUserFile,
  uploadUserFile,
} from "@/lib/storage";

// Pictures of documents. Each is stored once as PNG or JPEG and addressed as /api/files/<id>,
// which is what a document's Markdown holds.

const MAX_SIDE = 2400;
const ADDRESS =
  /^\/api\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export const imageAddress = (id: string) => `/api/files/${id}`;

export function imageIdOf(src: string): string | null {
  return src.match(ADDRESS)?.[1].toLowerCase() ?? null;
}

type Crop = { left: number; top: number; right: number; bottom: number };

// Turns any picture into one that Word, PDFs and browsers all show, upright and not too large
export async function normalizeImage(
  bytes: Uint8Array,
  crop?: Crop | null,
): Promise<ImageData> {
  let image = sharp(bytes, {
    animated: false,
    limitInputPixels: 80_000_000,
  }).rotate();
  if (crop) {
    const turned = await image.toBuffer({ resolveWithObject: true });
    const { width, height } = turned.info;
    const left = Math.round(width * crop.left);
    const top = Math.round(height * crop.top);
    image = sharp(turned.data).extract({
      left,
      top,
      width: Math.max(1, Math.round(width * (1 - crop.right)) - left),
      height: Math.max(1, Math.round(height * (1 - crop.bottom)) - top),
    });
  }
  image = image.resize({
    width: MAX_SIDE,
    height: MAX_SIDE,
    fit: "inside",
    withoutEnlargement: true,
  });
  const { format, hasAlpha } = await sharp(bytes, {
    animated: false,
  }).metadata();
  const jpeg = format === "jpeg" && !hasAlpha;
  const { data, info } = await (
    jpeg ? image.jpeg({ quality: 92 }) : image.png()
  ).toBuffer({ resolveWithObject: true });
  return {
    bytes: new Uint8Array(data),
    ext: jpeg ? "jpeg" : "png",
    width: info.width,
    height: info.height,
  };
}

// Saves a picture under an id chosen by the caller, so a document can name it beforehand
export async function storeImage(params: {
  userId: string;
  id: string;
  name: string;
  image: ImageData;
}): Promise<void> {
  const { userId, id, image } = params;
  const name = `${params.name.replace(/\.[^.]+$/, "") || "image"}.${image.ext === "jpeg" ? "jpg" : "png"}`;
  const path = await uploadUserFile({
    userId,
    fileName: name,
    bytes: Buffer.from(image.bytes),
    mediaType: `image/${image.ext}`,
  });
  try {
    await db.insert(files).values({
      id,
      userId,
      kind: image.ext === "jpeg" ? "jpg" : "png",
      name,
      sizeBytes: image.bytes.byteLength,
      r2Key: path,
      parseStatus: "ready",
    });
  } catch (err) {
    await deleteUserFile(path).catch(() => {});
    throw err;
  }
}

function sourcesIn(node: JSONContent, out = new Set<string>()): Set<string> {
  if (node.type === "image" && node.attrs?.src) out.add(String(node.attrs.src));
  node.content?.forEach((child) => sourcesIn(child, out));
  return out;
}

// Bytes of every picture a document uses, as far as they belong to this user. Pictures on
// other sites are not fetched: the server shouldn't open addresses a document names.
export async function loadImages(
  content: JSONContent,
  userId: string,
): Promise<ImageMap> {
  const out: ImageMap = new Map();
  const wanted = new Map<string, string>();
  for (const src of sourcesIn(content)) {
    const id = imageIdOf(src);
    if (id) {
      wanted.set(id, src);
      continue;
    }
    const inline = src.match(/^data:image\/[a-z+.-]+;base64,(.+)$/i)?.[1];
    if (!inline) continue;
    try {
      out.set(src, await normalizeImage(Buffer.from(inline, "base64")));
    } catch (err) {
      console.error("[document-images] unreadable inline picture:", err);
    }
  }
  if (!wanted.size) return out;
  const rows = await db
    .select({ id: files.id, path: files.r2Key })
    .from(files)
    .where(
      and(inArray(files.id, [...wanted.keys()]), eq(files.userId, userId)),
    );
  await Promise.all(
    rows.map(async (row) => {
      try {
        const bytes = await downloadUserFile(row.path);
        out.set(wanted.get(row.id)!, await normalizeImage(bytes));
      } catch (err) {
        // One lost picture shouldn't stop the export
        console.error(`[document-images] ${row.id} could not be read:`, err);
      }
    }),
  );
  return out;
}
