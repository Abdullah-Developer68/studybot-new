import "server-only";
import { and, asc, eq, gt, inArray, lt, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { db } from "@/drizzle";
import { creditGrants, creditLedger } from "@/drizzle/schema";
import { addMonths, currentPeriod } from "@/lib/billing-period";
import { PLAN_CREDITS } from "@/lib/plan-credits";
import type { UserPlan } from "@/lib/plans";

// Credits move in three steps, all grouped by one request id:
// reserve before the model call, then release the reserve and settle the real cost.

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type LedgerRow = typeof creditLedger.$inferInsert;

type Request = {
  userId: string;
  // Same id for reserve, release and settle
  requestId: string;
  reason: LedgerRow["reason"];
  messageId?: string;
};

// A request that never settled (server crash) gives its credits back after this
export const STALE_AFTER_MS = 10 * 60 * 1000;

export class InsufficientCreditsError extends Error {}

const isLive = gt(creditGrants.expiresAt, sql`now()`);

// Locks grants, soonest to expire first. The fixed order means two requests
// wait for each other instead of deadlocking.
async function lockGrants(tx: Tx, userId: string, filter = isLive) {
  return tx
    .select({
      id: creditGrants.id,
      source: creditGrants.source,
      periodStart: creditGrants.periodStart,
      remaining: creditGrants.remaining,
    })
    .from(creditGrants)
    .where(and(eq(creditGrants.userId, userId), filter))
    .orderBy(asc(creditGrants.expiresAt), asc(creditGrants.id))
    .for("update");
}

type Grant = Awaited<ReturnType<typeof lockGrants>>[number];

// Collects changes to locked grants, then writes them in one go
class CreditChanges {
  private rows: LedgerRow[] = [];
  private changed = new Set<Grant>();

  constructor(private grants: Grant[]) {}

  private add(grant: Grant, row: Omit<LedgerRow, "grantId">) {
    grant.remaining += row.delta;
    this.changed.add(grant);
    this.rows.push({ ...row, grantId: grant.id });
  }

  // Undoes one reserve row
  release(reserve: typeof creditLedger.$inferSelect) {
    const grant = this.grants.find((g) => g.id === reserve.grantId);
    if (!grant) return;
    this.add(grant, {
      userId: reserve.userId,
      kind: "release",
      delta: -reserve.delta,
      reason: reserve.reason,
      idempotencyKey: reserve.idempotencyKey,
      messageId: reserve.messageId,
    });
  }

  // Takes credits from the grants in order and returns what is still missing
  take(kind: "reserve" | "settle", amount: number, request: Request) {
    let missing = amount;
    for (const grant of this.grants) {
      const taken = Math.min(grant.remaining, missing);
      if (taken === 0) continue;
      missing -= taken;
      this.add(grant, {
        userId: request.userId,
        kind,
        delta: -taken,
        reason: request.reason,
        idempotencyKey: request.requestId,
        messageId: request.messageId,
      });
    }
    return missing;
  }

  async save(tx: Tx) {
    if (this.rows.length === 0) return;
    await Promise.all([
      ...[...this.changed].map((grant) =>
        tx
          .update(creditGrants)
          .set({ remaining: grant.remaining })
          .where(eq(creditGrants.id, grant.id)),
      ),
      tx.insert(creditLedger).values(this.rows),
    ]);
  }
}

// Locks the live grants, and adds this month's plan grant on first use
async function lockLiveGrants(tx: Tx, userId: string, plan: UserPlan) {
  const { monthly, rolloverMonths } = PLAN_CREDITS[plan.tier];
  const period = currentPeriod(plan.tier, plan.periodEnd, new Date());

  const grants = await lockGrants(tx, userId);
  const hasPlanGrant = grants.some(
    (grant) =>
      grant.source === "plan" &&
      grant.periodStart.getTime() === period.start.getTime(),
  );
  if (hasPlanGrant) return grants;

  // The unique index keeps it to one grant when two requests get here together
  const [added] = await tx
    .insert(creditGrants)
    .values({
      userId,
      source: "plan",
      amount: monthly,
      remaining: monthly,
      periodStart: period.start,
      expiresAt: addMonths(period.end, rolloverMonths),
    })
    .onConflictDoNothing()
    .returning({ id: creditGrants.id });
  if (added) {
    await tx.insert(creditLedger).values({
      userId,
      grantId: added.id,
      kind: "grant",
      delta: monthly,
      reason: "monthly_grant",
    });
  }
  return lockGrants(tx, userId);
}

// Reservations whose request died before it could settle
function findStaleReserves(tx: Tx, userId: string) {
  const done = alias(creditLedger, "done");
  return tx
    .select()
    .from(creditLedger)
    .where(
      and(
        eq(creditLedger.userId, userId),
        eq(creditLedger.kind, "reserve"),
        lt(creditLedger.createdAt, new Date(Date.now() - STALE_AFTER_MS)),
        notExists(
          tx
            .select({ id: done.id })
            .from(done)
            .where(
              and(
                eq(done.idempotencyKey, creditLedger.idempotencyKey),
                eq(done.grantId, creditLedger.grantId),
                eq(done.kind, "release"),
              ),
            ),
        ),
      ),
    );
}

// Holds the highest possible cost before the model is called.
// Throws InsufficientCreditsError, which rolls the whole transaction back.
export async function reserveCredits(
  tx: Tx,
  request: Request & { plan: UserPlan; amount: number },
) {
  const grants = await lockLiveGrants(tx, request.userId, request.plan);
  const changes = new CreditChanges(grants);

  // Read after the lock, so two requests can not both give them back
  for (const reserve of await findStaleReserves(tx, request.userId)) {
    changes.release(reserve);
  }

  const missing = changes.take("reserve", request.amount, request);
  if (missing > 0) throw new InsufficientCreditsError();
  await changes.save(tx);
}

// Gives the reserve back and charges the real cost. A cost of 0 is a refund.
// Returns false if the request was already settled.
export async function settleCredits(
  tx: Tx,
  request: Request & { cost: number },
) {
  const isThisRequest = eq(creditLedger.idempotencyKey, request.requestId);

  // Reserved grants can expire while the model answers, so lock those too
  const grants = await lockGrants(
    tx,
    request.userId,
    or(
      isLive,
      inArray(
        creditGrants.id,
        tx
          .select({ id: creditLedger.grantId })
          .from(creditLedger)
          .where(isThisRequest),
      ),
    ),
  );

  // Read after the lock, so two settles can not both pass
  const rows = await tx.select().from(creditLedger).where(isThisRequest);
  const reserves = rows.filter((row) => row.kind === "reserve");
  const isSettled = rows.some((row) => row.kind === "release");
  if (reserves.length === 0 || isSettled) return false;

  const changes = new CreditChanges(grants);
  for (const reserve of reserves) changes.release(reserve);
  const missing = changes.take("settle", request.cost, request);
  if (missing > 0) {
    console.error(
      `[credits] ${missing} credits not covered for ${request.requestId}`,
    );
  }
  await changes.save(tx);
  return true;
}
