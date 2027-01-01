# Tech Stack

The tools StudyBot is built with. **Status** says whether a tool is already in the code, installed but not wired up, or only planned.

- **In use:** imported and running in `web/`.
- **Installed:** in `web/package.json`, not imported yet.
- **Planned:** chosen, not installed yet.

The reasons and alternatives for each choice are in the "Stack choices" table in [README.md](README.md).

## Frontend

| Area | Tool | Version | Status |
| --- | --- | --- | --- |
| Framework | Next.js (App Router, Turbopack), `cacheComponents`, `partialPrefetching` | 16.4.6 | In use |
| UI runtime | React with the React Compiler (`babel-plugin-react-compiler`) | 19.3.0 | In use |
| Language | TypeScript (6.0.x: highest version typescript-eslint and eslint-config-next accept) | 6.0.3 | In use |
| Styling | Tailwind CSS (`@tailwindcss/turbopack`), `tw-animate-css` | 4.3.3 | In use |
| UI components | shadcn/ui (`radix-ui`, `vaul`, `cmdk`, `class-variance-authority`) | shadcn 4.23.1 | In use |
| Icons | `lucide-react` | 1.83.0 | In use |
| State management | Zustand (domain stores in `web/zustand/stores/`) | 5.1.0 | In use |
| Theming | `next-themes` (light, dark, system) | 0.4.6 | In use |
| Fonts | Geist and Geist Mono (`next/font/google`) | — | In use |
| Markdown for streamed replies | Streamdown | 2.8.1 | Installed |
| Code blocks in replies | shadcn/ui `code-block` with `shiki` syntax highlighting (each language loads on first use) | shiki 4.8.3 | In use |
| Client fuzzy search | `fuse.js`, for data already loaded in the stores | — | Planned |

## Backend

| Area | Tool | Version | Status |
| --- | --- | --- | --- |
| App and API | Next.js Route Handlers as REST APIs for everything (CRUD, autosave, chat stream, webhooks, presigned URLs, downloads). No Server Actions | 16.4.6 | Planned |
| API client | axios (one shared instance in `lib/api-client.ts`); AI SDK `useChat` for the chat stream, Better Auth `authClient` for auth | 1.22.0 | Planned |
| Validation | Zod (forms, API bodies, AI tool inputs, env vars) | 4.6.7 | Installed |
| Database | PostgreSQL hosted on Supabase | — | Planned |
| ORM and migrations | Drizzle ORM (`postgres` driver) and drizzle-kit | 0.45.4 / 0.31.11 | Installed |
| Server fuzzy search | Postgres `pg_trgm` extension with GIN trigram indexes, used when client search finds nothing | — | Planned |
| Vector search | Postgres `pgvector` with an HNSW index (1536-dimension embeddings) | — | Planned |
| Auth | Better Auth (Drizzle adapter, sessions in Postgres). Sign-in: email + password (with email verification and password reset) and Google OAuth (`socialProviders.google`), with account linking on the same email | 1.7.29 | Installed |
| Transactional email | Resend (`resend` SDK): Better Auth verification and password-reset emails, sent from our own verified domain | — | Planned |
| Rate limits and cache | Upstash Redis (`@upstash/ratelimit`) | — | Planned |
| Background jobs | Upstash QStash (`@upstash/qstash`), delivering queued jobs and crons to Next.js Route Handlers | — | Planned |
| File storage | Supabase Storage (`@supabase/supabase-js`, private bucket with signed upload and download URLs) | — | Planned |

## AI

| Area | Tool | Version | Status |
| --- | --- | --- | --- |
| Streaming | Vercel AI SDK (`ai`, `@ai-sdk/react`: `streamText`, `useChat`) | 7.0.184 / 4.0.189 | Installed |
| LLM gateway | OpenRouter (`@openrouter/ai-sdk-provider`), with zero-data-retention routing | 3.1.0 | Installed |
| Web search | OpenRouter built-in web search (`:online` / `openrouter:web_search` via `@openrouter/ai-sdk-provider`) | 3.1.0 | Installed |
| File parsing | TypeScript parsers (`unpdf` for PDF, `mammoth` for DOCX, `xlsx` for spreadsheets) | — | Planned |
| AI detection | ZeroGPT Business API (`detectText`, pay as you go) | — | Planned |
| Humanizer | Our own rewrite pipeline through OpenRouter | — | Planned |

## Documents

| Area | Tool | Status |
| --- | --- | --- |
| Template import | `unpdf` (PDF) and `mammoth` (DOCX) to Markdown | Planned |
| Export | `docx` + `marked` for Word, `@react-pdf/renderer` for PDF | Planned |

## Payments

| Area | Tool | Status |
| --- | --- | --- |
| Billing | Polar (merchant of record): checkout, customer portal, subscriptions, usage-based billing, webhooks | Planned |
| Fallback | Paddle (merchant of record), if Polar can't pay out to Pakistan | — |

Polar pays sellers through Stripe Connect Express. Confirm Pakistan is on [Polar's supported countries](https://polar.sh/docs/merchant-of-record/supported-countries) before building on it.

## Monitoring

| Area | Tool | Status |
| --- | --- | --- |
| Analytics and performance | PostHog (`posthog-js`, `posthog-node`), with message text redacted | Planned |
| LLM tracing and cost | Langfuse, with message text redacted | Planned |

## Tooling

| Area | Tool | Notes |
| --- | --- | --- |
| Package manager | pnpm 12.21.0 | |
| Linting | ESLint 9 with `eslint-config-next` | Includes the React Compiler rules |
| Formatting | Prettier 3 | Run `pnpm dlx prettier@3 --write . '!pnpm-lock.yaml'` from `web/` after code work |
