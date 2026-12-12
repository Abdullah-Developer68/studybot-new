import { and, asc, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/drizzle";
import { assignments, chats, messages, shareLinks } from "@/drizzle/schema";

type RouteCtx = { params: Promise<{ token: string }> };

// Public read-only endpoint for shared chats and assignments
export async function GET(_req: NextRequest, ctx: RouteCtx) {
  const { token } = await ctx.params;

  const [link] = await db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.token, token), isNull(shareLinks.revokedAt)))
    .limit(1);

  if (!link) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Share link not found" } },
      { status: 404 },
    );
  }

  if (link.chatId) {
    const [chat] = await db
      .select()
      .from(chats)
      .where(eq(chats.id, link.chatId))
      .limit(1);
    if (!chat) {
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Chat not found" } },
        { status: 404 },
      );
    }
    const msgs = await db
      .select()
      .from(messages)
      .where(eq(messages.chatId, chat.id))
      .orderBy(asc(messages.createdAt));

    return Response.json({
      kind: "chat",
      title: chat.title,
      course: chat.course,
      messages: msgs.map((m) => ({
        id: m.id,
        role: m.role,
        text: Array.isArray(m.parts)
          ? (m.parts as Array<{ type: string; text?: string }>)
              .filter((p) => p.type === "text" && p.text)
              .map((p) => p.text)
              .join("\n\n")
          : "",
      })),
    });
  }

  if (link.assignmentId) {
    const [assignment] = await db
      .select()
      .from(assignments)
      .where(eq(assignments.id, link.assignmentId))
      .limit(1);
    if (!assignment) {
      return Response.json(
        { error: { code: "NOT_FOUND", message: "Assignment not found" } },
        { status: 404 },
      );
    }
    return Response.json({
      kind: "assignment",
      title: assignment.title,
      course: assignment.course,
      doc: assignment.doc,
      aiScore: assignment.aiScore,
    });
  }

  return Response.json(
    { error: { code: "NOT_FOUND", message: "Invalid share link" } },
    { status: 404 },
  );
}
