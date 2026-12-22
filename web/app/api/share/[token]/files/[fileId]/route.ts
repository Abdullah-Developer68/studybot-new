import { and, eq, isNull } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { db } from "@/drizzle";
import { assignments, shareLinks } from "@/drizzle/schema";
import { openAssignment } from "@/lib/assignment-docs";
import { imageResponse } from "@/lib/image-response";
import { fileIdsIn } from "@/lib/stored-files";
import { isValidUuid } from "@/lib/utils";

type RouteCtx = { params: Promise<{ token: string; fileId: string }> };

// Shows a picture of a shared assignment. Only pictures that document uses can be opened.
export async function GET(_req: NextRequest, ctx: RouteCtx) {
  const { token, fileId } = await ctx.params;
  const [row] = isValidUuid(fileId)
    ? await db
        .select({ assignment: assignments })
        .from(shareLinks)
        .innerJoin(assignments, eq(assignments.id, shareLinks.assignmentId))
        .where(and(eq(shareLinks.token, token), isNull(shareLinks.revokedAt)))
        .limit(1)
    : [];
  const shown = row
    ? fileIdsIn((await openAssignment(row.assignment)).markdown ?? "")
    : [];
  if (!row || !shown.includes(fileId.toLowerCase())) {
    return Response.json(
      { error: { code: "NOT_FOUND", message: "Picture not found" } },
      { status: 404 },
    );
  }
  return imageResponse(fileId, row.assignment.userId);
}
