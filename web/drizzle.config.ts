import { defineConfig } from "drizzle-kit";

// Load web/.env automatically for drizzle-kit CLI commands
if (!process.env.DIRECT_URL) {
  try {
    process.loadEnvFile?.(".env");
  } catch {
    // Ignore when .env is absent and env vars are provided by the host
  }
}

export default defineConfig({
  schema: "./drizzle/schema/index.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  // Trigram indexes need pg_trgm: enable it in Supabase (Database > Extensions) before the first push
  // Only manage our tables; Supabase owns auth, storage, realtime, vault and extensions
  schemaFilter: ["public"],
  // Session pooler (5432): the transaction pooler breaks schema introspection
  dbCredentials: {
    url: process.env.DIRECT_URL!,
  },
});
