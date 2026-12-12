import { randomBytes } from "crypto";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/drizzle";
import { assignments, chats, shareLinks } from "@/drizzle/schema";
import { withSession } from "@/lib/api-auth";

const createShareSchema = z
  .object({
    chatId: z.string().uuid().optional(),
    assignmentId: z.string().uuid().optional(),
  })
  .refine((d) => Boolean(d.chatId) !== Boolean(d.assignmentId), {
    message: "Provide either chatId or assignmentId",
  });

export const POST = withSession(async (req, _ctx, session) => {
  const body = await req.json().catch(() => ({}));
  const parsed = createShareSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid share target" } },
      { status: 400 },
    );
  }

  const userId = session.user.id;
  if (parsed.data.chatId) {
    const [owned] = await db
      .select({ id: chats.id })
      .from(chats)
      .where(and(eq(chats.id, parsed.data.chatId), eq(chats.userId, userId)))
      .limit(1);
    if (!owned) {
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Chat not found" } },
        { status: 404 },
      );
    }

    const [existing] = await db
      .select({ token: shareLinks.token })
      .from(shareLinks)
      .where(
        and(
          eq(shareLinks.chatId, parsed.data.chatId),
          isNull(shareLinks.revokedAt),
        ),
      )
      .limit(1);

    if (existing) {
      return Response.json({
        token: existing.token,
        url: `/share/${existing.token}`,
      });
    }
  } else if (parsed.data.assignmentId) {
    const [owned] = await db
      .select({ id: assignments.id })
      .from(assignments)
      .where(
        and(
          eq(assignments.id, parsed.data.assignmentId),
          eq(assignments.userId, userId),
        ),
      )
      .limit(1);
    if (!owned) {
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Assignment not found" } },
        { status: 404 },
      );
    }

    const [existing] = await db
      .select({ token: shareLinks.token })
      .from(shareLinks)
      .where(
        and(
          eq(shareLinks.assignmentId, parsed.data.assignmentId),
          isNull(shareLinks.revokedAt),
        ),
      )
      .limit(1);

    if (existing) {
      return Response.json({
        token: existing.token,
        url: `/share/${existing.token}`,
      });
    }
  }

  const token = randomBytes(12).toString("base64url");
  await db.insert(shareLinks).values({
    token,
    chatId: parsed.data.chatId ?? null,
    assignmentId: parsed.data.assignmentId ?? null,
    createdBy: userId,
  });

  return Response.json({ token, url: `/share/${token}` }, { status: 201 });
});
