import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/drizzle";
import { users } from "@/drizzle/schema";
import { auth } from "@/lib/auth";
import { ensureUserWorkspaceSeeded } from "@/lib/seed";

const DEMO_EMAIL = "sara@uni.edu";
const DEMO_PASSWORD = "StudyBot2026!";
const DEMO_NAME = "Sara Malik";

// One-click demo login for testing the full prototype end-to-end
export async function POST() {
  try {
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, DEMO_EMAIL))
      .limit(1);

    if (existing.length === 0) {
      const created = await auth.api.signUpEmail({
        body: {
          name: DEMO_NAME,
          email: DEMO_EMAIL,
          password: DEMO_PASSWORD,
        },
        headers: await headers(),
      });
      if (created?.user?.id) {
        await db
          .update(users)
          .set({ emailVerified: true, planTier: "pro" })
          .where(eq(users.id, created.user.id));
        await ensureUserWorkspaceSeeded(created.user.id);
      }
      return Response.json({ ok: true, email: DEMO_EMAIL });
    }

    await auth.api.signInEmail({
      body: {
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
      },
      headers: await headers(),
    });
    await ensureUserWorkspaceSeeded(existing[0].id);

    return Response.json({ ok: true, email: DEMO_EMAIL });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Demo sign-in failed";
    return Response.json(
      { error: { code: "DEMO_AUTH_FAILED", message: msg } },
      { status: 500 },
    );
  }
}
