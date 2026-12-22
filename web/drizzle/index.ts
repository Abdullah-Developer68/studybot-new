import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// Prefer Supabase Session Pooler (DIRECT_URL :5432) because postgres.js pipelining deadlocks on Transaction Pooler (:6543)
const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL or DIRECT_URL is not set");
}

const isTransactionPooler = connectionString.includes(":6543");

// Reuse one client across Next.js dev hot reloads so we do not exhaust the pooler
const globalForDb = globalThis as typeof globalThis & {
  pgClient?: ReturnType<typeof postgres>;
};

const client =
  globalForDb.pgClient ??
  postgres(connectionString, {
    prepare: !isTransactionPooler,
    fetch_types: false,
    // Vercel runs several copies of the app, and the pooler allows few connections in total
    max: process.env.VERCEL ? 3 : 10,
    idle_timeout: 20,
    max_lifetime: 300,
    connect_timeout: 15,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = client;
}

export const db = drizzle({ client });
