import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { templateFields } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";
import { sampleDoc } from "@/lib/assignment-docs";
import { loadDocImages, loadTemplate } from "@/lib/export/load";
import { renderExport } from "@/lib/export/render";
import { fileResponse } from "@/lib/export/response";
import {
  templateFieldsSchema,
  templatePageSetupSchema,
} from "@/lib/template-schema";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ id: string }> };

export const maxDuration = 120;

// What the editor shows right now, saved or not
const draftSchema = z.object({
  markdown: z.string().max(1_000_000),
  pageSetup: templatePageSetupSchema,
  fields: templateFieldsSchema,
});

const refuse = (code: string, message: string, status: number) =>
  Response.json({ error: { code, message } }, { status });

const TITLE = "Title of your assignment";

// A PDF of a sample assignment in this template
export const POST = withSession<RouteCtx>(async (req, ctx, session) => {
  const { id } = await ctx.params;
  if (!isValidUuid(id)) return refuse("NOT_FOUND", "Template not found", 404);
  const body = await req.json().catch(() => ({}));
  const parsed = draftSchema.optional().safeParse(body?.draft);
  if (!parsed.success) return refuse("BAD_REQUEST", "Invalid template", 400);

  const draft = parsed.data;
  const fields =
    draft?.fields ??
    (await db
      .select({
        key: templateFields.key,
        label: templateFields.label,
        fillFrom: templateFields.fillFrom,
      })
      .from(templateFields)
      .where(eq(templateFields.templateId, id))
      .orderBy(asc(templateFields.position)));
  // Fields only the student can fill show their label
  const values = Object.fromEntries(
    fields
      .filter((f) =>
        ["instructor", "university", "custom"].includes(f.fillFrom),
      )
      .map((f) => [f.key, f.label]),
  );
  try {
    const template = await loadTemplate(
      id,
      session.user.id,
      { title: TITLE, course: "Course", values },
      draft,
    );
    if (!template) return refuse("NOT_FOUND", "Template not found", 404);
    const doc = await sampleDoc(TITLE, template);
    const bytes = await renderExport({
      title: TITLE,
      doc,
      template,
      images: await loadDocImages(doc, session.user.id),
      format: "pdf",
    });
    return fileResponse(bytes, template.name, "pdf", true);
  } catch (err) {
    console.error(`[templates/preview] ${id} failed:`, err);
    return refuse("PREVIEW_FAILED", "The preview could not be created.", 500);
  }
});
