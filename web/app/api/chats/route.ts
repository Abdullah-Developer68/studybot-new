import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { chats } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

const createChatSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  course: z.string().trim().max(40).nullable().optional(),
});

export const GET = withSession(async (_req, _ctx, session) => {
  const rows = await db
    .select()
    .from(chats)
    .where(eq(chats.userId, session.user.id))
    .orderBy(desc(chats.pinnedAt), desc(chats.updatedAt));

  return Response.json({
    chats: rows.map((c) => ({
      id: c.id,
      title: c.title,
      course: c.course,
      pinnedAt: c.pinnedAt ? c.pinnedAt.toISOString() : null,
      updatedAt: c.updatedAt.toISOString(),
    })),
  });
});

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createChatSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid chat payload" } },
      { status: 400 },
    );
  }

  const [created] = await db
    .insert(chats)
    .values({
      userId: session.user.id,
      title: parsed.data.title ?? "New chat",
      course: parsed.data.course ?? null,
    })
    .returning();

  return Response.json(
    {
      chat: {
        id: created.id,
        title: created.title,
        course: created.course,
        pinnedAt: null,
        updatedAt: created.updatedAt.toISOString(),
      },
    },
    { status: 201 },
  );
});
