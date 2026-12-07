# Authentication and Roles Spec

How students sign in to StudyBot, and how the `user` and `admin` roles keep the admin tool's tables locked away from the core app.

**Status:** Draft for review. Nothing here is built yet.

## Summary

- **Auth stack:** Better Auth `1.7.29` with the Drizzle adapter on Supabase Postgres, plus Resend for emails.
- **Sign-in methods:** Email + password (with required email verification) and Google OAuth.
- **Sessions:** Stored in Postgres for 7 days, with a 5-minute signed cookie cache.
- **Route protection:** Three layers — `proxy.ts` for fast redirects, the `(app)` layout for server checks, and `requireSession()` inside every Server Action and Route Handler to guard data.
- **Account roles:** `user` (default for everyone) and `admin`. Being an admin changes nothing in the core app; the admin tool uses the role later.
- **Database protection:** The core app connects as `studybot_app`, which cannot see the `admin` schema and cannot change `users.role` because a Postgres trigger blocks it.
- **Admin endpoints:** `/api/auth/admin/*` is disabled in the core app so the core app only enforces roles and bans.

---

## 1. Scope and key decisions

What this spec covers, what it leaves out, and the main choices we are locking in.

### 1.1 Scope

- **In scope:** sign-up, sign-in, email verification, password reset, sessions, route protection, the two roles, and the database rules that protect admin tables.
- **Out of scope:** the admin tool itself (its UI, its tables, and what it does), delete account, billing, and credits. Each of these gets its own spec.

### 1.2 Decisions

| Topic | Decision |
| --- | --- |
| Library | Better Auth `1.7.29` with the Drizzle adapter, on our Supabase Postgres |
| Sign-in methods | Email + password, and Google OAuth (`socialProviders.google`) |
| Sessions | Stateful: sessions are stored in Postgres, with a 5-minute signed cookie cache |
| Email | Resend, for verification and password-reset emails |
| Roles | `user` (the default for everyone) and `admin`, from Better Auth's `admin` plugin |
| Protecting admin tables | Enforced by **Postgres**, not only by app code (see section 4) |
| Who can become admin | Nobody, through the core app. Only the database owner or the admin tool can promote someone |

---

## 2. How a student signs in

The sign-in flows, pages, route protection layers, and client session state.

### 2.1 Sign-in and reset flows

```text
Student
  │
  ├── Email + password
  │     ├── Sign up (/sign-up) ──► Verify email (/verify-email) ──► Click email link ──► Signed in (/)
  │     ├── Sign in (/sign-in) ──► Verified? ──► Yes ──► Signed in (/)
  │     │                              └───────► No  ──► Refused + resend link
  │     └── Forgot password (/forgot-password) ──► Reset link (/reset-password) ──► All sessions revoked ──► Sign in
  │
  └── Google OAuth ("Continue with Google")
        └── Google callback (/api/auth/callback/google) ──► Account created or linked ──► Signed in (/)
```

#### Sequence: email sign-up and verification

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    participant B as Browser (auth pages)
    participant A as Better Auth (/api/auth)
    participant DB as Postgres (as studybot_app)
    participant R as Resend

    S->>B: Fill name, email, password on /sign-up
    B->>A: POST /sign-up/email
    A->>DB: Insert users row (trigger forces role = 'user')
    A->>DB: Insert accounts row (provider 'credential', password hash)
    A->>DB: databaseHooks: insert user_settings row
    A--)R: Send verification email (not awaited)
    A-->>B: Same reply whether or not the email already existed
    B-->>S: Show /verify-email "Check your inbox"
    R-->>S: Email with verification link
    S->>A: Open link (GET /verify-email?token=...)
    A->>DB: Set users.email_verified = true
    A->>DB: Create sessions row
    A-->>B: Set httpOnly session cookie, redirect to /
```

#### Sequence: email sign-in

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    participant B as Browser
    participant A as Better Auth
    participant DB as Postgres (as studybot_app)

    S->>B: Email + password on /sign-in
    B->>A: POST /sign-in/email
    Note over A: Rate limit: 5 tries per minute (counts in rate_limits)
    A->>DB: Find user and credential account
    alt Wrong email or password
        A-->>B: "Email or password is incorrect."
    else Email not verified
        A-->>B: Refused, show "Resend verification"
    else User is banned
        A-->>B: Plugin ban message
    else Valid
        A->>DB: Create sessions row (7 days)
        A-->>B: Set session cookie + 5-minute cookie cache
        B-->>S: Redirect to ?next= path or /
    end
```

#### Sequence: Google sign-in and account linking

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    participant B as Browser
    participant A as Better Auth
    participant G as Google
    participant DB as Postgres (as studybot_app)

    S->>B: Click "Continue with Google"
    B->>A: POST /sign-in/social (provider google)
    A-->>B: Redirect to Google (prompt select_account)
    B->>G: Choose Google account, consent
    G-->>B: Redirect to /api/auth/callback/google?code=...
    B->>A: GET /callback/google
    A->>G: Exchange code for tokens and profile
    A->>DB: Look up user by email
    alt No user with this email
        A->>DB: Insert users row (email_verified = true, role forced to 'user')
        A->>DB: Insert user_settings row
    else User exists, email verified
        A->>DB: Link: insert accounts row (provider google)
    else User exists, email NOT verified
        Note over A,DB: Takeover guard (account.create.before hook)
        A->>DB: Delete the old credential account (squatter's password)
        A->>DB: Link google account, set email_verified = true
    end
    A->>DB: Create sessions row
    A-->>B: Set session cookie, redirect to /
```

#### Sequence: forgot and reset password

```mermaid
sequenceDiagram
    autonumber
    actor S as Student
    participant B as Browser
    participant A as Better Auth
    participant DB as Postgres (as studybot_app)
    participant R as Resend

    S->>B: Enter email on /forgot-password
    B->>A: POST /request-password-reset
    A->>DB: Find user, store reset token in verifications
    A--)R: Send reset email (not awaited, only if user exists)
    A-->>B: Always "If an account exists, we sent a link."
    R-->>S: Email with /reset-password?token=...
    S->>B: Enter new password
    B->>A: POST /reset-password (token, new password)
    A->>DB: Update credential password hash
    A->>DB: Delete all of the user's sessions
    A-->>B: Success, go to /sign-in
```

#### Sequence: a signed-in request, and what the database allows

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant P as proxy.ts
    participant L as (app) layout / Server Action
    participant A as Better Auth (auth.api.getSession)
    participant DB as Postgres (as studybot_app)

    B->>P: Request / (with or without cookie)
    alt No session cookie
        P-->>B: Redirect to /sign-in?next=/
    else Cookie present (not yet trusted)
        P->>L: Continue
        L->>A: requireSession()
        alt Cookie cache valid (under 5 minutes)
            A-->>L: Session from signed cookie
        else Cache expired
            A->>DB: Read sessions + users row
            A-->>L: Session, or none if revoked, expired or banned
        end
        alt No valid session
            L-->>B: Redirect to /sign-in
        else Valid session
            L->>DB: Query public tables WHERE user_id = session.user.id
            DB-->>L: Rows
            L-->>B: Page or action result
        end
    end

    Note over L,DB: Even with a bug in app code
    L-xDB: select from admin.* (denied: no USAGE on schema admin)
    L-xDB: update users set role = 'admin' (trigger keeps old role)
```

### 2.2 Routes and pages

The current `app/page.tsx` moves into an `(app)` route group.

```text
app/
├── (auth)/                       # Signed-out layout, centered card
│   ├── sign-in/page.tsx
│   ├── sign-up/page.tsx
│   ├── verify-email/page.tsx     # "Check your inbox" + resend button
│   ├── forgot-password/page.tsx
│   └── reset-password/page.tsx   # Reads ?token= from the email link
├── (app)/                        # Signed-in layout, requireSession()
│   └── page.tsx                  # Chat (moved from app/page.tsx)
└── api/auth/[...all]/route.ts
```

What each page shows and does:

- **Sign up (`/sign-up`)**
  - **Fields & actions:** Name, email, password, "Continue with Google".
  - **Behavior:** Goes to Verify email after submitting. A duplicate email shows the same screen so we do not reveal which emails have accounts.
- **Sign in (`/sign-in`)**
  - **Fields & actions:** Email, password, "Continue with Google", "Forgot password?".
  - **Behavior:** Uses one generic error: "Email or password is incorrect." An unverified email gets a "Resend verification" option. A banned user sees the plugin's ban message.
- **Verify email (`/verify-email`)**
  - **Fields & actions:** Resend button with a 60-second cooldown.
  - **Behavior:** The email link signs the user in and opens `/`.
- **Forgot password (`/forgot-password`)**
  - **Fields & actions:** Email.
  - **Behavior:** Always shows "If an account exists, we sent a link."
- **Reset password (`/reset-password`)**
  - **Fields & actions:** New password, confirm.
  - **Behavior:** On success, every session is revoked and the user goes to Sign in.

**UI and validation:** All auth pages use the existing shadcn components and design tokens. Like every screen, they must work on desktop, tablet, and phone, in light and dark mode. Forms are validated with Zod on the client, and Better Auth checks them again on the server.

### 2.3 Route protection

Pages and routes are protected in three layers:

1. **`proxy.ts` — fast redirect, not security.** Next 16's renamed `middleware.ts`. It uses `getSessionCookie()` from `better-auth/cookies` to check whether a session cookie *exists*.
   - Signed out and opening an app route: redirect to `/sign-in?next=<path>`.
   - Signed in and opening `/sign-in` or `/sign-up`: redirect to `/`.
   - A forged cookie passes this check, so it never decides access.
2. **Server layout check.** `app/(app)/layout.tsx` calls `requireSession()`. Because `cacheComponents` is on, the session read sits inside a `<Suspense>` boundary, and per-user data is never put in `"use cache"` without the user ID as part of the cache key.
3. **Every Server Action and Route Handler.** Each one calls `requireSession()` itself and scopes queries by `session.user.id`. It never trusts a user ID sent by the client. **This is the layer that actually protects data.** Layers 1 and 2 are for the user experience.

### 2.4 Session in client state

The project rule is that components read shared data from Zustand stores, not props:

- `user-store` gets `actions.sessionLoaded(user)` and `actions.signedOut()`.
- A small client component, `SessionSync`, sits in the `(app)` layout. It reads `authClient.useSession()` and calls `sessionLoaded` or `signedOut`. Components keep using `useUser()`.
- Sign out calls `authClient.signOut()`, then `signedOut()`, then routes to `/sign-in`.

---

## 3. Roles: `user` and `admin`

Why this spec uses two different kinds of "role", and what each account role can do.

### 3.1 Two kinds of "role"

This spec uses the word "role" in two places that are easy to mix up:

| | **Account role** (Better Auth) | **Database role** (Postgres) |
| --- | --- | --- |
| Answers | *Which person* is this? | *Which program* is connecting to the database? |
| Values | `user`, `admin` | `studybot_app` (the core app), `studybot_admin` (the admin tool), `postgres` (owner, migrations only) |
| Stored in | the `users.role` column | Postgres login roles |
| Protects | app features and Better Auth's admin endpoints | which tables a connection can touch at all |

Why we need both:

- The core app uses **one** database connection for every request.
- A check like `if (user.role === "admin")` only guards the code paths that remember to call it.
- A bug, a missed check, or an SQL injection in the core app could still read any table its connection can reach.
- Making the core app's database login unable to see the admin tables closes that gap for good.

### 3.2 What each account role can do

| Capability | `user` | `admin` |
| --- | --- | --- |
| Sign up, sign in, reset password, use the whole core app | Yes | Yes (admins use the app like anyone else) |
| See or change their own data only | Yes | Yes, inside the core app |
| Change their own role | No | No, not from the core app |
| Better Auth admin endpoints (`/api/auth/admin/*`) | No | Disabled in the core app (see section 9, question 1) |
| Admin tool and its tables | No | Yes, through the admin tool only |

The core app has **no admin UI and no admin-only routes**. Being an admin changes nothing inside the core app. The role exists so the admin tool, which shares this database and these accounts, can check it.

The core app still runs the `admin` plugin because it:

- adds the `role`, `banned`, `ban_reason`, and `ban_expires` columns, plus `sessions.impersonated_by`;
- blocks banned users from signing in, and ends their sessions when the admin tool bans them.

---

## 4. Database protection

How Postgres schemas, login roles, row-level security, and a trigger keep admin tables and roles safe from the core app.

### 4.1 Schema and access layout

```text
Postgres (Supabase)
│
├── schema public   ← core app tables + Better Auth tables (users, sessions, accounts, verifications, rate_limits)
│     ├── postgres (DIRECT_URL)        ──► Everything (migrations & manual fixes)
│     ├── studybot_app (DATABASE_URL)  ──► Read/write tables + sequences
│     │                                    └── trigger blocks role changes on public.users
│     ├── studybot_admin (later)       ──► Decided in the admin tool spec
│     └── anon, authenticated          ──► No access (revoked + RLS with no policy)
│
└── schema admin    ← admin tool tables (built later, owned by the admin tool)
      ├── postgres (DIRECT_URL)        ──► Everything
      ├── studybot_admin (later)       ──► Full read and write
      ├── studybot_app (DATABASE_URL)  ──► No access at all (no USAGE on schema)
      └── anon, authenticated          ──► No access (revoked + RLS with no policy)
```

### 4.2 Database roles and grants

| Postgres role | Used by | `public` schema | `admin` schema |
| --- | --- | --- | --- |
| `postgres` (owner) | drizzle-kit migrations (`DIRECT_URL`) and manual fixes | Everything | Everything |
| `studybot_app` | Core app at runtime (`DATABASE_URL`) | `SELECT, INSERT, UPDATE, DELETE` on tables, `USAGE` on sequences | **No access at all** (no `USAGE` on the schema) |
| `studybot_admin` | Admin tool (later) | Decided in the admin tool spec | Full read and write |
| `anon`, `authenticated` (Supabase Data API) | Nobody | **No access** | **No access** |

One migration, written by hand as custom SQL, sets this up:

```sql
-- Login role for the core app (store the password in the secret manager, not in git)
create role studybot_app login password '<from secret manager>';

grant usage on schema public to studybot_app;
grant select, insert, update, delete on all tables in schema public to studybot_app;
grant usage, select on all sequences in schema public to studybot_app;

-- Tables created later by migrations get the same grants automatically
alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to studybot_app;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to studybot_app;

-- Admin tool tables live here; the core app cannot even see the schema
create schema if not exists admin;
revoke all on schema admin from public, studybot_app, anon, authenticated;

-- Close the Supabase Data API: we only use supabase-js for Storage
revoke all on all tables in schema public from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon, authenticated;
```

### 4.3 Row-level security (second safeguard)

Enable **row-level security** on every table in `public` and `admin`, with one policy per table that only lets the right program in:

```sql
alter table public.chats enable row level security;
create policy app_full_access on public.chats
  for all to studybot_app using (true) with check (true);
```

- `anon` and `authenticated` get no policy, so if a grant to them ever slips back in, they still read nothing.
- The same migration generates this for every existing table with a `DO` loop over `pg_tables`.
- Each new table's migration adds the same two lines.
- In the Supabase dashboard, also remove `admin` from the exposed schemas, or turn the Data API off entirely.

### 4.4 Stop the core app from making admins

`studybot_app` must be able to write to `users` because sign-up inserts rows and verification updates them. A bug could therefore try to write `role = 'admin'`. A trigger blocks this:

```sql
create function public.guard_user_role() returns trigger
language plpgsql as $$
begin
  -- The core app can never grant or change a role
  if current_user = 'studybot_app' then
    if tg_op = 'INSERT' then
      new.role := 'user';
    else
      new.role := old.role;
    end if;
  end if;
  return new;
end $$;

create trigger users_role_guard
  before insert or update on public.users
  for each row execute function public.guard_user_role();
```

- The first admin is promoted by hand through the owner connection: `update users set role = 'admin' where email = '…';`.
- After that, the admin tool handles promotions as `studybot_admin`.

### 4.5 Connection strings

| Variable | Postgres role | Used by |
| --- | --- | --- |
| `DATABASE_URL` | `studybot_app`, through the transaction pooler (port 6543). On Supavisor the username is `studybot_app.<project-ref>` | `web/drizzle/index.ts` at runtime |
| `DIRECT_URL` | `postgres`, through the session pooler (port 5432) | `drizzle-kit` only. Never imported by app code |

`drizzle.config.ts` keeps `schemaFilter: ["public"]`, so the core repo never generates or drops anything in `admin`.

---

## 5. Security notes

Key auth threats and how this design handles them.

- **Account takeover through linking:** Someone could sign up with a victim's email and a password, and never verify it. If the victim later uses Google, the two accounts link and the squatter's password would work. To prevent this, add a `databaseHooks.account.create.before` hook for `google`: if the existing user's email is still unverified, delete their `credential` account before linking. Test this case explicitly.
- **Email enumeration:** Sign-up, forgot password, and resend verification all return the same reply whether or not the email exists. Emails are sent without `await`.
- **Cookies:** Session cookies are `httpOnly`, `Secure` in production, and `SameSite=Lax`. Better Auth's built-in CSRF and origin checks stay on. Set `trustedOrigins` if a preview domain needs it.
- **Bans:** The cookie cache means a ban takes up to 5 minutes to reach a request that is already signed in. Banning also revokes sessions, and sensitive Better Auth actions always check the database.
- **Passwords:** Better Auth's default scrypt hashing. No password rules beyond 8–128 characters (NIST guidance).

---

## 6. Data model changes

Schema updates to `users` and the new tables Better Auth needs in `public`.

All tables use the plural naming and `uuid` IDs the codebase already uses. Better Auth is set up to match (`usePlural: true`, `advanced.database.generateId: "uuid"`). Run `pnpm dlx @better-auth/cli generate` once and compare its output with these files. The CLI's column list wins if the two differ.

Export all new tables from `drizzle/schema/index.ts`.

### 6.1 `users` (changed: `drizzle/schema/accounts/users.ts`)

| Column | Type | Notes |
| --- | --- | --- |
| `role` | `user_role` enum (`user`, `admin`), not null, default `user` | New enum in `enums.ts` |
| `banned` | boolean, not null, default `false` | |
| `ban_reason` | text, nullable | |
| `ban_expires` | timestamptz, nullable | |

### 6.2 New Better Auth tables (`drizzle/schema/accounts/`)

- **`sessions`** (`sessions.ts`)
  - Columns: `id`, `user_id` → `users` (cascade), `token` (unique), `expires_at`, `ip_address`, `user_agent`, `impersonated_by`, `created_at`, `updated_at`.
  - Indexes: `user_id`.
- **`accounts`** (`auth-accounts.ts`)
  - Columns: `id`, `user_id` → `users` (cascade), `account_id`, `provider_id` (`credential` or `google`), `password` (hash, email + password only), `access_token`, `refresh_token`, `id_token`, expiry columns, `scope`, timestamps.
  - Constraints & indexes: unique on (`provider_id`, `account_id`); index on `user_id`.
- **`verifications`** (`verifications.ts`)
  - Columns: `id`, `identifier`, `value`, `expires_at`, timestamps.
  - Indexes: `identifier`.
- **`rate_limits`** (`rate-limits.ts`)
  - Columns: `key`, `count`, `last_request`.
  - Purpose: Better Auth's limiter storage (see section 7.1).

### 6.3 On sign-up

A `databaseHooks.user.create.after` hook inserts the user's `user_settings` row, which holds defaults. Free-plan credits belong to the billing spec.

---

## 7. Implementation

The server config, files to add or change, environment variables, and build order.

### 7.1 Server config: `web/lib/auth.ts`

```ts
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/drizzle";
import * as schema from "@/drizzle/schema";
import { sendResetPasswordEmail, sendVerificationEmail } from "@/lib/email";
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
    // Don't await: send time must not reveal whether the email exists
    sendResetPassword: async ({ user, url }) => {
      void sendResetPasswordEmail(user.email, url);
    },
    // The admin plugin adds fields, so fake sign-up replies must include them too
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
      void sendVerificationEmail(user.email, url);
    },
  },

  socialProviders: {
    google: {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: "select_account",
    },
  },

  account: {
    accountLinking: { enabled: true, trustedProviders: ["google"] },
  },

  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // extend once a day while active
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },

  // In-memory limits reset on every serverless instance, so keep counts in Postgres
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

  // The admin tool owns user management; the core app only enforces roles and bans
  disabledPaths: ["/admin/*"],

  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          // insert default user_settings row
        },
      },
    },
  },

  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"] }),
    nextCookies(), // must stay last: lets Server Actions set auth cookies
  ],
});
```

Before building, check the exact form of `disabledPaths` (wildcards or a full list) in the 1.7 docs. If wildcards aren't supported, list each admin endpoint.

### 7.2 Other files

| File | Purpose |
| --- | --- |
| `app/api/auth/[...all]/route.ts` | `export const { GET, POST } = toNextJsHandler(auth)` |
| `lib/auth-client.ts` | `createAuthClient({ plugins: [adminClient()] })`, used by the auth pages |
| `lib/auth-server.ts` | `getSession()` and `requireSession()`. Both call `auth.api.getSession({ headers: await headers() })`. `requireSession()` redirects to `/sign-in` when there is no session |
| `lib/email.ts` | Resend client, with `sendVerificationEmail` and `sendResetPasswordEmail`. Sends from `StudyBot <no-reply@mail.<our-domain>>` |
| `lib/env.ts` | Zod schema that validates all auth env vars at startup |
| `proxy.ts` | Next 16's renamed `middleware.ts`. An optimistic cookie check (see section 2.3) |
| `types/user.ts` | `User` gains `id` and `image`. The role is not sent to the client, since the core app never uses it |
| `zustand/stores/user-store.ts` | Replaces the placeholder user with session data (see section 2.4) |

### 7.3 Environment variables

| Variable | Example | Where |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | 32+ random bytes | Server |
| `BETTER_AUTH_URL` | `http://localhost:3000` | Server |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | from Google Cloud Console | Server |
| `RESEND_API_KEY` | `re_…` | Server |
| `EMAIL_FROM` | `StudyBot <no-reply@mail.example.com>` | Server |
| `DATABASE_URL` | `studybot_app` role, transaction pooler | Server |
| `DIRECT_URL` | `postgres` role, session pooler | drizzle-kit only |

Google OAuth redirect URIs to register: `http://localhost:3000/api/auth/callback/google` and the production equivalent.

### 7.4 Build order

1. Write a migration with the `user_role` enum, the new `users` columns, `sessions`, `accounts`, `verifications`, and `rate_limits` (drizzle-kit).
2. Write a custom SQL migration with the `studybot_app` role, grants, the `admin` schema, the Data API revokes, RLS, and the role-guard trigger.
3. Switch `DATABASE_URL` to `studybot_app` and confirm the app still reads and writes `public`.
4. Add `lib/env.ts`, `lib/auth.ts`, the API route, and `lib/auth-client.ts`.
5. Add `lib/email.ts` with Resend, and verify a sending domain.
6. Add the auth pages, the `(app)` route group, `proxy.ts`, and `requireSession()`.
7. Add `SessionSync` and the `user-store` actions, and remove the placeholder user.
8. Run the checks in section 8, then format with Prettier.

---

## 8. Acceptance checks

Checks that must pass before this work is done.

**Email sign-up, sign-in, and password reset**

- [ ] Sign up with email: a verification email arrives, the link signs you in and opens `/`.
- [ ] Signing in before verifying is refused, and offers to resend.
- [ ] Forgot and reset password works, and old sessions on other browsers are signed out.

**Google sign-in and account linking**

- [ ] Google sign-in creates a user with `email_verified = true` and `role = 'user'`.
- [ ] Google sign-in on an existing verified email links to the same user, with no duplicate.
- [ ] Google sign-in on an existing **unverified** email removes the old password (section 5).

**Route and database protection**

- [ ] Signed-out visits to `/` redirect to `/sign-in?next=/`. A forged cookie gets no data from any Server Action.
- [ ] As `studybot_app`, `select * from admin.<any table>` fails with *permission denied for schema admin*.
- [ ] As `studybot_app`, `update users set role = 'admin'` leaves the role unchanged.
- [ ] Supabase REST with the anon key can't read `users`, `sessions` or any other table.
- [ ] `/api/auth/admin/list-users` returns 404 in the core app, even for an admin.

**Bans and rate limits**

- [ ] A user banned in the database can't sign in, and sees the ban message.
- [ ] The sixth sign-in attempt within a minute is rate limited.

---

## 9. Open questions for review

Five choices to confirm before building.

1. **Admin endpoints in the core app.** I've disabled `/api/auth/admin/*` here, which means the admin tool runs its own Better Auth instance on the same tables. The other option is to leave them on (they check the admin role) and let the admin tool call the core app. Disabling them gives the core app a smaller attack surface.
2. **Rate-limit storage.** Postgres (`rate_limits` table) keeps launch simple. Upstash Redis is already planned and is faster, so we could switch later.
3. **Sending domain for Resend.** We need the domain, for example `mail.<domain>`, before real users can get emails.
4. **Impersonation.** If the admin tool will impersonate users, should the core app show a "Viewing as …" banner when `session.impersonatedBy` is set?
5. **Admin login to the core app.** Should admins be forced to use Google only (or have 2FA) once the admin tool exists, given that their accounts are more valuable?
