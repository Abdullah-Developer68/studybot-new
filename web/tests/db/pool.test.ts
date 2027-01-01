import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sql } from "drizzle-orm";
import { cleanUp, loadDb } from "./setup";

after(cleanUp);

// Without max_pipeline: 1 this never finishes on Supabase's transaction pooler
test(
  "more queries than connections do not hang",
  { timeout: 20_000 },
  async () => {
    const { db } = await loadDb();
    const rows = await Promise.all(
      Array.from({ length: 40 }, (_, i) =>
        db.execute<{ i: number }>(sql`SELECT ${i}::int AS i`),
      ),
    );
    assert.deepEqual(
      rows.map(([row]) => row.i),
      Array.from({ length: 40 }, (_, i) => i),
    );
  },
);
