# StudyBot architecture

The proposed system and database design for StudyBot. **Part of the backend is built:** the Drizzle schema and migrations, email and password sign-in, models and plan locks, credits, streaming chat, and rate limits. Files, templates, assignments, scans, exports, billing and background jobs are not built. The diagrams are the original plan, so where they differ from the code, `web/drizzle/schema` is right.

Open the `.html` files in a browser. They were made with the `diagram-design` skill using the `studybot` profile (colours from `web/app/globals.css`). The design was reviewed by Gemini (see [Gemini review](#gemini-review)).

## Diagrams

| # | File | What it shows |
| --- | --- | --- |
| 01 | [01-system-overview.html](01-system-overview.html) | Every part of the system and how they call each other |
| 02 | [02-chat-message-sequence.html](02-chat-message-sequence.html) | One chat message, from the browser to the model stream and back |
| 03 | [03-background-jobs.html](03-background-jobs.html) | The four background jobs: convert template, export, ingest file, scan + humanize |
| 04 | [04-assignment-from-template.html](04-assignment-from-template.html) | The planned "make an assignment from a referenced template in chat" flow |
| 05 | [05-database-overview.html](05-database-overview.html) | The 8 core entities and their relationships |
| 06 | [06-schema-identity-billing.html](06-schema-identity-billing.html) | Tables: users, subscriptions, credit grants, credit ledger |
| 07 | [07-schema-chat-files.html](07-schema-chat-files.html) | Tables: threads, messages, attachments, files, file chunks |
| 08 | [08-schema-skills-templates.html](08-schema-skills-templates.html) | Tables: skills, templates, template assets |
| 09 | [09-schema-assignments-scans.html](09-schema-assignments-scans.html) | Tables: assignments, versions, AI scans, exports |

## Stack choices

| Area | Choice | Alternative | Why |
| --- | --- | --- | --- |
| App and API | Next.js 16 Route Handlers as REST APIs for everything, called with axios. No Server Actions | Server Actions, or tRPC | One way to reach the server: plain REST that any client can call and that's easy to test. `useChat` streams, webhook signatures and binary downloads need Route Handlers anyway. |
| Auth | Better Auth (Drizzle adapter, sessions in Postgres) | Clerk | Users and sessions live in our own database, so account deletion is one place and it costs less. Open to anyone; no student verification. Sign-in methods: email + password and Google OAuth, linked when the email matches. |
| Transactional email | Resend (`resend` SDK) for Better Auth verification and password-reset emails | Nodemailer + SMTP, Postmark | Simple TypeScript SDK and a free tier (about 3,000 emails a month, 100 a day) that covers development and early launch. Needs our own verified domain to send to real users. |
| LLM gateway | OpenRouter through `@openrouter/ai-sdk-provider`, with ZDR provider routing | One SDK per provider | Already installed, covers every model in the picker, and lets the server lock models by plan. |
| Streaming | Vercel AI SDK (`streamText`, `useChat`, streamdown) | Custom SSE | Already installed. Typed tool parts can render citations, quizzes and document cards in the chat. `onFinish` saves the reply and settles credits. |
| Search | `fuse.js` on the client for data already loaded in the stores (threads, templates, document names). Postgres `pg_trgm` with GIN trigram indexes on the server, as a debounced fallback when the client finds nothing | Meilisearch or Typesense | Client search is instant and typo-tolerant. `pg_trgm` covers records not loaded yet, with no extra service to run. See [fuzzy-search-spec.md](../specs/fuzzy-search-spec.md). |
| Vectors | Postgres `pgvector` with an HNSW index, 1536-dimension embeddings | Qdrant or Pinecone | One database: chunk search can join on files and threads, and deletes cascade. |
| File parsing | TypeScript parsers (`unpdf`, `mammoth`, `xlsx`) in Next.js Route Handlers | Docling, LlamaParse | Runs in pure TypeScript with no Python/Docker worker, and student files don't go to a third-party parser. |
| File storage | Supabase Storage (`@supabase/supabase-js`), private bucket with signed upload and download URLs | Cloudflare R2, S3 + CloudFront | Already part of our Supabase project—no extra vendor or S3 SDK needed, with easy migration to R2 later if egress grows. |
| Background jobs | Upstash QStash (`@upstash/qstash`) calling Next.js Route Handlers | Trigger.dev, pg-boss | Serverless-native queues and crons with retries and signature verification; shares the same Upstash account as Redis and needs no separate worker server. |
| Web search | OpenRouter built-in web search (`:online` / `openrouter:web_search` via `@openrouter/ai-sdk-provider`) | Tavily | Already included with OpenRouter—no extra SDK, API key, or billing account, and search cost is returned in OpenRouter usage metadata. |
| Template import | `unpdf` (PDF) and `mammoth` (DOCX) to Markdown + front matter | Docling, Pandoc, Unstructured API | Pure TypeScript inside Next.js, keeps the ZDR promise, and needs no external binaries. |
| Export | `docx` + `marked` for Word, `@react-pdf/renderer` for PDF | Pandoc, Typst, WeasyPrint | Pure TypeScript exports with full control over A4/Letter, margins, line spacing, running headers/footers, and hanging indents—no Docker worker needed. |
| AI detection | ZeroGPT Business API (`detectText`): one AI score plus flagged sentences; per-paragraph scores are worked out from those | Self-hosted detector | Commercial detectors keep up with new models. |
| Humanizer | Our own rewrite pipeline through OpenRouter. Citations and quotes are swapped for placeholders before the rewrite, then re-scanned | A third-party humanizer API | This is the only way to guarantee "keep citations and quotes", and it keeps ZDR. |
| Billing | Polar (merchant of record): Checkout, Customer Portal, Subscriptions and usage-based billing, with webhooks to our Route Handlers | Paddle (merchant of record) | Stripe doesn't onboard businesses registered in Pakistan. As merchant of record, Polar handles global VAT and sales tax, and it has a TypeScript SDK and Next.js adapter. Polar pays out through Stripe Connect Express, so confirm Pakistan is on its payout list before building (see open risks). |
| Rate limits | Upstash Redis (`@upstash/ratelimit`) | Postgres advisory locks | Stops credit-drain abuse on chat, scans and exports. |
| Monitoring | PostHog (`posthog-js`, `posthog-node`) + Langfuse, with message bodies redacted | Sentry, Datadog | Product analytics, performance tracking, and LLM cost tracing without storing student text. |

## Data model

### Ownership and deletes

- Every row belongs to one user (`user_id`). Built-in templates and starter skills have `user_id` null.
- Content tables (threads, files, skills, templates, assignments, exports) use `ON DELETE CASCADE` from `users`.
- Billing tables (subscriptions, credit grants, ledger) use `RESTRICT`. Invoices and the ledger must be kept, so a deleted account is soft-deleted (`deleted_at`). A purge job then deletes the user's content and anonymises the `users` row. The row itself is never removed.
- Links that are only a reference use `SET NULL`: `templates.source_file_id`, `assignments.template_id`, `assignments.source_thread_id`, `exports.assignment_id`, `messages.skill_id`, `messages.template_id`. Exports keep their row so the Free plan's 3 exports a month still count after an assignment is deleted.

### Enums

| Enum | Values |
| --- | --- |
| `plan_tier` | `free`, `lite`, `pro`, `ultra` |
| `sub_status` | `incomplete`, `incomplete_expired`, `trialing`, `active`, `past_due`, `canceled`, `unpaid`, `paused`, `trial_ended` |
| `message_role` | `user`, `assistant`, `system` |
| `file_status` | `uploading`, `processing`, `ready`, `failed` |
| `tpl_category` | `essay`, `lab_report`, `report`, `cover_page`, `custom` |
| `asg_status` | `draft`, `in_progress`, `submitted` |
| `version_reason` | `autosave`, `manual`, `ai_edit`, `pre_humanize` |
| `grant_source` | `plan`, `topup`, `proration`, `adjustment` |
| `ledger_kind` | `grant`, `reserve`, `settle`, `release`, `expire`, `adjustment` |
| `export_format` | `docx`, `pdf` |

### JSONB or columns

- **Columns** for anything we filter, join, sort or count for quotas: threads, messages, files, chunks, assignments, exports, grants.
- **`jsonb`** for document-shaped data read as a whole:
  - `messages.parts`: the AI SDK `UIMessage` parts (text, reasoning, tool calls, sources, quiz and document cards);
  - `templates.fields_schema`, `templates.page_setup` and the header and footer;
  - `assignments.field_values`;
  - `ai_scans.paragraph_scores`;
  - `users.preferences`.

### Markdown storage

- Templates and assignments are stored as Markdown: `templates.markdown_body` and `assignments.markdown_content`.
- Layout and fields live in sibling `jsonb` columns. They are written out as YAML front matter when someone downloads the `.md`.
- Uploaded DOCX and PDF templates are converted once by the Convert template job.

### Autosave and versions

- The editor saves about 1.5–2 s after typing stops. It updates `assignments` in place with an optimistic lock on its current `version_no` (`WHERE version_no = $expected`).
- An `assignment_versions` row is written:
  - every ~5 minutes of active editing;
  - before every AI edit or humanizer run;
  - on a manual checkpoint.
- Old autosave versions are pruned past a limit (for example 50).

### Credit ledger

Credits are grants plus an append-only ledger, never a single balance column.

1. **Grant.** Each renewal inserts a `credit_grants` row. Its `expires_at` is the period end plus the rollover months: Free 0, Lite 1, Pro 2, Ultra 3. The code creates it on the first message of a period (`web/lib/credits.ts`).
2. **Reserve.** Before a stream or job starts:
   - lock the user's live grants (`SELECT … FOR UPDATE`);
   - write `reserve` entries for the worst-case cost, using grants that expire first;
   - attach an `idempotency_key`.
3. **Settle and release.** In `onFinish`, write `settle` for the real cost and `release` the unused part back to its grant. A dropped stream releases the whole reservation.
4. **Expire.** A scheduled job writes `expire` entries for grants past `expires_at`.

The balance is the sum of `remaining` on live grants. `reference_id` and `reference_type` link each entry to the message, scan, humanize run or export that spent it.

### Tables not drawn

The diagram-design budget is at most 5 tables per schema diagram and 8 entities per ER diagram, so these tables are planned but not drawn:

| Table | Purpose |
| --- | --- |
| `sessions`, `accounts`, `verifications` | Better Auth's own tables |
| `courses` | Course tags such as BIO 210 on threads and assignments |
| `thread_shares` | Share links for a chat (token, expiry) |
| `quiz_sessions` | Quiz mode answers and progress |
| `models`, `model_capabilities` | Model list, credit reserve, plan lock and reasoning levels; added by hand (see [models-spec.md](../specs/models-spec.md)) |

## Gemini review

The design was sent to Gemini through a T3 delegate task, with the feature list, the chat UI spec, `package.json`, `next.config.ts`, `web/types` and `web/zustand/stores`. We asked for `gemini-4-neon` with high thinking; the provider reported running `gemini-4-neon-high`. Full reply: [Gemini: StudyBot architecture + DB review](t3-thread://v2/d3fe93ed-87d3-42e2-8a13-6d24becbdf9e/thread:delegated-task:command%3Amcp%3Acdf9c663-9356-4b96-9f81-6b091ed96275%3Adelegate-task%3A7d5dac55-5e15-4e7d-bc74-e98340891cc0).

**Where we agree.** Gemini and these diagrams agree on most points:

- the whole stack table above;
- Postgres + pgvector instead of a separate vector database;
- grants plus an append-only ledger with reserve, settle and release;
- Markdown with `jsonb` layout data;
- `messages.parts` as `jsonb`;
- `SET NULL` for exports;
- creating an `assignments` row as soon as a chat makes an assignment, linked by `source_thread_id`.

**Taken from Gemini.**

- Starter skills have `user_id` null, the same as built-in templates.
- Ledger entries point at what spent the credits with `reference_id` and `reference_type`, not only `message_id`.
- A version number on `assignments` (`version_no` here) gives optimistic locking on autosave.

**Where these diagrams differ.**

- **`ai_scans` belongs to an assignment.** `assignment_id` is NOT NULL and cascades. Gemini made it nullable and added `template_id` so template scans could be stored too. Template-editor scans are shown live and are not stored, so one owner keeps the table simpler. Revisit this if template scans need history.
- **No cached balance in Redis.** Gemini suggested a "hot balance cache" in Upstash. The ledger in Postgres is the only source of truth, and a cache could let two tabs spend the same credits.
- **No `balance_after` column on the ledger.** It is only correct while the grant rows are locked. The sum of live grants gives the same answer without a second place to keep in sync.

## Risks and open questions

Ranked, mostly from Gemini's review:

1. **Zero data retention promise.** The landing page promises no training and zero data retention. That only holds if:
   - OpenRouter runs with ZDR on, which removes some providers and models;
   - the embedding, web search and detector vendors sign zero-retention agreements;
   - Sentry and Langfuse redact message and document text.

   Decide whether ZDR covers every vendor or only model calls, and word the landing page to match.
2. **Markdown can't express Word layout.** Headers and footers with three slots, different first/odd/even pages, cropped and wrapped images and hanging indents are not standard Markdown. A StudyBot Markdown dialect (front matter + directives) must be defined before the editor, the AI output and the Pandoc/Typst export are built. Otherwise they will drift apart.
3. **Cost and policy of scans and the humanizer.**
   - **Cost.** Paragraph scans plus several humanizer passes can cost more than the £5.59 Pro plan brings in, unless credits are priced per 1,000 words.
   - **Policy.** Payment providers (Polar runs a seller review) and some LLM providers check products marketed to bypass AI detectors. Read their acceptable-use policies before launch and decide how billing and marketing describe the humanizer.
4. **Polar payouts from Pakistan.** Polar pays sellers through Stripe Connect Express, which needs a local bank account in the seller's own country and currency. Pakistan was not confirmed on Polar's payout list. Check [Polar's supported countries](https://polar.sh/docs/merchant-of-record/supported-countries) or ask Polar support before integrating. Paddle (payouts by wire or Payoneer) is the fallback.
5. **Zustand stores and `cacheComponents`.** `next.config.ts` turns on `cacheComponents`, and the stores in `web/zustand/stores/` are module-level singletons. That is fine for UI state set in the browser. Once real user data is loaded during server rendering, it can leak between requests. Move to per-request store providers (still exporting only custom hooks) before wiring real data.
6. **Credits under concurrency.** Without row locks, reserve/settle and idempotency keys:
   - two tabs can overspend;
   - a dropped stream can double-charge or give away free tokens.
7. **Chat-to-assignment decisions.** The six open questions in [feature-list.md](../specs/feature-list.md) change the schema and the stream design. The most important ones:
   - how a template is referenced;
   - whether missing fields are asked for or filled from the profile;
   - whether the scan runs on its own.

   Diagram 04 assumes the AI asks once for missing fields and saves a draft straight away.
