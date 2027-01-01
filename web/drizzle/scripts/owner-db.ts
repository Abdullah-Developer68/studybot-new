import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// The app's role can only read models, so scripts connect as the owner
if (!process.env.DIRECT_URL) process.loadEnvFile(".env");
if (!process.env.DIRECT_URL) throw new Error("DIRECT_URL is not set");

const client = postgres(process.env.DIRECT_URL, { max: 1 });

export const ownerDb = drizzle({ client });
export const closeOwnerDb = () => client.end();
