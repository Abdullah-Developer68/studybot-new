import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// Reuse one client across Next.js dev hot reloads so we do not exhaust the pooler
const globalForDb = globalThis as typeof globalThis & {
  pgClient?: ReturnType<typeof postgres>;
};

// Supabase's transaction pooler does not support prepared statements, and it hangs
// when two queries share a connection, so each connection runs one at a time
const client =
  globalForDb.pgClient ??
  postgres(connectionString, { prepare: false, max_pipeline: 1 });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = client;
}

export const db = drizzle({ client });
