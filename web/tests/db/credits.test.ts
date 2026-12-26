import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq, sql } from "drizzle-orm";
import type { UserPlan } from "@/lib/plans";
import { cleanUp, createUser, loadDb } from "./setup";

const FREE: UserPlan = { tier: "free", periodEnd: null };
after(cleanUp);

async function balance(userId: string) {
  const { db, schema } = await loadDb();
  const [grants] = await db
    .select({ left: sql<number>`sum(${schema.creditGrants.remaining})::int` })
    .from(schema.creditGrants)
    .where(eq(schema.creditGrants.userId, userId));
  const [ledger] = await db
    .select({ left: sql<number>`sum(${schema.creditLedger.delta})::int` })
    .from(schema.creditLedger)
    .where(eq(schema.creditLedger.userId, userId));
  // The history must always explain the balance
  assert.equal(ledger.left, grants.left);
  return grants.left;
}

async function reserve(userId: string, amount: number, plan = FREE) {
  const { db } = await loadDb();
  const { reserveCredits } = await import("@/lib/credits");
  const requestId = crypto.randomUUID();
  await db.transaction((tx) =>
    reserveCredits(tx, { userId, plan, requestId, amount, reason: "chat" }),
  );
  return requestId;
}

async function settle(userId: string, requestId: string, cost: number) {
  const { db } = await loadDb();
  const { settleCredits } = await import("@/lib/credits");
  return db.transaction((tx) =>
    settleCredits(tx, { userId, requestId, cost, reason: "chat" }),
  );
}

// Each test has its own users, so they can overlap
describe("credits", { concurrency: 4 }, () => {
  it("reserve holds credits, settle charges only the real cost", async () => {
    const userId = await createUser();
    const requestId = await reserve(userId, 8);
    assert.equal(await balance(userId), 142);
    assert.equal(await settle(userId, requestId, 2), true);
    assert.equal(await balance(userId), 148);
    // A second settle changes nothing
    assert.equal(await settle(userId, requestId, 2), false);
    assert.equal(await balance(userId), 148);
  });

  it("a cost of 0 gives everything back", async () => {
    const userId = await createUser();
    const requestId = await reserve(userId, 100);
    await settle(userId, requestId, 0);
    assert.equal(await balance(userId), 150);
  });

  it("requests at the same time can not overspend", async () => {
    const { InsufficientCreditsError } = await import("@/lib/credits");
    const userId = await createUser();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => reserve(userId, 40)),
    );
    const refused = results.filter((r) => r.status === "rejected");
    assert.equal(results.length - refused.length, 3);
    for (const { reason } of refused) {
      assert.ok(reason instanceof InsufficientCreditsError, String(reason));
    }
    assert.equal(await balance(userId), 30);
  });

  it("two settles at the same time charge once", async () => {
    const userId = await createUser();
    const requestId = await reserve(userId, 20);
    const results = await Promise.all([
      settle(userId, requestId, 5),
      settle(userId, requestId, 5),
    ]);
    assert.deepEqual(results.sort(), [false, true]);
    assert.equal(await balance(userId), 145);
  });

  it("credits that expire first are used first, expired ones never", async () => {
    const { db, schema } = await loadDb();
    const userId = await createUser();
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);
    const plan: UserPlan = { tier: "lite", periodEnd: inDays(20) };
    const grant = (remaining: number, expiresAt: Date) => ({
      userId,
      source: "topup" as const,
      amount: remaining,
      remaining,
      periodStart: inDays(-30),
      expiresAt,
    });
    const [soon, expired] = await db
      .insert(schema.creditGrants)
      .values([grant(10, inDays(1)), grant(500, inDays(-1))])
      .returning({ id: schema.creditGrants.id });

    await reserve(userId, 25, plan);
    const rows = await db
      .select()
      .from(schema.creditGrants)
      .where(eq(schema.creditGrants.userId, userId));
    const left = (id: string) => rows.find((r) => r.id === id)?.remaining;
    assert.equal(left(soon.id), 0);
    assert.equal(left(expired.id), 500);
    const planGrant = rows.find((r) => r.source === "plan");
    assert.equal(planGrant?.amount, 5000);
    assert.equal(planGrant?.remaining, 4985);
  });

  it("a reservation that never settled is given back later", async () => {
    const { db, schema } = await loadDb();
    const userId = await createUser();
    const dead = await reserve(userId, 100);
    await db
      .update(schema.creditLedger)
      .set({ createdAt: new Date(Date.now() - 11 * 60 * 1000) })
      .where(eq(schema.creditLedger.idempotencyKey, dead));
    await reserve(userId, 120);
    assert.equal(await balance(userId), 30);
    // The dead request can not be charged after its credits went back
    assert.equal(await settle(userId, dead, 5), false);
  });
});
