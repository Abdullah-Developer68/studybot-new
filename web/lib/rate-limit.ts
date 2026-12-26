import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { apiError } from "@/lib/api-error";
import { env } from "@/lib/env";

const redis =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: env.UPSTASH_REDIS_REST_URL,
        token: env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

if (!redis) console.warn("[rate-limit] Upstash is not set up, limits are off");

// Users who are already blocked are rejected from memory, without a Redis call
const ephemeralCache = new Map<string, number>();

function slidingWindow(requests: number, prefix: string) {
  if (!redis) return null;
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, "1 m"),
    ephemeralCache,
    prefix,
  });
}

export const limiters = {
  api: slidingWindow(60, "rl:api"),
  aiFree: slidingWindow(10, "rl:ai:free"),
  aiPaid: slidingWindow(20, "rl:ai:paid"),
  upload: slidingWindow(10, "rl:upload"),
};

// Returns a 429 response when the limit is used up, otherwise null
export async function checkLimit(limiter: Ratelimit | null, key: string) {
  if (!limiter) return null;
  try {
    const { success, reset } = await limiter.limit(key);
    if (success) return null;
    const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
    return apiError(
      429,
      "RATE_LIMITED",
      "Too many requests. Try again shortly.",
      { "Retry-After": String(retryAfter) },
    );
  } catch (error) {
    // Chat keeps working if Redis is down; credits still cap the spend
    console.error("[rate-limit] Upstash failed, request allowed:", error);
    return null;
  }
}
