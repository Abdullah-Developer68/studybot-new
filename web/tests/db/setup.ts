import { and, eq, inArray } from "drizzle-orm";

// These tests use the dev database in web/.env. Each file keeps track of the
// rows it makes and removes only those, so files can run at the same time.
const userIds: string[] = [];
const planIds: string[] = [];

if (!process.env.DATABASE_URL) process.loadEnvFile(".env");

export async function loadDb() {
  const { db } = await import("@/drizzle");
  const schema = await import("@/drizzle/schema");
  return { db, schema };
}

export async function createUser() {
  const { db, schema } = await loadDb();
  const [user] = await db
    .insert(schema.users)
    .values({ name: "Test", email: `${crypto.randomUUID()}@db-test.invalid` })
    .returning({ id: schema.users.id });
  userIds.push(user.id);
  return user.id;
}

// Puts a user on a paid plan, the way the billing webhook will later
export async function subscribe(
  userId: string,
  tier: "lite" | "pro" | "ultra",
) {
  const { db, schema } = await loadDb();
  const { plans, subscriptions } = schema;
  const [added] = await db
    .insert(plans)
    .values({ polarProductId: crypto.randomUUID(), tier, interval: "month" })
    .onConflictDoNothing()
    .returning();
  if (added) planIds.push(added.polarProductId);
  const [plan] = added
    ? [added]
    : await db
        .select()
        .from(plans)
        .where(and(eq(plans.tier, tier), eq(plans.interval, "month")));

  await db.insert(subscriptions).values({
    userId,
    polarSubscriptionId: crypto.randomUUID(),
    polarProductId: plan.polarProductId,
    status: "active",
    currentPeriodEnd: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
  });
}

export async function cleanUp() {
  const { db, schema } = await loadDb();
  if (userIds.length > 0) {
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
  }
  if (planIds.length > 0) {
    await db
      .delete(schema.plans)
      .where(inArray(schema.plans.polarProductId, planIds));
  }
  await db.$client.end();
}

// Postgres error code of a rejected query, wherever Drizzle put it
export function pgCode(error: unknown): string | undefined {
  const { code, cause } = (error ?? {}) as { code?: string; cause?: unknown };
  return code ?? (cause ? pgCode(cause) : undefined);
}
