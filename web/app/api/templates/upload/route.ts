import { db } from "@/drizzle";
import { files, templateFields, templates } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { extractUploadedFileText } from "@/lib/document";
import type { TemplateCategory, TemplatePageSetup } from "@/types/template";

const VALID_CATEGORIES = new Set<TemplateCategory>([
  "essay",
  "lab_report",
  "report",
  "cover_page",
]);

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
  const rawCategory = formData.get("category")?.toString() || "essay";
  const category: TemplateCategory = VALID_CATEGORIES.has(
    rawCategory as TemplateCategory,
  )
    ? (rawCategory as TemplateCategory)
    : "essay";
  const customName = formData.get("name")?.toString().trim();

  if (!(file instanceof File)) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No template file uploaded" } },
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
          message: "Could not read the uploaded template file",
        },
      },
      { status: 400 },
    );
  }

  const [savedFile] = await db
    .insert(files)
    .values({
      userId: session.user.id,
      kind: extracted.kind as typeof files.$inferInsert.kind,
      name: file.name,
      sizeBytes: file.size,
      r2Key: `template/${session.user.id}/${crypto.randomUUID()}-${file.name}`,
      extractedText: extracted.text,
      parseStatus: "ready",
    })
    .returning();

  const name =
    customName ||
    file.name.replace(/\.(docx|pdf|md|txt)$/i, "") ||
    "Uploaded template";

  const pageSetup: TemplatePageSetup = {
    paper: "A4",
    margins: "2.54 cm",
    lineSpacing: "Double",
    font: "Times New Roman",
    fontSize: 12,
    headerLeft: "",
    headerRight: "1",
    footerLeft: "",
    footerRight: "",
  };

  const [created] = await db
    .insert(templates)
    .values({
      userId: session.user.id,
      name,
      description: `Imported from ${file.name}`,
      category,
      sourceFileId: savedFile.id,
      body: { markdown: extracted.text || `# {{paper_title}}\n\n` },
      pageSetup,
      starred: false,
    })
    .returning();

  const [field] = await db
    .insert(templateFields)
    .values({
      templateId: created.id,
      key: "paper_title",
      label: "Paper title",
      fillFrom: "assignment_title",
      required: true,
      position: 0,
    })
    .returning();

  return Response.json(
    {
      template: {
        id: created.id,
        userId: created.userId,
        name: created.name,
        description: created.description,
        category: created.category,
        body: { markdown: extracted.text || `# {{paper_title}}\n\n` },
        pageSetup,
        starred: false,
        isDefault: false,
        usageCount: 0,
        fields: field ? [field] : [],
        updatedAt: created.updatedAt.toISOString(),
      },
    },
    { status: 201 },
  );
});
