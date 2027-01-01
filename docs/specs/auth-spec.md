# Authentication & Roles Spec

**Status:** Partly built (2026-12-26), only what the models and rate-limiting specs needed.

- **Built:** email and password sign-up with a verified email, sign-in, sign-out, sessions with the cookie cache, `withSession`, `requireSession`, `/chat` protection, and the auth rate limits.
- **Not built:** Google sign-in, password reset, the `admin` plugin and bans, the "account exists" email, and the daily cleanup of unverified accounts.
- **Left to set up:** a password for `studybot_app` (the app still connects as `postgres`), and Resend. Without Resend, the verification link is printed in the dev terminal, or in the runtime logs of a Vercel preview.

## 1. Key Decisions

| Area | Decision |
| --- | --- |
| Stack | Better Auth `1.7.29` + Drizzle adapter (`usePlural: true`, `generateId: "uuid"`) on Supabase Postgres; Resend for emails |
| Auth methods | Email + password (8–128 chars, scrypt, verification required) and Google OAuth (`select_account`) |
| Hybrid sessions | **Postgres `sessions` row** (source of truth: 7 days, extended daily) + **5-minute `jwe` cookie cache** (`version: "1"`). No Redis `secondaryStorage` (cookie cache already skips DB on hot reads; Redis would stale-cache roles changed outside Better Auth for up to 7 days) |
| Session checks | Pages: `requireSession()` (cache then Postgres), `requireAdmin()`, `requireFreshSession()` (`disableCookieCache: true`). REST APIs: `withSession`, `withAdmin`, `withFreshSession` (`lib/api-auth.ts`) returning `401`/`403` JSON |
| Roles | `user` (default) and `admin` via Better Auth's `admin` plugin. Core app blocks all `/admin/*` Better Auth endpoints via `hooks.before` (`disabledPaths` only exact-matches) |
| Anti-enumeration | Sign-up, sign-in, forgot-password, and resend always return generic replies. All auth emails run in Next.js `after()` (never awaited, never bare `void`). Duplicate sign-ups privately email the real owner via `onExistingUserSignUp` (capped 1/hr) |
| Google-only accounts | Cannot sign in with or add a password. Password sign-in fails generically (no email; shared hint on UI). Forgot-password sends a "use Google" email with no link (capped 1/hr). `account.create.before` returns `false` if adding `credential` when another account exists |
| Account linking | `accountLinking: { enabled: true }` (no `trustedProviders`: Google already verifies emails, and `trustedProviders` increases takeover risk). Better Auth 1.7.29's default `requireLocalEmailVerified: true` already blocks linking Google to an unverified email (preventing pre-hijacking). A daily **Vercel Schedules** private function (`@vercel/schedules`) purges unverified credential-only sign-ups older than 24h so squatted emails free up |
| API layer | **No Server Actions** (`.agents/rules/api.md`). Client-server calls use REST Route Handlers (`app/api/**/route.ts`) called via `axios` (`lib/api-client.ts`), with a 401/403 interceptor redirecting to `/sign-in`. Auth flows use Better Auth's `authClient` |
| CSRF | Same-origin only: `SameSite=Lax` cookies, JSON request bodies on mutations, and read-only `GET` handlers |
| Rate limiting | Better Auth per-route limits in `rate_limits` (5 sign-ins/min, 3 sign-ups/min, 3 resets/5m) + 1/hr per-account cap on `"account exists"` / `"use Google"` emails via `verifications`. Edge & API-wide limits live in [rate-limiting-spec.md](rate-limiting-spec.md) |
| DB isolation | App connects as `studybot_app` (`DATABASE_URL`): R/W on `public`, zero access to `admin` schema, `guard_user_role` trigger blocks changing `users.role`. Supabase Data API disabled in dashboard (Storage still works) + `anon`/`authenticated` revoked; no RLS needed. Schema pushes & first-admin promotion use `postgres` (`DIRECT_URL`) |

---

## 2. Auth & Session Flows

### Entry Flows
- **Email sign-up (`/sign-up`):** New email → hash password, insert `users` (role forced to `user`), `accounts` (`credential`), `user_settings`, send verification email in `after()` → `/verify-email` → link verifies & signs in. Existing email → hash password anyway, write nothing, send `"account exists"` email to owner in `after()` → same `/verify-email` screen.
- **Email sign-in (`/sign-in`):** Rate-limited (5/min). Invalid credentials or Google-only account → `"Email or password is incorrect."` + shared `"Signed up with Google?"` hint. Unverified → resend link (60s cooldown). Banned → plugin ban message. Valid → create 7-day session + 5-min JWE cache cookie.
- **Google OAuth:** Callback creates user (`email_verified = true`, `role = 'user'`) + `user_settings`, or links to an existing **verified** user → creates session. If an unverified password sign-up holds the email, Better Auth refuses with `account not linked`; show `"This email has an unconfirmed sign-up. Try Continue with Google again tomorrow."` (the daily cleanup frees it after 24h).
- **Forgot / reset password (`/forgot-password`, `/reset-password`):** Always replies `"If an account exists, we sent a link."` Password users get reset link (reset revokes all sessions). Google-only users get `"You sign in with Google"` email with no link.

### Hybrid Session Lifecycle

```mermaid
sequenceDiagram
    autonumber
    actor U as User / Admin
    participant B as Browser
    participant P as proxy.ts
    participant S as Server (Layout / REST API)
    participant A as Better Auth
    participant DB as Postgres (studybot_app)

    rect rgba(120,120,120,0.08)
    Note over U,DB: 1. Sign in
    U->>B: Submit /sign-in (or Google callback)
    B->>A: POST /api/auth/sign-in/email
    A->>DB: Verify user + account, insert 7d sessions row
    A-->>B: Set session_token (7d, signed) + session_data (5m, JWE w/ role)
    Note over B: Redirected to /chat (new chat page), continues in section 2
    end

    rect rgba(120,120,120,0.08)
    Note over U,DB: 2. Any page load or API call while the cache is valid (< 5m), e.g. opening /chat after sign-in
    B->>P: GET /chat (both cookies)
    P->>S: Cookie exists -> continue
    S->>A: requireSession()
    A->>A: Decrypt JWE, verify token match, expiry, version
    A-->>S: Session + user: id, name, email, role (no DB query)
    S->>DB: Load page data via Drizzle: sidebar threads, plan + credits,<br/>settings, favourite models (scoped by session.user.id)
    S-->>B: Render /chat with threads and plan shown
    end

    rect rgba(120,120,120,0.08)
    Note over U,DB: 3. API call after the cache expired (e.g. rename a chat)
    B->>S: axios PATCH /api/chats/:id (session_token)
    S->>A: withSession() -> getSession()
    A->>DB: Lookup sessions + users by token
    alt Missing, expired, or banned
        A-->>S: null
        S-->>B: 401 { error: { code: "UNAUTHORIZED" } }
        B->>B: axios interceptor -> /sign-in?next=<path>
    else Valid
        opt Last updated > 24h ago
            A->>DB: Extend sessions.expires_at +7d
        end
        A-->>S: Session + user
        S->>DB: Update chat via Drizzle (scoped by id + session.user.id)
        S-->>B: 200 JSON + refreshed 5m JWE cookie (set by nextCookies)
    end
    end

    rect rgba(120,120,120,0.08)
    Note over U,DB: 4. Admin / sensitive check (or demotion / ban)
    B->>S: Open /admin page, or call an admin / sensitive API
    S->>A: Pages: requireAdmin() / APIs: withAdmin(), withFreshSession() [disableCookieCache: true]
    A->>DB: Read sessions + users directly (bypasses cache)
    alt Revoked / banned / demoted
        S-->>B: Page: redirect /sign-in or 403 page. API: 401 / 403 JSON
    else Authorized
        S-->>B: Allowed
    end
    Note over B,DB: Normal routes see bans/demotions/other-device sign-outs within <= 5m.<br/>Bump cookieCache.version to invalidate all caches globally.
    end

    rect rgba(120,120,120,0.08)
    Note over U,DB: 5. Sign out
    U->>B: Click Sign out
    B->>A: POST /api/auth/sign-out
    A->>DB: Delete sessions row
    A-->>B: Clear both cookies -> userStore.signedOut() -> /sign-in
    end
```

---

## 3. Routes, Protection & Client State

```text
web/app/
├── page.tsx                      # Public landing
├── (auth)/                       # sign-in, sign-up, verify-email, forgot-password, reset-password
├── (workspace)/                  # layout.tsx calls requireSession() inside <Suspense>
│   └── chat/...
├── (admin)/                      # Optional (see Open Questions); layout calls requireAdmin()
├── forbidden.tsx                 # Rendered by forbidden() (requires experimental.authInterrupts)
├── api/auth/[...all]/route.ts    # export const { GET, POST } = toNextJsHandler(auth)
└── api/**/route.ts               # Our REST APIs, each wrapped in withSession / withAdmin / withFreshSession
```

1. **`proxy.ts` (UX only, not security):** Uses `getSessionCookie()` to redirect signed-out visits on protected **pages** to `/sign-in?next=<path>`, and signed-in visits on `/sign-in`/`/sign-up` to `/chat`. Its matcher skips `/api/*`, which answers with `401` instead.
2. **Layouts:** Wrap `requireSession()` / `requireAdmin()` in `<Suspense>` (`cacheComponents` is enabled). Never put per-user data in `"use cache"` without `userId` in the key.
3. **REST APIs (real security boundary):** Every Route Handler is wrapped in `withSession`, `withAdmin`, or `withFreshSession` and scopes queries by `session.user.id`. They return `401`/`403` JSON, never `redirect()`. Pages and layouts use `requireSession()` / `requireAdmin()` instead, which redirect.
4. **axios (`lib/api-client.ts`):** On `401 UNAUTHORIZED` or `403 REAUTH_REQUIRED`, the response interceptor sends the browser to `/sign-in?next=<path>` (plus `&reauth=1`). A full page load also resets the Zustand stores.
5. **Zustand (`user-store.ts`):** Drop placeholder user; add `actions.sessionLoaded(user)` and `actions.signedOut()`. A `SessionSync` client component in `(workspace)/layout.tsx` syncs `authClient.useSession()` into the store.

---

## 4. Database Schema (Drizzle ORM) & Protection

Verify columns against `pnpm dlx @better-auth/cli generate` once, export all new tables from `drizzle/schema/index.ts`, and keep `schemaFilter: ["public"]` in `drizzle.config.ts`.

```ts
// drizzle/schema/enums.ts
export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);

// drizzle/schema/accounts/users.ts (added columns)
role: userRoleEnum("role").notNull().default("user"),
banned: boolean("banned").notNull().default(false),
banReason: text("ban_reason"),
banExpires: timestamp("ban_expires", { withTimezone: true }),

// drizzle/schema/accounts/sessions.ts
export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    impersonatedBy: uuid("impersonated_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("idx_sessions_user").on(t.userId)],
);

// drizzle/schema/accounts/auth-accounts.ts
export const accounts = pgTable(
  "accounts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [
    index("idx_accounts_user").on(t.userId),
    uniqueIndex("uq_accounts_provider_account").on(t.providerId, t.accountId),
  ],
);

// drizzle/schema/accounts/verifications.ts (also stores 1h notice:<kind>:<userId> spam caps)
export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
  },
  (t) => [index("idx_verifications_identifier").on(t.identifier)],
);

// drizzle/schema/accounts/rate-limits.ts
export const rateLimits = pgTable("rate_limits", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
```

**DB isolation:**
- Runtime connects as `studybot_app` (`DATABASE_URL`, port 6543): R/W on `public`, zero access to `admin` schema, and a Postgres `BEFORE INSERT OR UPDATE` trigger on `users` that forces `role = 'user'` on insert and preserves `old.role` on update for `studybot_app`.
- Disable Supabase Data API in the dashboard and revoke `anon`/`authenticated` privileges on `public` and `admin`.
- Promote the first admin via `DIRECT_URL` (`postgres`, port 5432), e.g. with a one-off Drizzle update: `await ownerDb.update(users).set({ role: "admin" }).where(eq(users.email, adminEmail));`.

---

## 5. Server Configuration

### `web/lib/auth.ts`

```ts
import { APIError, betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { db } from "@/drizzle";
import * as schema from "@/drizzle/schema";
import { userSettings } from "@/drizzle/schema";
import { hasOtherAccounts, hasPasswordAccount } from "@/lib/auth-accounts";
import {
  sendAccountExistsEmail,
  sendResetPasswordEmail,
  sendUseGoogleEmail,
  sendVerificationEmail,
} from "@/lib/email";
import { env } from "@/lib/env";

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true }),
  advanced: { database: { generateId: "uuid" } },

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      after(async () => {
        if (await hasPasswordAccount(user.id)) {
          await sendResetPasswordEmail(user.email, url);
        } else {
          await sendUseGoogleEmail(user); // 1/hr cap via verifications
        }
      });
    },
    onExistingUserSignUp: async ({ user }) => {
      after(async () => {
        const hasPassword = await hasPasswordAccount(user.id);
        await sendAccountExistsEmail(user, { hasPassword }); // 1/hr cap
      });
    },
    customSyntheticUser: ({ coreFields, additionalFields, id }) => ({
      ...coreFields,
      role: "user",
      banned: false,
      banReason: null,
      banExpires: null,
      ...additionalFields,
      id,
    }),
  },

  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      after(() => sendVerificationEmail(user.email, url));
    },
  },

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: "select_account",
    },
  },

  account: { accountLinking: { enabled: true } },

  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    freshAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 5 * 60, strategy: "jwe", version: "1" },
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/request-password-reset": { window: 300, max: 3 },
      "/send-verification-email": { window: 300, max: 3 },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path.startsWith("/admin/")) throw new APIError("NOT_FOUND");
    }),
  },

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await db.insert(userSettings).values({ userId: user.id });
        },
      },
    },
    account: {
      create: {
        before: async (account) => {
          if (account.providerId === "credential" && (await hasOtherAccounts(account.userId))) {
            return false; // Google-only users cannot add a password
          }
        },
      },
    },
  },

  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    nextCookies(), // must stay last: writes the refreshed cache cookie when our REST APIs call auth.api.getSession()
  ],
});
```

### `web/lib/auth-server.ts`

```ts
import "server-only";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session;
}

export async function requireAdmin() {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session) redirect("/sign-in");
  if (session.user.role !== "admin") forbidden();
  return session;
}

export async function requireFreshSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
    query: { disableCookieCache: true },
  });
  if (!session) redirect("/sign-in");
  if (Date.now() - new Date(session.session.createdAt).getTime() > 86_400_000) {
    redirect("/sign-in?reauth=1");
  }
  return session;
}
```

`auth-server.ts` is for pages and layouts only. REST APIs use `api-auth.ts`.

### `web/lib/api-auth.ts`

```ts
import "server-only";
import { headers } from "next/headers";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";

type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>;
type Handler<Ctx> = (req: NextRequest, ctx: Ctx, session: Session) => Promise<Response>;

const fail = (status: 401 | 403, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status });

// fresh = true skips the cookie cache and reads Postgres
async function readSession(fresh: boolean) {
  return auth.api.getSession({
    headers: await headers(),
    query: fresh ? { disableCookieCache: true } : undefined,
  });
}

// Normal APIs: uses the 5-minute cookie cache
export function withSession<Ctx>(handler: Handler<Ctx>) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = await readSession(false);
    if (!session) return fail(401, "UNAUTHORIZED", "Please sign in again.");
    return handler(req, ctx, session);
  };
}

// Admin APIs: role changes and bans apply at once
export function withAdmin<Ctx>(handler: Handler<Ctx>) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = await readSession(true);
    if (!session) return fail(401, "UNAUTHORIZED", "Please sign in again.");
    if (session.user.role !== "admin") return fail(403, "FORBIDDEN", "Admins only.");
    return handler(req, ctx, session);
  };
}

// Sensitive APIs (e.g. delete account): needs a sign-in within the last day
export function withFreshSession<Ctx>(handler: Handler<Ctx>) {
  return async (req: NextRequest, ctx: Ctx) => {
    const session = await readSession(true);
    if (!session) return fail(401, "UNAUTHORIZED", "Please sign in again.");
    if (Date.now() - new Date(session.session.createdAt).getTime() > 86_400_000) {
      return fail(403, "REAUTH_REQUIRED", "Please sign in again to continue.");
    }
    return handler(req, ctx, session);
  };
}
```

### `web/lib/api-client.ts`

```ts
import axios from "axios";

// Same origin, so the browser sends session cookies automatically
export const api = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const code = axios.isAxiosError(error) ? error.response?.data?.error?.code : undefined;
    if (typeof window !== "undefined" && (code === "UNAUTHORIZED" || code === "REAUTH_REQUIRED")) {
      const next = encodeURIComponent(window.location.pathname);
      const reauth = code === "REAUTH_REQUIRED" ? "&reauth=1" : "";
      window.location.assign(`/sign-in?next=${next}${reauth}`);
    }
    return Promise.reject(error);
  },
);
```

Auth forms call Better Auth's `authClient`; all other REST API calls use `api` (`axios`).

### `web/lib/auth-accounts.ts`

```ts
import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/drizzle";
import { accounts } from "@/drizzle/schema";

export async function hasPasswordAccount(userId: string) {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")))
    .limit(1);
  return rows.length > 0;
}

export async function hasOtherAccounts(userId: string) {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .limit(1);
  return rows.length > 0;
}
```

### Daily Unverified Sign-Up Cleanup (Vercel Schedules)

Private Vercel Schedule (`schedule/v1beta`, `0 3 * * *` in `vercel.json`) with no public URL or secret needed:

```ts
// api/cleanup-unverified.ts
import { handleSchedule } from "@vercel/schedules";
import { and, eq, exists, lt, ne, notExists } from "drizzle-orm";
import { db } from "@/drizzle";
import { accounts, users } from "@/drizzle/schema";

export default handleSchedule(async () => {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await db.delete(users).where(
    and(
      eq(users.emailVerified, false),
      lt(users.createdAt, cutoff),
      exists(
        db.select({ id: accounts.id }).from(accounts)
          .where(and(eq(accounts.userId, users.id), eq(accounts.providerId, "credential"))),
      ),
      notExists(
        db.select({ id: accounts.id }).from(accounts)
          .where(and(eq(accounts.userId, users.id), ne(accounts.providerId, "credential"))),
      ),
    ),
  );
});
```

```json
{
  "functions": { "api/cleanup-unverified.ts": { "experimentalTriggers": [{ "type": "schedule/v1beta" }] } },
  "schedules": { "cleanup-unverified": { "schedule": "0 3 * * *", "function": "api/cleanup-unverified" } }
}
```

### Supporting Files & Env Vars

- **Files:** `lib/auth-client.ts` (`createAuthClient({ plugins: [adminClient()] })`), `lib/api-auth.ts` (`withSession`, `withAdmin`, `withFreshSession`), `lib/api-client.ts` (axios instance + 401 interceptor), `lib/auth-accounts.ts` (`hasPasswordAccount`, `hasOtherAccounts`), `lib/email.ts` (Resend + 4 email templates + 1-hour `verifications` cap), `lib/env.ts` (Zod validation), `api/cleanup-unverified.ts` + `vercel.json` (Vercel Schedules daily cleanup), `proxy.ts`, `types/user.ts`, `zustand/stores/user-store.ts`.
- **Packages to add:** `axios` (latest is `1.22.0`; pin the exact version).
- **Env vars:** `BETTER_AUTH_SECRET` (32+ bytes), `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`, `DATABASE_URL` (`studybot_app`, port 6543), `DIRECT_URL` (`postgres`, port 5432). Register `/api/auth/callback/google` in Google Cloud Console.

---

## 6. Build Order & Acceptance Checks

**Order:** (1) Drizzle auth schema + `pnpm db:push` → (2) Provision `studybot_app`, `admin` schema, role-guard trigger, disable Supabase Data API & switch `DATABASE_URL` → (3) `env.ts`, `auth-accounts.ts`, `email.ts`, `auth.ts`, `auth-server.ts`, `api-auth.ts`, `auth-client.ts`, `api-client.ts`, `/api/auth/[...all]` → (4) `proxy.ts`, `(auth)` pages, `(workspace)` layout guard, `SessionSync` + `user-store`, `api/cleanup-unverified.ts` → (5) Verify checks & run Prettier.

**Must pass before done:**
- [ ] Email sign-up sends verification email via `after()`; unverified sign-in refused with resend option; reset password revokes all sessions.
- [ ] Duplicate sign-up shows generic `"Check your inbox"`, writes nothing, matches new sign-up timing, and sends at most 1 owner email per hour. Resend outage does not fail sign-up.
- [ ] Google OAuth creates verified `user`, links verified emails without duplicates, and refuses linking to an unverified sign-up with the `"try Continue with Google again tomorrow"` message.
- [ ] Daily Vercel Schedule deletes unverified credential-only users older than 24h without touching verified or Google accounts.
- [ ] Google-only users cannot sign in with password (generic error, no email), get `"use Google"` on forgot-password with no link, and cannot have a `credential` account inserted.
- [ ] Sign-in sets `session_token` + encrypted 5-part JWE `session_data`; hot requests make 0 `sessions` queries; expired cache refreshes from Postgres; tampering signs user out.
- [x] No `"use server"` anywhere in `web/`. Every `app/api/**/route.ts` handler (except `/api/auth`) is wrapped in `withSession`, `withAdmin`, or `withFreshSession`.
- [ ] An API call with no session returns `401` JSON (not a redirect), and the axios interceptor lands the user on `/sign-in?next=<path>`. An expired cache on an API call refreshes the `session_data` cookie.
- [ ] `requireAdmin()` and `withAdmin()` read Postgres directly (promotions, demotions, and bans apply immediately); normal routes reflect revocations/bans within 5 minutes; bumping `cookieCache.version` invalidates all caches.
- [ ] `studybot_app` gets permission denied on `admin.*` and cannot alter `users.role`; `anon` key reads nothing; all 15 `/api/auth/admin/*` endpoints return `404`; 6th sign-in/min returns `429` from Better Auth.

---

## 7. Open Questions

1. **Admin UI location:** Keep admin pages strictly in a separate admin app (no `(admin)` route group and no `role` sent to the browser), or include `(admin)` pages here?
2. **Rate-limit storage:** Start with Postgres `rate_limits` and migrate to Upstash later, or use Upstash from day one?
3. **Resend domain:** Which sending domain (e.g. `mail.<domain>`) will be verified?
4. **Admin security:** Show a banner when `session.impersonatedBy` is set? Require Google-only or 2FA for admins later?
