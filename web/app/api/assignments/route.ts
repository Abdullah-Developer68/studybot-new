import { z } from "zod";
import { withSession } from "@/lib/api-auth";
import { assignmentSummary, createAssignment } from "@/lib/assignment-docs";
import { listAssignments } from "@/lib/assignment-list";

const createAssignmentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  course: z.string().trim().max(40).nullable().optional(),
  templateId: z.string().uuid().nullable().optional(),
  chatId: z.string().uuid().nullable().optional(),
  wordTarget: z.number().int().min(100).max(50000).nullable().optional(),
  initialMarkdown: z.string().max(1_000_000).optional(),
});

export const GET = withSession(async (_req, _ctx, session) =>
  Response.json({ assignments: await listAssignments(session.user.id) }),
);

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createAssignmentSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid assignment payload" } },
      { status: 400 },
    );
  }

  const { row, doc, template } = await createAssignment({
    userId: session.user.id,
    title: parsed.data.title ?? "Untitled assignment",
    course: parsed.data.course || null,
    templateId: parsed.data.templateId,
    chatId: parsed.data.chatId,
    wordTarget: parsed.data.wordTarget ?? 1500,
    markdown: parsed.data.initialMarkdown,
  });

  return Response.json(
    {
      assignment: {
        ...assignmentSummary(row, doc, template?.name ?? null),
        doc,
      },
    },
    { status: 201 },
  );
});
