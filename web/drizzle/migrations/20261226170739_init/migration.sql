CREATE TYPE "assignment_status" AS ENUM('draft', 'in_progress', 'submitted');--> statement-breakpoint
CREATE TYPE "billing_interval" AS ENUM('month', 'year');--> statement-breakpoint
CREATE TYPE "credit_reason" AS ENUM('monthly_grant', 'chat', 'scan', 'humanize', 'rollover', 'expiry', 'refund');--> statement-breakpoint
CREATE TYPE "field_source" AS ENUM('assignment_title', 'student_name', 'university', 'course', 'instructor', 'due_date', 'custom');--> statement-breakpoint
CREATE TYPE "file_kind" AS ENUM('pdf', 'docx', 'xlsx', 'pptx', 'md', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg');--> statement-breakpoint
CREATE TYPE "grant_source" AS ENUM('plan', 'topup', 'proration', 'adjustment');--> statement-breakpoint
CREATE TYPE "humanize_readability" AS ENUM('high_school', 'university', 'doctorate', 'journalist', 'marketing');--> statement-breakpoint
CREATE TYPE "humanize_strength" AS ENUM('quality', 'balanced', 'more_human');--> statement-breakpoint
CREATE TYPE "ledger_kind" AS ENUM('grant', 'reserve', 'settle', 'release', 'expire', 'adjustment');--> statement-breakpoint
CREATE TYPE "message_role" AS ENUM('user', 'assistant', 'system');--> statement-breakpoint
CREATE TYPE "parse_status" AS ENUM('pending', 'ready', 'failed');--> statement-breakpoint
CREATE TYPE "plan_tier" AS ENUM('free', 'lite', 'pro', 'ultra');--> statement-breakpoint
CREATE TYPE "sub_status" AS ENUM('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused', 'trial_ended');--> statement-breakpoint
CREATE TYPE "template_category" AS ENUM('essay', 'lab_report', 'report', 'cover_page');--> statement-breakpoint
CREATE TYPE "theme" AS ENUM('light', 'dark', 'system');--> statement-breakpoint
CREATE TYPE "user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" "user_role" DEFAULT 'user'::"user_role" NOT NULL,
	"banned" boolean DEFAULT false NOT NULL,
	"ban_reason" text,
	"ban_expires" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"token" text NOT NULL UNIQUE,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"impersonated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"password" text,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"key" text NOT NULL UNIQUE,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"polar_product_id" uuid PRIMARY KEY,
	"tier" "plan_tier" NOT NULL,
	"interval" "billing_interval" NOT NULL,
	CONSTRAINT "uq_plans_tier_interval" UNIQUE("tier","interval"),
	CONSTRAINT "ck_plans_paid_tier" CHECK ("tier" <> 'free')
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" uuid PRIMARY KEY,
	"theme" "theme" DEFAULT 'system'::"theme" NOT NULL,
	"default_model_id" text,
	"default_template_id" uuid,
	"notifications" jsonb DEFAULT '{}' NOT NULL,
	"privacy" jsonb DEFAULT '{}' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_favourite_models" (
	"user_id" uuid,
	"model_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_favourite_models_pkey" PRIMARY KEY("user_id","model_id")
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL UNIQUE,
	"polar_subscription_id" uuid NOT NULL UNIQUE,
	"polar_product_id" uuid NOT NULL,
	"status" "sub_status" NOT NULL,
	"current_period_end" timestamp with time zone NOT NULL,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"ends_at" timestamp with time zone,
	"canceled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "credit_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"source" "grant_source" NOT NULL,
	"amount" integer NOT NULL,
	"remaining" integer NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_credit_grants_remaining" CHECK ("remaining" BETWEEN 0 AND "amount")
);
--> statement-breakpoint
CREATE TABLE "credit_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"grant_id" uuid NOT NULL,
	"kind" "ledger_kind" NOT NULL,
	"delta" integer NOT NULL,
	"reason" "credit_reason" NOT NULL,
	"idempotency_key" uuid,
	"message_id" uuid,
	"scan_id" uuid,
	"humanize_run_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_events" (
	"id" text PRIMARY KEY,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "chats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"pinned_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"chat_id" uuid NOT NULL,
	"role" "message_role" NOT NULL,
	"parts" jsonb NOT NULL,
	"model_id" text,
	"reasoning_effort" text,
	"skill_id" uuid,
	"humanized" boolean DEFAULT false NOT NULL,
	"feedback" smallint,
	"credits_used" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_messages_feedback" CHECK ("feedback" IN (-1, 1)),
	CONSTRAINT "ck_messages_reasoning_effort" CHECK ("reasoning_effort" IS NULL OR "reasoning_effort" IN ('none','minimal','low','medium','high','xhigh','max'))
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"message_id" uuid,
	"kind" "file_kind" NOT NULL,
	"name" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"r2_key" text NOT NULL UNIQUE,
	"parse_status" "parse_status" DEFAULT 'pending'::"parse_status" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "models" (
	"id" text PRIMARY KEY,
	"provider" text NOT NULL,
	"name" text NOT NULL,
	"cost_tier" smallint NOT NULL,
	"reserve_credits" integer NOT NULL,
	"min_plan" "plan_tier" DEFAULT 'lite'::"plan_tier" NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"reasoning_efforts" text[] DEFAULT '{}'::text[] NOT NULL,
	"free_reasoning_efforts" text[] DEFAULT '{}'::text[] NOT NULL,
	"default_reasoning_effort" text,
	"reasoning_mandatory" boolean DEFAULT false NOT NULL,
	"released_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_models_provider" CHECK ("provider" IN ('openai', 'anthropic', 'gemini', 'deepseek', 'meta')),
	CONSTRAINT "ck_models_default_free" CHECK ("is_default" = ("min_plan" = 'free')),
	CONSTRAINT "ck_models_reserve_credits" CHECK ("reserve_credits" > 0),
	CONSTRAINT "ck_models_reasoning_efforts" CHECK ("reasoning_efforts" <@ ARRAY['none','minimal','low','medium','high','xhigh','max']::text[] AND array_position("reasoning_efforts", NULL) IS NULL),
	CONSTRAINT "ck_models_free_reasoning" CHECK ("free_reasoning_efforts" <@ "reasoning_efforts" AND array_position("free_reasoning_efforts", NULL) IS NULL AND ("is_default" = (cardinality("free_reasoning_efforts") > 0) OR cardinality("reasoning_efforts") = 0)),
	CONSTRAINT "ck_models_default_reasoning" CHECK ("default_reasoning_effort" IS NULL OR "default_reasoning_effort" = ANY("reasoning_efforts"))
);
--> statement-breakpoint
CREATE TABLE "model_capabilities" (
	"model_id" text,
	"capability" text,
	CONSTRAINT "model_capabilities_pkey" PRIMARY KEY("model_id","capability")
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"command" text NOT NULL,
	"instructions" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quizzes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"message_id" uuid NOT NULL UNIQUE,
	"title" text NOT NULL,
	"question_count" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quiz_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"quiz_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"prompt" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct_index" smallint NOT NULL,
	"explanation" text NOT NULL,
	CONSTRAINT "ck_quiz_questions_correct_index" CHECK ("correct_index" >= 0)
);
--> statement-breakpoint
CREATE TABLE "quiz_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"quiz_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"answers" jsonb DEFAULT '{}' NOT NULL,
	"correct_count" smallint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid,
	"name" text NOT NULL,
	"description" text,
	"category" "template_category" NOT NULL,
	"source_file_id" uuid,
	"body" jsonb NOT NULL,
	"page_setup" jsonb NOT NULL,
	"usage_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "template_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"template_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"fill_from" "field_source" NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"position" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"chat_id" uuid,
	"template_id" uuid,
	"title" text NOT NULL,
	"doc" jsonb NOT NULL,
	"status" "assignment_status" DEFAULT 'draft'::"assignment_status" NOT NULL,
	"ai_score" smallint,
	"field_values" jsonb DEFAULT '{}' NOT NULL,
	"word_target" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_assignments_ai_score" CHECK ("ai_score" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "ai_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"assignment_id" uuid NOT NULL,
	"zerogpt_id" text UNIQUE,
	"ai_pct" numeric(5,2) NOT NULL,
	"text_words" integer NOT NULL,
	"ai_words" integer NOT NULL,
	"feedback" text NOT NULL,
	"flagged_sentences" jsonb NOT NULL,
	"sentences" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_ai_scans_ai_pct" CHECK ("ai_pct" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "humanize_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"assignment_id" uuid NOT NULL,
	"readability" "humanize_readability" NOT NULL,
	"purpose" text NOT NULL,
	"strength" "humanize_strength" NOT NULL,
	"zerogpt_model" text NOT NULL,
	"keep_citations" boolean DEFAULT true NOT NULL,
	"passages" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "share_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"token" text NOT NULL UNIQUE,
	"chat_id" uuid,
	"assignment_id" uuid,
	"created_by" uuid NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ck_share_links_one_target" CHECK (("chat_id" IS NOT NULL) <> ("assignment_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX "idx_sessions_user" ON "sessions" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_accounts_user" ON "accounts" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_accounts_provider_account" ON "accounts" ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "idx_verifications_identifier" ON "verifications" ("identifier");--> statement-breakpoint
CREATE INDEX "idx_user_favourite_models_model" ON "user_favourite_models" ("model_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_credit_grants_plan_period" ON "credit_grants" ("user_id","period_start") WHERE "source" = 'plan';--> statement-breakpoint
CREATE INDEX "idx_credit_grants_live" ON "credit_grants" ("user_id","expires_at") WHERE "remaining" > 0;--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_user_created" ON "credit_ledger" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_grant" ON "credit_ledger" ("grant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_credit_ledger_request" ON "credit_ledger" ("idempotency_key","kind","grant_id") WHERE "idempotency_key" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_message" ON "credit_ledger" ("message_id") WHERE "message_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_scan" ON "credit_ledger" ("scan_id") WHERE "scan_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_credit_ledger_humanize_run" ON "credit_ledger" ("humanize_run_id") WHERE "humanize_run_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_chats_user_updated" ON "chats" ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "idx_chats_title_trgm" ON "chats" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_messages_chat_created" ON "messages" ("chat_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_messages_model" ON "messages" ("model_id");--> statement-breakpoint
CREATE INDEX "idx_messages_skill" ON "messages" ("skill_id") WHERE "skill_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_files_user_created" ON "files" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_files_message" ON "files" ("message_id");--> statement-breakpoint
CREATE INDEX "idx_models_enabled_provider" ON "models" ("provider","released_at") WHERE "is_enabled" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_skills_user_command" ON "skills" ("user_id","command");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_quiz_questions_quiz_position" ON "quiz_questions" ("quiz_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_quiz_attempts_quiz_user" ON "quiz_attempts" ("quiz_id","user_id");--> statement-breakpoint
CREATE INDEX "idx_quiz_attempts_user" ON "quiz_attempts" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_templates_user" ON "templates" ("user_id");--> statement-breakpoint
CREATE INDEX "idx_templates_name_trgm" ON "templates" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "uq_template_fields_template_key" ON "template_fields" ("template_id","key");--> statement-breakpoint
CREATE INDEX "idx_assignments_user_updated" ON "assignments" ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "idx_assignments_chat" ON "assignments" ("chat_id");--> statement-breakpoint
CREATE INDEX "idx_assignments_template" ON "assignments" ("template_id");--> statement-breakpoint
CREATE INDEX "idx_assignments_title_trgm" ON "assignments" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "idx_ai_scans_assignment_created" ON "ai_scans" ("assignment_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_humanize_runs_assignment_created" ON "humanize_runs" ("assignment_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_share_links_chat" ON "share_links" ("chat_id");--> statement-breakpoint
CREATE INDEX "idx_share_links_assignment" ON "share_links" ("assignment_id");--> statement-breakpoint
CREATE INDEX "idx_share_links_created_by" ON "share_links" ("created_by");--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_default_model_id_models_id_fkey" FOREIGN KEY ("default_model_id") REFERENCES "models"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_default_template_id_templates_id_fkey" FOREIGN KEY ("default_template_id") REFERENCES "templates"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "user_favourite_models" ADD CONSTRAINT "user_favourite_models_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_favourite_models" ADD CONSTRAINT "user_favourite_models_model_id_models_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_polar_product_id_plans_polar_product_id_fkey" FOREIGN KEY ("polar_product_id") REFERENCES "plans"("polar_product_id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "credit_grants" ADD CONSTRAINT "credit_grants_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_grant_id_credit_grants_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "credit_grants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_scan_id_ai_scans_id_fkey" FOREIGN KEY ("scan_id") REFERENCES "ai_scans"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD CONSTRAINT "credit_ledger_humanize_run_id_humanize_runs_id_fkey" FOREIGN KEY ("humanize_run_id") REFERENCES "humanize_runs"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "chats" ADD CONSTRAINT "chats_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_model_id_models_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_skill_id_skills_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "model_capabilities" ADD CONSTRAINT "model_capabilities_model_id_models_id_fkey" FOREIGN KEY ("model_id") REFERENCES "models"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "skills" ADD CONSTRAINT "skills_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_quiz_id_quizzes_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_quiz_id_quizzes_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "templates" ADD CONSTRAINT "templates_source_file_id_files_id_fkey" FOREIGN KEY ("source_file_id") REFERENCES "files"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "template_fields" ADD CONSTRAINT "template_fields_template_id_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "assignments" ADD CONSTRAINT "assignments_template_id_templates_id_fkey" FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "ai_scans" ADD CONSTRAINT "ai_scans_assignment_id_assignments_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "humanize_runs" ADD CONSTRAINT "humanize_runs_assignment_id_assignments_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_chat_id_chats_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_assignment_id_assignments_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "share_links" ADD CONSTRAINT "share_links_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE CASCADE;