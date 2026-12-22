import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { files } from "@/drizzle/schema";
import { downloadUserFile } from "@/lib/storage";

// Kinds that are safe to show from this site. SVG and HTML could run scripts, so they aren't.
const SHOWN: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

const missing = () =>
  Response.json(
    { error: { code: "NOT_FOUND", message: "Picture not found" } },
    { status: 404 },
  );

// Sends one of a user's stored pictures
export async function imageResponse(
  fileId: string,
  ownerId: string,
): Promise<Response> {
  const [file] = await db
    .select({ kind: files.kind, path: files.r2Key })
    .from(files)
    .where(and(eq(files.id, fileId), eq(files.userId, ownerId)))
    .limit(1);
  const type = file && SHOWN[file.kind];
  if (!type) return missing();
  try {
    const bytes = await downloadUserFile(file.path);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
        // A picture never changes under its id
        "Cache-Control": "private, max-age=604800, immutable",
      },
    });
  } catch (err) {
    console.error(`[files] picture ${fileId} could not be read:`, err);
    return missing();
  }
}
