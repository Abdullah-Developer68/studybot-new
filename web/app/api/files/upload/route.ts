import { db } from "@/drizzle";
import { files } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { extractUploadedFileText } from "@/lib/document";
import type { AttachmentKind } from "@/types/chat";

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

  if (file.size > 10 * 1024 * 1024) {
    return Response.json(
      { error: { code: "TOO_LARGE", message: "Max file size is 10 MB" } },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  let extracted: Awaited<ReturnType<typeof extractUploadedFileText>>;
  try {
    extracted = await extractUploadedFileText(file.name, buffer);
  } catch {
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

  const [saved] = await db
    .insert(files)
    .values({
      userId: session.user.id,
      kind: extracted.kind as typeof files.$inferInsert.kind,
      name: file.name,
      sizeBytes: file.size,
      r2Key: `local/${session.user.id}/${crypto.randomUUID()}-${file.name}`,
      extractedText: extracted.text,
      parseStatus: "ready",
    })
    .returning();

  return Response.json(
    {
      file: {
        id: saved.id,
        name: saved.name,
        kind: (saved.kind === "md" ? "docx" : saved.kind) as AttachmentKind,
        meta: extracted.pageHint,
        extractedText: extracted.text,
      },
    },
    { status: 201 },
  );
});
