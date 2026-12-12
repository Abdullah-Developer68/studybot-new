import { db } from "@/drizzle";
import { files, templateFields, templates } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { extractUploadedFileText } from "@/lib/document";
import type { TemplateCategory, TemplatePageSetup } from "@/types/template";

export const POST = withSession(async (req, _ctx, session) => {
  const formData = await req.formData();
  const file = formData.get("file");
  const category = (formData.get("category")?.toString() ||
    "essay") as TemplateCategory;
  const customName = formData.get("name")?.toString().trim();

  if (!(file instanceof File)) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "No template file uploaded" } },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const extracted = await extractUploadedFileText(file.name, buffer);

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
