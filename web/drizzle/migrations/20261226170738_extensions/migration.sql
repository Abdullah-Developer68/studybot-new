-- Trigram search indexes need pg_trgm; Supabase keeps extensions in their own schema
CREATE SCHEMA IF NOT EXISTS extensions;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;
