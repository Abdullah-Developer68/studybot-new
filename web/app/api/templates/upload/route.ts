import { db } from "@/drizzle";
import { templateFields, templates } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { fileKindFromName, MAX_DOCUMENT_BYTES } from "@/lib/file-kinds";
import { ImportError, importTemplate } from "@/lib/template-import";
import { templateItem } from "@/lib/template-item";
import type {
  TemplateBody,
  TemplateCategory,
  TemplatePageSetup,
} from "@/types/template";

export const maxDuration = 300;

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

  // Any document or PDF can be a template
  const spec = fileKindFromName(file.name);
  if (!spec || (spec.category !== "document" && spec.category !== "pdf")) {
    return Response.json(
      {
        error: {
          code: "UNSUPPORTED_TYPE",
          message: "Templates must be a document or PDF",
        },
      },
      { status: 400 },
    );
  }

  if (file.size > MAX_DOCUMENT_BYTES) {
    return Response.json(
      { error: { code: "TOO_LARGE", message: "Max file size is 10 MB" } },
      { status: 400 },
    );
  }

  const userId = session.user.id;
  let imported: Awaited<ReturnType<typeof importTemplate>>;
  try {
    imported = await importTemplate({
      userId,
      name: file.name,
      kind: spec.kind,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
  } catch (err) {
    console.error(`[templates/upload] ${spec.kind} failed:`, err);
    return Response.json(
      {
        error: {
          code: "PARSE_FAILED",
          message:
            err instanceof ImportError
              ? err.message
              : "Could not read the uploaded template file",
        },
      },
      { status: 400 },
    );
  }
  const { inspected, layout } = imported;

  const name =
    customName || file.name.replace(/\.[^.]+$/, "") || "Uploaded template";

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

  const body: TemplateBody = {
    markdown: imported.markdown || "# {{paper_title}}",
    hasContentSlot: inspected.hasContentSlot,
  };

  let created: typeof templates.$inferSelect;
  let fields: Array<typeof templateFields.$inferSelect>;
  try {
    ({ created, fields } = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(templates)
        .values({
          userId,
          name,
          description: `Imported from ${file.name}`,
          category,
          sourceFileId: imported.sourceFileId,
          docxFileId: imported.docxFileId,
          body,
          pageSetup,
          layout,
        })
        .returning();

      // Fields found in the file; a template without any still gets a title field
      const detected = inspected.fields.length
        ? inspected.fields
        : [
            {
              key: "paper_title",
              label: "Paper title",
              fillFrom: "assignment_title" as const,
            },
          ];
      const fields = await tx
        .insert(templateFields)
        .values(
          detected.map((f, position) => ({
            templateId: created.id,
            key: f.key,
            label: f.label,
            fillFrom: f.fillFrom,
            required: f.fillFrom === "assignment_title",
            position,
          })),
        )
        .onConflictDoNothing()
        .returning();
      return { created, fields };
    }));
  } catch (err) {
    console.error(`[templates/upload] saving template failed:`, err);
    await imported.undo();
    return Response.json(
      {
        error: {
          code: "SAVE_FAILED",
          message: "Could not save the template. Please try again.",
        },
      },
      { status: 500 },
    );
  }

  return Response.json(
    {
      template: templateItem(created, fields, {
        starred: false,
        isDefault: false,
      }),
    },
    { status: 201 },
  );
});
