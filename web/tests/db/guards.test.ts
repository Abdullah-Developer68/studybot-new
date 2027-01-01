import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { eq, sql, type SQL } from "drizzle-orm";
import type { Tx } from "@/lib/credits";
import { cleanUp, createUser, loadDb, pgCode, subscribe } from "./setup";

const EMBER = "meta/muse-ember-1.1";
const LUNA = "openai/gpt-6-luna"; // lite
const ASTRA = "openai/gpt-6.3-astra"; // pro

after(cleanUp);

class Rollback extends Error {}

// Runs changes in a transaction that is always undone
async function inRollback(run: (tx: Tx) => Promise<void>) {
  const { db } = await loadDb();
  await db
    .transaction(async (tx) => {
      await run(tx);
      throw new Rollback();
    })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });
}

// Error code of one statement, or null when Postgres accepts it
async function codeOf(statement: SQL, asApp = false) {
  let code: string | null | undefined = null;
  await inRollback(async (tx) => {
    if (asApp) {
      await tx.execute(sql`GRANT studybot_app TO CURRENT_USER WITH SET TRUE`);
      await tx.execute(sql`SET LOCAL ROLE studybot_app`);
    }
    await tx.execute(statement);
  }).catch((error) => {
    code = pgCode(error) ?? String(error);
  });
  return code;
}

const CHECK_VIOLATION = "23514";
const NOT_ALLOWED = "42501";

// Each test has its own users, so they can overlap
describe("guards", { concurrency: 4 }, () => {
  it("check constraints refuse bad model rows", async () => {
    const update = (set: SQL, id = LUNA) =>
      codeOf(sql`UPDATE models SET ${set} WHERE id = ${id}`);
    const results = await Promise.all([
      update(sql`provider = 'mistral'`),
      update(sql`is_default = true`),
      update(sql`min_plan = 'free'`),
      update(sql`reasoning_efforts = '{low,extreme}'`),
      update(sql`free_reasoning_efforts = '{low}'`),
      update(sql`free_reasoning_efforts = '{none}'`, EMBER),
      update(sql`default_reasoning_effort = 'minimal'`),
      update(sql`reserve_credits = 0`),
    ]);
    assert.deepEqual(results, Array(8).fill(CHECK_VIOLATION));
    assert.equal(await update(sql`cost_tier = 2`), null);
  });

  it("the app role can read models but not change them", async () => {
    const results = await Promise.all([
      codeOf(sql`UPDATE models SET is_enabled = false`, true),
      codeOf(sql`DELETE FROM models`, true),
      codeOf(
        sql`INSERT INTO models (id, provider, name, cost_tier, reserve_credits) VALUES ('x', 'meta', 'x', 1, 1)`,
        true,
      ),
      codeOf(sql`DELETE FROM model_capabilities`, true),
      codeOf(sql`UPDATE credit_ledger SET delta = 0`, true),
    ]);
    assert.deepEqual(results, Array(5).fill(NOT_ALLOWED));
    assert.equal(await codeOf(sql`SELECT * FROM models`, true), null);
  });

  it("Supabase's public API roles have no access to any table", async () => {
    const { db } = await loadDb();
    const [{ open }] = await db.execute<{ open: number }>(sql`
    SELECT count(*)::int AS open
      FROM pg_tables t, unnest(ARRAY['anon', 'authenticated']) AS r(name),
           unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS p(name)
     WHERE t.schemaname = 'public'
       AND has_table_privilege(r.name, format('public.%I', t.tablename), p.name)`);
    assert.equal(open, 0);
  });

  it("self-heal changes reasoning columns only, through the app role", async () => {
    const { schema } = await loadDb();
    const heal = async (
      tx: Tx,
      id: string,
      efforts: string,
      fallback: string | null,
    ) => {
      const [row] = await tx.execute<{ changed: boolean }>(
        sql`SELECT heal_model_reasoning(${id}, ${efforts}::text[], ${fallback}, true) AS changed`,
      );
      return row.changed;
    };

    await inRollback(async (tx) => {
      const read = async (id: string) =>
        (
          await tx.select().from(schema.models).where(eq(schema.models.id, id))
        )[0];
      const beforeHeal = await read(EMBER);
      await tx.execute(sql`GRANT studybot_app TO CURRENT_USER WITH SET TRUE`);
      await tx.execute(sql`SET LOCAL ROLE studybot_app`);

      const first = await heal(tx, EMBER, "{high,low,bogus}", "high");
      assert.equal(first, true);
      assert.deepEqual(await read(EMBER), {
        ...beforeHeal,
        reasoningEfforts: ["low", "high"],
        freeReasoningEfforts: ["low"],
        defaultReasoningEffort: "high",
        reasoningMandatory: true,
      });
      const again = await heal(tx, EMBER, "{low,high}", "high");
      assert.equal(again, false);

      // Free users keep one level even if both of theirs are gone
      await heal(tx, EMBER, "{none,high,max}", null);
      assert.deepEqual((await read(EMBER)).freeReasoningEfforts, ["high"]);

      await heal(tx, LUNA, "{low}", "gone");
      const luna = await read(LUNA);
      assert.deepEqual(luna.freeReasoningEfforts, []);
      assert.equal(luna.defaultReasoningEffort, null);

      const missing = await heal(tx, "no/model", "{low}", null);
      assert.equal(missing, false);
    });
  });

  it("triggers follow the user's plan", async () => {
    const { db, schema } = await loadDb();
    const [free, lite, pro] = await Promise.all([
      createUser(),
      createUser(),
      createUser(),
    ]);
    await subscribe(lite, "lite");
    await subscribe(pro, "pro");

    const chatOf = async (userId: string) => {
      const [chat] = await db
        .insert(schema.chats)
        .values({ userId, title: "t" })
        .returning({ id: schema.chats.id });
      return chat.id;
    };
    const chats = {
      free: await chatOf(free),
      lite: await chatOf(lite),
      pro: await chatOf(pro),
    };
    const message = (chatId: string, model: string, effort: string | null) =>
      codeOf(
        sql`INSERT INTO messages (chat_id, role, parts, model_id, reasoning_effort) VALUES (${chatId}, 'assistant', '[]', ${model}, ${effort})`,
      );

    assert.equal(await message(chats.free, EMBER, "low"), null);
    assert.equal(await message(chats.free, EMBER, "medium"), null);
    assert.equal(await message(chats.free, EMBER, "high"), NOT_ALLOWED);
    assert.equal(await message(chats.free, LUNA, "low"), NOT_ALLOWED);
    assert.equal(await message(chats.lite, EMBER, "max"), null);
    assert.equal(await message(chats.lite, LUNA, "max"), null);
    assert.equal(await message(chats.lite, ASTRA, "low"), NOT_ALLOWED);
    assert.equal(await message(chats.pro, ASTRA, "max"), null);

    const star = (userId: string, model: string) =>
      codeOf(
        sql`INSERT INTO user_favourite_models (user_id, model_id) VALUES (${userId}, ${model})`,
      );
    assert.equal(await star(free, EMBER), null);
    assert.equal(await star(free, LUNA), NOT_ALLOWED);
    assert.equal(await star(lite, LUNA), null);

    const setDefault = (userId: string, model: string) =>
      codeOf(
        sql`INSERT INTO user_settings (user_id, default_model_id) VALUES (${userId}, ${model})`,
      );
    assert.equal(await setDefault(free, ASTRA), NOT_ALLOWED);
    assert.equal(await setDefault(pro, ASTRA), null);
  });

  it("feedback on an old reply still works after a downgrade", async () => {
    const { db, schema } = await loadDb();
    const userId = await createUser();
    await subscribe(userId, "lite");
    const [chat] = await db
      .insert(schema.chats)
      .values({ userId, title: "t" })
      .returning({ id: schema.chats.id });
    const [reply] = await db
      .insert(schema.messages)
      .values({
        chatId: chat.id,
        role: "assistant",
        parts: [],
        modelId: LUNA,
        reasoningEffort: "high",
      })
      .returning({ id: schema.messages.id });
    await db
      .delete(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, userId));

    const update = (set: SQL) =>
      codeOf(sql`UPDATE messages SET ${set} WHERE id = ${reply.id}`);
    assert.equal(await update(sql`feedback = 1`), null);
    assert.equal(await update(sql`reasoning_effort = 'low'`), NOT_ALLOWED);
  });

  it("the app role can not make anyone an admin", async () => {
    const { schema } = await loadDb();
    const userId = await createUser();
    await inRollback(async (tx) => {
      await tx.execute(sql`GRANT studybot_app TO CURRENT_USER WITH SET TRUE`);
      await tx.execute(sql`SET LOCAL ROLE studybot_app`);
      const [user] = await tx
        .update(schema.users)
        .set({ role: "admin" })
        .where(eq(schema.users.id, userId))
        .returning({ role: schema.users.role });
      assert.equal(user.role, "user");
    });
  });
});
