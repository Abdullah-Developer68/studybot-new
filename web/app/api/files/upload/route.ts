import { db } from "@/drizzle";
import { files } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { describeFile, fileKindFromName, maxBytesFor } from "@/lib/file-kinds";
import { documentToMarkdown } from "@/lib/file-parser";
import { deleteUserFile, uploadUserFile } from "@/lib/storage";
import type { Attachment } from "@/types/chat";

// Stores the raw file in Supabase Storage and, for documents and PDFs, its Markdown
export const POST = withSession(async (req, _ctx, session) => {
  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return Response.json(
      {
        error: { code: "BAD_REQUEST", message: "Invalid multipart form data" },
      },
      { status: 400 },
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No file uploaded" } },
      { status: 400 },
    );
  }

  const spec = fileKindFromName(file.name);
  if (!spec) {
    return Response.json(
      {
        error: {
          code: "UNSUPPORTED_TYPE",
          message: "This file type isn't supported",
        },
      },
      { status: 400 },
    );
  }

  const maxBytes = maxBytesFor(spec.category);
  if (file.size > maxBytes) {
    return Response.json(
      {
        error: {
          code: "TOO_LARGE",
          message: `Max file size is ${maxBytes / (1024 * 1024)} MB`,
        },
      },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Documents must parse; a PDF that fails still works because the raw file goes to the model
  let markdown: string | null = null;
  if (spec.category === "document" || spec.category === "pdf") {
    try {
      markdown = await documentToMarkdown(buffer, spec.kind);
    } catch (err) {
      console.error(`[files/upload] parse failed for ${file.name}:`, err);
      if (spec.category === "document") {
        return Response.json(
          {
            error: {
              code: "PARSE_FAILED",
              message: "Could not read the uploaded file",
            },
          },
          { status: 400 },
        );
      }
    }
  }

  let storagePath: string;
  try {
    storagePath = await uploadUserFile({
      userId: session.user.id,
      fileName: file.name,
      bytes: buffer,
      mediaType: spec.mediaType,
    });
  } catch (err) {
    console.error(`[files/upload] storage upload failed:`, err);
    return Response.json(
      {
        error: {
          code: "STORAGE_FAILED",
          message: "Could not save the file. Please try again.",
        },
      },
      { status: 500 },
    );
  }

  const needsParse = spec.category === "document" || spec.category === "pdf";
  try {
    const [saved] = await db
      .insert(files)
      .values({
        userId: session.user.id,
        kind: spec.kind,
        name: file.name,
        sizeBytes: file.size,
        r2Key: storagePath,
        extractedText: markdown,
        parseStatus: needsParse && markdown === null ? "failed" : "ready",
      })
      .returning();

    const attachment: Attachment = {
      id: saved.id,
      name: saved.name,
      kind: spec.kind,
      meta: describeFile(spec.kind, saved.sizeBytes),
    };
    return Response.json({ file: attachment }, { status: 201 });
  } catch (err) {
    // Don't leave an orphaned object behind when the row can't be saved
    await deleteUserFile(storagePath).catch(() => {});
    throw err;
  }
});
