import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { db } from "@/drizzle";
import * as schema from "@/drizzle/schema";
import { userSettings } from "@/drizzle/schema";
import { sendVerificationEmail } from "@/lib/email";
import { env } from "@/lib/env";

// Email and password only for now. Google sign-in, password reset and admin
// from docs/specs/auth-spec.md are not built yet.
export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  // Each Vercel deployment also has its own address, next to the branch one
  trustedOrigins: process.env.VERCEL_URL
    ? [`https://${process.env.VERCEL_URL}`]
    : [],
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
  advanced: { database: { generateId: "uuid" } },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    // Sent after the reply, so timing does not reveal if an account exists
    sendVerificationEmail: async ({ user, url }) => {
      after(() => sendVerificationEmail(user.email, url));
    },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
      strategy: "jwe",
      version: "1",
    },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/send-verification-email": { window: 300, max: 3 },
    },
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await db
            .insert(userSettings)
            .values({ userId: user.id })
            .onConflictDoNothing();
        },
      },
    },
  },

  // Must stay last: it writes the refreshed session cookie
  plugins: [nextCookies()],
});
