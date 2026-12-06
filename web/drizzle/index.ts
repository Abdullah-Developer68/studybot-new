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

// Disable prefetch because Supabase Transaction pool mode does not support prepared statements
const client =
  globalForDb.pgClient ?? postgres(connectionString, { prepare: false });

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgClient = client;
}

export const db = drizzle({ client });
