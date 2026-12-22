import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/drizzle";
import * as schema from "@/drizzle/schema";
import { creditLedger, skills, userSettings } from "@/drizzle/schema";
import { starDefaultTemplates } from "@/lib/seed";
import { STARTER_SKILLS } from "@/lib/starter-skills";

const TRUSTED_ORIGINS = Array.from(
  new Set(
    [
      process.env.BETTER_AUTH_URL,
      "http://localhost:3000",
      "http://localhost:3001",
      "http://localhost:3002",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
      "http://127.0.0.1:3002",
    ].filter((origin): origin is string => Boolean(origin)),
  ),
);

// The addresses Vercel gives this deployment, its branch and production
const VERCEL_HOSTS = [
  process.env.VERCEL_URL,
  process.env.VERCEL_BRANCH_URL,
  process.env.VERCEL_PROJECT_PRODUCTION_URL,
].filter((host): host is string => Boolean(host));

export const auth = betterAuth({
  // Every preview has its own address, so on Vercel it is read from the request.
  // Better Auth also trusts the allowed hosts as origins.
  baseURL:
    !process.env.BETTER_AUTH_URL && VERCEL_HOSTS.length > 0
      ? {
          allowedHosts: VERCEL_HOSTS,
          protocol: "https",
          fallback: `https://${VERCEL_HOSTS[0]}`,
        }
      : (process.env.BETTER_AUTH_URL ?? "http://localhost:3000"),
  trustedOrigins: TRUSTED_ORIGINS,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
  }),
  advanced: {
    database: {
      generateId: "uuid",
    },
  },
  emailAndPassword: {
    enabled: true,
    // Prototype mode allows instant sign-in without an external email provider
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // Initialize settings, starting credits, and starter skills for new accounts
          await db
            .insert(userSettings)
            .values({ userId: user.id })
            .onConflictDoNothing();
          await db.insert(creditLedger).values({
            userId: user.id,
            delta: 2000,
            reason: "monthly_grant",
          });
          await db
            .insert(skills)
            .values(
              STARTER_SKILLS.map((s) => ({
                userId: user.id,
                name: s.name,
                command: s.command,
                instructions: s.instructions,
              })),
            )
            .onConflictDoNothing();
          await starDefaultTemplates(user.id).catch((err) =>
            console.error("[auth] default template stars failed:", err),
          );
        },
      },
    },
  },
  plugins: [nextCookies()],
});
