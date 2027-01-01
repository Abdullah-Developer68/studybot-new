# Rate Limiting Spec

**Status:** App limits built and checked on 2026-12-26. The edge rule is staged on the Vercel project but **not published**, so it isn't live yet.

## 1. Strategy (2 Layers)

| Layer | Tool | Scope | Purpose |
| --- | --- | --- | --- |
| **Edge** | Vercel Firewall (WAF) | All `/api/*` (1 rule, per IP) | Stops floods/DDoS at the edge with **zero function invocations and zero DB hits** |
| **App** | `@upstash/ratelimit` + Better Auth `rateLimit` | Per-endpoint / per-user | Enforces tight limits on auth, LLM calls, uploads, and CRUD routes |

---

## 2. Edge Rule (Vercel Firewall)

Vercel Hobby includes **1 free rate-limit rule** per project (1M allowed requests/month; Pro allows up to 40 rules). Use that 1 rule as a broad ceiling across all `/api/*` routes.

Configure in **Vercel Dashboard → Firewall → Rules** or via CLI:

```bash
vercel firewall rules add "API edge rate limit" \
  --condition '{"type":"path","op":"pre","value":"/api/"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 120 \
  --yes
vercel firewall publish
```

- **Key:** Client IP (fixed window, **120 req / 60s** shared across all `/api/*` — high enough for normal multi-request app usage and shared campus Wi-Fi, strict enough to block floods).
- **Action:** `429 Too Many Requests` at the edge (blocked traffic incurs no function, Postgres, or CDN charges).
- **Automatic:** Vercel's system DDoS mitigation is always on by default.

---

## 3. App-Level Limits

### Auth Routes (`/api/auth/*`)
Handled by Better Auth (`rate_limits` in Postgres, see [auth-spec.md](auth-spec.md)):
- `/sign-in/email`: 5 / 60s per IP
- `/sign-up/email`: 3 / 60s per IP
- `/request-password-reset` & `/send-verification-email`: 3 / 5m per IP
- `"account exists"` & `"use Google"` emails: 1 / hour per account

### App REST APIs (`/api/*`)
Use `@upstash/ratelimit` + `@upstash/redis` (already installed in `web/package.json`; Free tier: 500K commands/month, 10K cmd/s) with the **Sliding Window** algorithm (`Ratelimit.slidingWindow`) across all app limiters, plus `ephemeralCache` so repeated retries from already-blocked users are rejected in memory without consuming Redis commands.

| Limiter | Algorithm & Limit | Scope |
| --- | --- | --- |
| `api` | `slidingWindow(60, "1 m")` | General REST APIs (`GET /api/models`, chats, favourites, settings) |
| `aiFree` | `slidingWindow(10, "1 m")` | AI routes (`POST /api/chat`, scans, humanizer) for `free` accounts |
| `aiPaid` | `slidingWindow(20, "1 m")` | AI routes (`POST /api/chat`, scans, humanizer) for `lite`, `pro`, and `ultra` accounts |
| `upload` | `slidingWindow(10, "1 m")` | File uploads and DOCX/PDF exports |

```ts
// web/lib/rate-limit.ts
import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = Redis.fromEnv(); // UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN
const ephemeralCache = new Map<string, number>();

export const limiters = {
  api: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(60, "1 m"),
    ephemeralCache,
    prefix: "rl:api",
  }),
  aiFree: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "1 m"),
    ephemeralCache,
    prefix: "rl:ai:free",
  }),
  aiPaid: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "1 m"),
    ephemeralCache,
    prefix: "rl:ai:paid",
  }),
  upload: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(10, "1 m"),
    ephemeralCache,
    prefix: "rl:upload",
  }),
};

export async function checkLimit(limiter: Ratelimit, key: string) {
  const { success, reset } = await limiter.limit(key);
  if (success) return null;
  const retryAfter = Math.max(1, Math.ceil((reset - Date.now()) / 1000));
  return Response.json(
    { error: { code: "RATE_LIMITED", message: "Too many requests. Try again shortly." } },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}
```

- Key authenticated routes by `session.user.id` (inside `withSession` handlers) and public routes by client IP.
- **Env vars:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (validated in `lib/env.ts`).

---

## 4. Acceptance Checks

- [ ] Sending >120 req/min from one IP to `/api/*` returns `429` from Vercel Firewall with zero function invocations.
- [x] Exceeding an Upstash limiter returns `429` JSON `{ error: { code: "RATE_LIMITED", message } }` with `Retry-After`.
- [x] Auth per-endpoint limits still enforce tighter bounds (e.g., 6th sign-in/min returns `429`).
