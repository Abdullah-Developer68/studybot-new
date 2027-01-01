# Models, Plans & Credits Spec

**Status:** Built and checked against the dev database on 2026-12-26. Not covered: nothing writes `subscriptions` yet (that needs the Polar webhooks), so every real account is on Free.

## 1. Goals & Rules

1. **No client-side model restrictions:** The client holds no hardcoded provider allowlist or model catalog. It renders strictly what `GET /api/models` returns.
2. **Postgres as the single source of truth (no Redis catalog cache, no QStash cron):** Both `GET /api/models` and `POST /api/chat` read `models` live from Postgres via Drizzle ORM. Because `POST /api/chat` already queries Postgres for the user's subscription tier and credit reservation, reading the 1-row model record by primary key inside that same round-trip adds ~0 ms latency, $0 extra cost, and guarantees immediate consistency across all Vercel serverless containers.
3. **One-time initial curation, manual additions later:** For initial setup, browse OpenRouter (via `ardia` CLI) to pick the current generation of chat models from the 5 allowed labs and insert them into `models` via Drizzle. Future model additions or retirements are manual DB updates.
4. **Server + DB provider restriction:** Only **5 labs** are allowed: `openai`, `anthropic`, `gemini`, `deepseek`, and `meta`. Enforced in Postgres (Drizzle `check()` constraint) and on the server.
5. **Model-driven reasoning levels with clamping + reactive self-heal:** Each model row stores OpenRouter's `reasoning_efforts`, `default_reasoning_effort`, and `reasoning_mandatory`. Requests are clamped before every OpenRouter call; if a provider removes an effort level upstream, AI SDK middleware fetches fresh metadata only after a `400` failure, re-clamps, retries once, and heals the DB row via a narrow `SECURITY DEFINER` function called through Drizzle.
6. **Default favourite & Free default:** `meta/muse-ember-1.1` (**Muse Ember 1.1**) is the sole default favourite/starred model (`is_default = true`, `min_plan = 'free'`).
7. **Free account locking (models + reasoning):**
   - Free users can only use default models (`is_default = true`). All other models are returned with `locked: true`, rendered grayed out with a `LockIcon`, blocked before OpenRouter is called, and rejected by Postgres triggers if written.
   - On `meta/muse-ember-1.1`, Free users can only switch between **`low`** and **`medium`** reasoning (`free_reasoning_efforts = ['low', 'medium']`, defaulting to `medium`). Higher/other efforts (`high`, `xhigh`, `max`, `minimal`) are grayed out with a `LockIcon` and rejected on the server & DB if submitted.
8. **Profitable credit economy:** Credits are pegged directly to raw upstream USD cost (`1,000 credits = $1.00`), giving paid plans **50% of retail price as API credit budget** ($10 Lite → $5.00 = 5,000 credits; $20 Pro → $10.00 = 10,000 credits; $100 Ultra → $50.00 = 50,000 credits).

---

## 2. Plan Tiers & Credit Distribution

Update `planTierEnum` in `web/drizzle/schema/enums.ts` from `["free", "pro", "max"]` to `["free", "lite", "pro", "ultra"]`.

### Conversion Formula
```ts
// 1,000 credits = $1.00 of raw upstream API cost (OpenRouter + ZeroGPT)
// 1 credit = $0.001 (0.1 cent)
creditsUsed = Math.max(1, Math.ceil(upstreamUsdCost * 1000));
```

### Tier Allowances & Margin

| Tier (`plan_tier`) | Price | Est. Net (after Polar ~5%+$0.40) | Monthly Credits | Max API Spend (100% used) | Worst-Case Profit (100% used) | Blended Margin (~50% avg use) | Rollover Cap | Model & Reasoning Access |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`free`** | $0 | $0 | **150** | $0.15 | -$0.15 (CAC) | — | None | Default model only (`meta/muse-ember-1.1`), **`low` and `medium` reasoning only** |
| **`lite`** | **$10 / mo** | ~$9.00 | **5,000** | $5.00 | **+$4.00 (~44%)** | **~72%** | 1 month | Fast & mid-tier models across all 5 labs, all reasoning levels |
| **`pro`** | **$20 / mo** | ~$18.60 | **10,000** | $10.00 | **+$8.60 (~46%)** | **~73%** | 2 months | All models (including flagship Opus / Astra), all reasoning levels |
| **`ultra`** | **$100 / mo** | ~$94.60 | **50,000** | $50.00 | **+$44.60 (~47%)** | **~74%** | 3 months | All models, highest credit pool & rollover |

- **Yearly discount note:** At 20% off yearly ($8 / $16 / $80 effective monthly), worst-case gross margin at 100% credit usage remains positive at **~31–34%** (and **~65%** blended).
- **Reserve → Settle → Release:** Before calling OpenRouter, `reserve_chat_credits()` locks live `credit_grants` rows (`FOR UPDATE`, expiring-soonest first) and reserves `models.reserve_credits` (enforced with `maxOutputTokens`). On finish, OpenRouter's `usage.cost` (input + output + reasoning tokens + web search) settles the exact `creditsUsed`, and the unused reservation is released back to the grant.

---

## 3. Architecture Overview

```mermaid
flowchart LR
  CURATE["Initial Curation (OpenRouter via ardia CLI) + Manual DB Updates"] -->|Insert models + reasoning metadata via Drizzle| DB[("Postgres (Drizzle schema + custom guard migration)")]
  DB -->|Live Drizzle query via studybot_app| GET["GET /api/models"]
  GET -->|axios: providers, models, defaultModelId| STORE["Zustand models-store"]
  STORE --> UI["ModelSelector UI (locked rows + locked efforts + LockIcon)"]
  UI -->|POST /api/chat| CHAT["POST /api/chat (live Drizzle check + clamp)"]
  CHAT -->|Single Postgres tx: model + plan + effort + reserve credits| DB
  CHAT -->|Locked or insufficient credits| ERR["402 / 403 JSON Error"]
  CHAT -->|Allowed + clamped effort| MW["AI SDK wrapLanguageModel middleware"]
  MW -->|providerOptions.openrouter.reasoning| OR["OpenRouter Inference"]
  MW -->|400 effort error: fetch model, re-clamp, retry once| OR
  MW -->|after: Drizzle db.execute heal_model_reasoning| DB
```

---

## 4. Database Schema (Drizzle ORM)

### Tables & Relationships

```mermaid
erDiagram
  models {
    text id PK
    text provider
    text name
    smallint cost_tier
    integer reserve_credits
    plan_tier min_plan
    boolean is_default
    boolean is_enabled
    text_array reasoning_efforts
    text_array free_reasoning_efforts
    text default_reasoning_effort
    boolean reasoning_mandatory
    timestamptz released_at
  }
  model_capabilities {
    text model_id PK,FK
    text capability PK
  }
  user_favourite_models {
    uuid user_id PK,FK
    text model_id PK,FK
    timestamptz created_at
  }
  user_settings {
    uuid user_id PK,FK
    text default_model_id FK
  }
  subscriptions {
    uuid id PK
    uuid user_id FK
    uuid polar_product_id FK
    sub_status status
  }
  plans {
    uuid polar_product_id PK
    plan_tier tier
  }
  messages {
    uuid id PK
    text model_id FK
    text reasoning_effort
    integer credits_used
  }

  models ||--o{ model_capabilities : has
  models ||--o{ user_favourite_models : starred_by
  models ||--o{ user_settings : default_for
  models ||--o{ messages : generated_by
  plans ||--o{ subscriptions : grants_tier
```

### Drizzle Schema Definitions

#### 1. `web/drizzle/schema/enums.ts`
```ts
export const planTierEnum = pgEnum("plan_tier", [
  "free",
  "lite",
  "pro",
  "ultra",
]);
```

#### 2. `web/drizzle/schema/chat/models.ts`
All columns, indexes, and `CHECK` constraints are defined declaratively in Drizzle (managed by `drizzle-kit generate` / `drizzle-kit push`):

```ts
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";
import { planTierEnum } from "../enums";

export const models = pgTable(
  "models",
  {
    // OpenRouter model slug, e.g. meta/muse-ember-1.1
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    name: text("name").notNull(),
    costTier: smallint("cost_tier").notNull(),
    reserveCredits: integer("reserve_credits").notNull(),
    minPlan: planTierEnum("min_plan").notNull().default("lite"),
    isDefault: boolean("is_default").notNull().default(false),
    isEnabled: boolean("is_enabled").notNull().default(true),
    reasoningEfforts: text("reasoning_efforts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    freeReasoningEfforts: text("free_reasoning_efforts")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    defaultReasoningEffort: text("default_reasoning_effort"),
    reasoningMandatory: boolean("reasoning_mandatory").notNull().default(false),
    releasedAt: timestamp("released_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_models_enabled_provider")
      .on(t.provider, t.releasedAt)
      .where(sql`${t.isEnabled} = true`),
    check(
      "ck_models_provider",
      sql`${t.provider} IN ('openai', 'anthropic', 'gemini', 'deepseek', 'meta')`,
    ),
    check("ck_models_default_free", sql`${t.isDefault} = (${t.minPlan} = 'free')`),
    check("ck_models_reserve_credits", sql`${t.reserveCredits} > 0`),
    check(
      "ck_models_reasoning_efforts",
      sql`${t.reasoningEfforts} <@ ARRAY['none','minimal','low','medium','high','xhigh','max']::text[] AND array_position(${t.reasoningEfforts}, NULL) IS NULL`,
    ),
    check(
      "ck_models_free_reasoning",
      sql`${t.freeReasoningEfforts} <@ ${t.reasoningEfforts} AND array_position(${t.freeReasoningEfforts}, NULL) IS NULL AND (${t.isDefault} = (cardinality(${t.freeReasoningEfforts}) > 0) OR cardinality(${t.reasoningEfforts}) = 0)`,
    ),
    check(
      "ck_models_default_reasoning",
      sql`${t.defaultReasoningEffort} IS NULL OR ${t.defaultReasoningEffort} = ANY(${t.reasoningEfforts})`,
    ),
  ],
);
```

#### 3. `web/drizzle/schema/chat/messages.ts`
Add `reasoningEffort` column + Drizzle `check()`:
```ts
reasoningEffort: text("reasoning_effort"),
// Inside table checks:
check(
  "ck_messages_reasoning_effort",
  sql`${t.reasoningEffort} IS NULL OR ${t.reasoningEffort} IN ('none','minimal','low','medium','high','xhigh','max')`,
),
```

### Database-Layer Defense-in-Depth (Drizzle Kit Custom Migration)

Aligning with [auth-spec.md](auth-spec.md) (runtime connects as `studybot_app`; `postgres` runs schema migrations and manual curation):

Drizzle ORM declaratively manages tables, enums, indexes, and `CHECK` constraints above. For Postgres-native role privileges, `SECURITY DEFINER` functions, and triggers (which Drizzle doesn't model declaratively in TS), add them in a **Drizzle Kit custom migration** (`pnpm exec drizzle-kit generate --custom --name=model-access-guards`) so everything stays versioned and applied through Drizzle Kit:

1. **Read-only catalog for `studybot_app`:**
   - Grant `SELECT` only on `models` and `model_capabilities` to `studybot_app` (revoke `INSERT`, `UPDATE`, `DELETE`).
   - Runtime code cannot add providers, insert models, or modify `min_plan`, `is_default`, `free_reasoning_efforts`, `reserve_credits`, or `is_enabled`.
2. **Narrow self-heal function (`public.heal_model_reasoning`):**
   - `SECURITY DEFINER` function with `SET search_path = ''`, `EXECUTE` granted only to `studybot_app` (revoked from `PUBLIC`, `anon`, `authenticated`).
   - Updates only `reasoning_efforts`, `default_reasoning_effort`, and `reasoning_mandatory` on an existing enabled row (idempotent via `IS DISTINCT FROM`), intersecting `free_reasoning_efforts` with the new `p_efforts` so `ck_models_free_reasoning` never fails.
   - Invoked from server code through Drizzle:
     ```ts
     await db.execute(
       sql`SELECT public.heal_model_reasoning(${modelId}, ${efforts}, ${defaultEffort}, ${mandatory})`,
     );
     ```
3. **Plan-vs-model & Free-reasoning guard triggers (`BEFORE INSERT OR UPDATE`):**
   - Shared SQL helper `public.is_model_allowed_for_user(p_user_id, p_model_id, p_reasoning_effort)` resolves the user's active tier from `subscriptions` + `plans` (`free` if none) and checks:
     - `free` → `is_default = true` AND (`p_reasoning_effort IS NULL` OR `p_reasoning_effort = ANY(free_reasoning_efforts)`)
     - `lite` → `min_plan IN ('free', 'lite')`
     - `pro` → `min_plan IN ('free', 'lite', 'pro')`
     - `ultra` → any enabled model
   - Attached via `BEFORE INSERT OR UPDATE` triggers:
     - `guard_message_model` on `messages` (`OF model_id, reasoning_effort`) — raises `SQLSTATE 42501` while still allowing `feedback` updates on historical messages after a downgrade.
     - `guard_settings_default_model` on `user_settings` (`OF default_model_id`).
     - `guard_favourite_model` on `user_favourite_models` (`BEFORE INSERT`).

### Populating & Maintaining the `models` Table (via Drizzle)

- **Initial setup:** Browse OpenRouter (via `ardia` CLI) to choose the current generation of text-chat models from the 5 allowed labs and insert them with Drizzle (`db.insert(models).values([...]).onConflictDoUpdate(...)` using `DIRECT_URL` / `postgres`).
- **Default Free model:** `meta/muse-ember-1.1` (**Muse Ember 1.1**) has `isDefault: true`, `minPlan: "free"`, `freeReasoningEfforts: ["low", "medium"]`. All other models have `isDefault: false`, `freeReasoningEfforts: []`, and `minPlan` in `("lite", "pro", "ultra")`.
- **Future changes:** Add new models by inserting rows via Drizzle as `postgres`; retire models by setting `isEnabled: false`.
- **Manual reasoning refresh (`pnpm models:refresh`):** A small TypeScript script using Drizzle (`db.select().from(models)` + `db.update(models).set(...)`, run manually as `postgres`) that fetches OpenRouter metadata for **existing** DB rows only and updates their reasoning columns. Catches newly added effort levels or silent upstream remaps without any background cron.

---

## 5. Clamping, Self-Healing & Reasoning Modes

OpenRouter models fall into 3 reasoning shapes:
1. **Effort levels (`reasoningEfforts.length > 0`):** Send `providerOptions.openrouter.reasoning = { effort }`.
2. **Toggle / mandatory-only (`reasoningEfforts` is empty, `reasoning` supported):** If `mandatory === false`, allow Off/On via `reasoning: { enabled }`; if `mandatory === true`, omit `effort`.
3. **No reasoning:** Omit `reasoning` entirely.

### Free-Tier Reasoning Enforcement & Deterministic Clamping

Ordered scale: `ORDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max"]`.

1. **Enum check:** Reject (`400`) strings outside `ORDER`.
2. **Free-tier reasoning gate:** If `userTier === "free"`:
   - Allowed set is `model.freeReasoningEfforts` (`["low", "medium"]` for `meta/muse-ember-1.1`), defaulting to `"medium"` when omitted.
   - If the client sends an effort that is in `model.reasoningEfforts` (e.g. `"high"`, `"xhigh"`, `"max"`) but **not** in `model.freeReasoningEfforts`, reject with **`403 REASONING_LOCKED`** — never run paid reasoning efforts on a Free account.
3. **Pre-call clamping (for paid tiers, or stale tabs after a self-heal):**
   - Clamp `requested` against the user's allowed set (`freeReasoningEfforts` for Free, `reasoningEfforts` for paid):
     - If `allowed.includes(requested)` → use `requested`.
     - Otherwise, exclude `"none"` (unless user requested `"none"`), pick the **highest supported level below `requested`**, or if none exists below, pick the **lowest supported level above `requested`**.
   - **Never omit `effort` as a generic fallback:** `meta/muse-ember-1.1` has `default_effort: "max"` upstream, so omitting `effort` would quietly spend maximum reasoning on Free users.

| Requested | Allowed Set | Result |
| --- | --- | --- |
| `high` / `xhigh` / `max` (Free user) | `low, medium` (with `high..max` locked) | **`403 REASONING_LOCKED`** |
| `xhigh` (Paid user) | `low, medium, high` | `high` (highest available below) |
| `medium` (Paid user) | `low, high` | `low` (cheaper side on a middle gap) |
| `low` (Paid user) | `none, high, xhigh` | `high` (lowest reasoning level above, not `none`) |
| `none` | `low, medium, high` (mandatory) | `low` (lowest allowed) |
| any | empty (`[]`) | `null` (omit `effort`) |

### Reactive Self-Heal Middleware (`POST /api/chat`)

Normal chats make **zero** OpenRouter metadata calls. Only if OpenRouter rejects `doStream()` with a `400` before streaming starts does `wrapLanguageModel` middleware (`wrapStream`) intervene:

1. Check error: must be a `400 APICallError`, an `effort` must have been sent, and `data.error.metadata.error_type` must not be a known unrelated error (e.g. `context_length_exceeded`). Otherwise rethrow.
2. Fetch fresh metadata for that single model via **`GET https://openrouter.ai/api/v1/model/{slug}`** (~2 KB, ~0.1s; fallback to `/api/v1/models`), coalesced per server instance via an in-process `Map<modelId, Promise>`. Validate `200` response with Zod and verify `id === modelId`.
3. Decide & retry **at most once**:
   - **Requested effort no longer in fresh `supported_efforts`:** Confirmed change → re-clamp (staying within `freeReasoningEfforts` for Free users), retry `doStream()` once with the new effort, remember the healed effort for remaining tool-call steps, and persist via Drizzle (`db.execute(sql\`SELECT public.heal_model_reasoning(...)\`)`) inside Next.js `after()`.
   - **Still listed, but error mentions `reasoning` or `effort`:** Catalog lag → exclude that effort, re-clamp, retry once, **do not persist**.
   - **Otherwise:** Rethrow the original error.
4. **Never retry after streaming has started** (mid-stream errors bypass `doStream()` catch).
5. **Quiet UX note:** Attach `requestedEffort` and `usedEffort` to the assistant message metadata. When they differ, show a subtle inline note (e.g. *"Used High — Extra High is no longer available"*) and refresh that model's levels in Zustand.

---

## 6. Server Layer & REST APIs (Drizzle ORM + Route Handlers)

All client-server communication uses Next.js Route Handlers called via `axios` (per `.agents/rules/api.md`, with `useChat` streaming via `fetch` as the AI SDK exception). Deploy Vercel functions in the same region as Supabase Postgres.

### Server Modules (`web/lib/models/`)

- `web/lib/models/providers.ts` (`import "server-only"`):
  - `ALLOWED_PROVIDERS = ["openai", "anthropic", "gemini", "deepseek", "meta"] as const`
  - Provider display metadata (`id`, `name`, sort order)
  - `REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh", "max"] as const`
  - `clampReasoningEffort(requested, allowed)`
- `web/lib/models/access.ts` (`import "server-only"`):
  - Drizzle queries for `GET /api/models` (`db.select().from(models).where(and(eq(models.isEnabled, true), inArray(models.provider, ALLOWED_PROVIDERS))).orderBy(desc(models.releasedAt))`, joined with `subscriptions`/`plans` and `userFavouriteModels`) and `POST /api/models/favourites` (`db.insert(userFavouriteModels)...onConflictDoNothing()` / `db.delete(userFavouriteModels)...`).
  - `isModelLockedForTier(model, tier)`:
    - `free` ⇒ `!model.isDefault`
    - `lite` ⇒ `minPlan` in `["pro", "ultra"]`
    - `pro` ⇒ `minPlan === "ultra"`
    - `ultra` ⇒ `false`
  - Computes per-effort `{ level, locked }` for each model (`free` ⇒ locked unless in `model.freeReasoningEfforts`, default selection `"medium"` if unlocked else first unlocked).
- `web/lib/models/heal.ts` (`import "server-only"`):
  - OpenRouter single-model fetcher (`GET /api/v1/model/{slug}` + fallback) with in-process `Map<modelId, Promise>` deduplication and Zod validation.
  - `wrapWithReasoningHeal()` AI SDK `wrapLanguageModel` middleware.
  - Calls `db.execute(sql\`SELECT public.heal_model_reasoning(...)\`)` inside `after()` and logs heal events to PostHog/Langfuse.

### REST Endpoints

| Endpoint | Purpose | Key Behavior |
| --- | --- | --- |
| `GET /api/models` | Hydrate model selector | Rate-limited via Upstash **Sliding Window** (`api`: 60/min, see [rate-limiting-spec.md](rate-limiting-spec.md)). Live Drizzle read (`isEnabled = true` AND `provider IN ALLOWED_PROVIDERS`, ordered by `releasedAt DESC`), joined with user's active tier (`subscriptions` + `plans`, defaulting to `"free"`) and `userFavouriteModels`. Computes `locked` per model and `locked` per reasoning effort on the server. If user has no favourite rows yet, defaults to `favourite: true` **only** on `meta/muse-ember-1.1`. |
| `POST /api/models/favourites` | Star / unstar a model | Rate-limited via Upstash **Sliding Window** (`api`: 60/min). Body `{ modelId, favourite }`. Validates model is enabled and unlocked for user's tier; upserts/deletes row via Drizzle (also guarded by `guard_favourite_model` trigger). |
| `POST /api/chat` | Stream chat reply | Rate-limited via Upstash **Sliding Window** (`aiFree`: 10/min for `free`, `aiPaid`: 20/min for `lite`/`pro`/`ultra`, with `ephemeralCache`). Runs live Drizzle transaction (model row + plan & Free-reasoning entitlement via `is_model_allowed_for_user()` + `reserve_chat_credits()`), clamps `reasoningEffort`, calls OpenRouter via `wrapWithReasoningHeal()` using `providerOptions.openrouter.reasoning`, and settles exact credits (`Math.max(1, Math.ceil(usage.cost * 1000))`) + saves reply via Drizzle on finish. |

### Request & Self-Heal Sequence

```mermaid
sequenceDiagram
  actor U as User (Free Account)
  participant UI as ModelSelector + Zustand
  participant API as GET /api/models
  participant CHAT as POST /api/chat + Middleware
  participant DB as Postgres (Drizzle)
  participant OR as OpenRouter

  U->>UI: Opens /chat
  UI->>API: GET /api/models (axios)
  API->>DB: Drizzle read: enabled models (5 labs), tier (free), favourites
  API-->>UI: Muse Ember 1.1 unlocked (only low & medium unlocked), other models locked
  UI-->>U: Favourites shows Muse Ember 1.1, non-default models and paid efforts grayed + LockIcon

  U->>UI: Picks low or medium for Muse Ember 1.1 and sends message
  UI->>CHAT: POST /api/chat (modelId, requestedEffort)
  CHAT->>DB: Drizzle tx: check model + plan + Free effort + reserve_chat_credits()
  alt Locked model, locked effort, or insufficient credits
    CHAT-->>U: 403 MODEL_LOCKED / REASONING_LOCKED or 402 INSUFFICIENT_CREDITS
  else Allowed
    CHAT->>CHAT: Clamp requestedEffort against allowed DB efforts
    CHAT->>OR: streamText via providerOptions.openrouter.reasoning
    alt 400 invalid effort before stream starts
      CHAT->>OR: GET /api/v1/model/slug (coalesced per instance)
      CHAT->>CHAT: Re-clamp against fresh supported_efforts
      CHAT->>OR: Retry streamText once with shifted effort
      OR-->>U: 200 Streamed reply (with requestedEffort/usedEffort note)
      CHAT->>DB: after(): Drizzle execute heal_model_reasoning + save message & settle credits
    else Success
      OR-->>U: 200 Streamed reply
      CHAT->>DB: Drizzle insert message (verified by guard_message_model) & settle credits
    end
  end
```

---

## 7. Client-Side Changes

1. **Remove all client allowlists & mock data:**
   - Remove hardcoded `providers` and `models` from `web/components/chat/data.ts`.
   - Update `web/types/model.ts`:
     - `ProviderId = string` (no hardcoded lab union on the client).
     - `ReasoningEffort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"`.
     - `ReasoningOption = { level: ReasoningEffort; locked: boolean }`.
     - `Model` shape matches the `GET /api/models` DTO (`id`, `name`, `provider`, `favourite`, `locked`, `isDefault`, `reasoningOptions`, `defaultReasoningEffort`, `reasoningMandatory`).
   - Delete unused icon files (`mistral.svg`, `qwen.svg`, `grok.svg`) from `web/public/icons/models/`.
2. **Zustand store (`web/zustand/stores/models-store.ts`):**
   - Hydrates `providers`, `models`, and `selectedModelId` (`defaultModelId`, i.e. `meta/muse-ember-1.1`) from `GET /api/models` via `axios` (`web/lib/api-client.ts`).
   - `modelSelected(id)` ignores models where `locked === true`.
   - `reasoningLevelSelected(level)` ignores efforts where `locked === true`.
   - `favouriteToggled(id)` ignores locked models, optimistically updates state, and calls `POST /api/models/favourites` via `axios` (rolling back on error).
3. **Model Selector UI (`web/components/chat/composer/model-selector.tsx`):**
   - **Locked models:** Rendered grayed out (`opacity-45`, `cursor-not-allowed`, `aria-disabled="true"`) with a `LockIcon` next to the model name; clicking does not select the model.
   - **Unlocked models:** Show colored LobeHub icon, model name, selected checkmark, and toggleable favourite star.
   - **Reasoning pane:** Renders `selected.reasoningOptions` from the API (`None`, `Minimal`, `Low`, `Medium`, `High`, `Extra High`, `Max`), marking `selected.defaultReasoningEffort` as `Default`. Locked efforts (e.g. `Minimal`, `High`, `Extra High`, `Max` on Free) are grayed out with a `LockIcon` and non-selectable.

---

## 8. Acceptance Checks

- [x] No hardcoded provider allowlist or model list exists on the client.
- [x] `planTierEnum` in `web/drizzle/schema/enums.ts` is updated to `["free", "lite", "pro", "ultra"]` and credit allowances match Free (`150`), Lite `$10` (`5,000`), Pro `$20` (`10,000`), Ultra `$100` (`50,000`) at `1,000 credits = $1.00` upstream cost.
- [x] Drizzle schema `check()` constraints on `models` reject disallowed providers, mismatched `isDefault` vs `minPlan = 'free'`, invalid effort values, `freeReasoningEfforts` outside `reasoningEfforts`, and `defaultReasoningEffort` outside `reasoningEfforts`.
- [x] Drizzle Kit custom migration applies `SELECT`-only grants for `studybot_app` on `models` and `model_capabilities`, `EXECUTE` on `public.heal_model_reasoning()`, and `BEFORE INSERT OR UPDATE` triggers on `messages`, `user_settings`, and `user_favourite_models`.
- [x] On a Free account, only `meta/muse-ember-1.1` is selectable (and starred by default), and only **`low`** and **`medium`** reasoning levels are unlocked (defaulting to `medium`); all other models and reasoning levels are grayed out with a `LockIcon` and rejected (`403`) on the server if submitted.
- [x] Normal chats make zero OpenRouter metadata fetches; a `400` effort error triggers `wrapLanguageModel` middleware, fetches `/api/v1/model/{slug}`, re-clamps, retries once, calls `heal_model_reasoning()` via Drizzle in `after()`, and shows a subtle inline shift note.
- [x] Sliding Window rate limits (`@upstash/ratelimit` with `ephemeralCache`) enforce 60/min on `GET /api/models` & `POST /api/models/favourites`, 10/min on `POST /api/chat` for `free`, and 20/min for `lite`/`pro`/`ultra` (returning `429` with `Retry-After`).
- [x] Running `pnpm models:refresh` as `postgres` updates reasoning metadata for existing DB rows via Drizzle without adding new models.
