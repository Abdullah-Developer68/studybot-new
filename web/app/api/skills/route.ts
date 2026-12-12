import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { skills } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

const createSkillSchema = z.object({
  name: z.string().trim().min(1).max(80),
  command: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9-]+$/),
  instructions: z.string().trim().min(1).max(4000),
});

export const GET = withSession(async (_req, _ctx, session) => {
  const rows = await db
    .select()
    .from(skills)
    .where(eq(skills.userId, session.user.id))
    .orderBy(desc(skills.createdAt));

  return Response.json({
    skills: rows.map((s) => ({
      id: s.id,
      name: s.name,
      command: s.command,
      description: s.instructions.split("\n")[0],
      instructions: s.instructions,
    })),
  });
});

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createSkillSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid skill fields" } },
      { status: 400 },
    );
  }

  try {
    const [created] = await db
      .insert(skills)
      .values({
        userId: session.user.id,
        name: parsed.data.name,
        command: parsed.data.command,
        instructions: parsed.data.instructions,
      })
      .returning();

    return Response.json(
      {
        skill: {
          id: created.id,
          name: created.name,
          command: created.command,
          description: created.instructions.split("\n")[0],
          instructions: created.instructions,
          isNew: true,
        },
      },
      { status: 201 },
    );
  } catch {
    return Response.json(
      {
        error: {
          code: "CONFLICT",
          message: "A skill with that /command already exists.",
        },
      },
      { status: 409 },
    );
  }
});
