import "server-only";
import { z } from "zod";

const isProduction = process.env.NODE_ENV === "production";

const required = z.string().min(1);
// Needed on a live server, optional on a laptop
const requiredInProduction = isProduction ? required : required.optional();
const requiredOnLiveSite =
  process.env.VERCEL_ENV === "production" ? required : required.optional();

const parsed = z
  .object({
    DATABASE_URL: required,
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    OPENROUTER_API_KEY: required,
    UPSTASH_REDIS_REST_URL: requiredInProduction,
    UPSTASH_REDIS_REST_TOKEN: requiredInProduction,
    RESEND_API_KEY: requiredOnLiveSite,
    EMAIL_FROM: requiredOnLiveSite,
  })
  .safeParse(process.env);

if (!parsed.success) {
  const names = parsed.error.issues.map((issue) => issue.path.join("."));
  throw new Error(`Missing or invalid env vars: ${names.join(", ")}`);
}

export const env = parsed.data;
