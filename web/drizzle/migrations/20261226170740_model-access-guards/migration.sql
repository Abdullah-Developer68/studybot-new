-- 1. Runtime role. Created without login; give it a password with
--    ALTER ROLE studybot_app LOGIN PASSWORD '...' and use it in DATABASE_URL.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'studybot_app') THEN
    CREATE ROLE studybot_app NOLOGIN;
  END IF;
END
$$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public, extensions TO studybot_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO studybot_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO studybot_app;
--> statement-breakpoint
-- The model catalog is read-only at runtime, and the credit ledger is append-only
REVOKE INSERT, UPDATE, DELETE ON public.models, public.model_capabilities FROM studybot_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE ON public.credit_ledger FROM studybot_app;
--> statement-breakpoint
-- Supabase's Data API roles get nothing: only our server reads the database
DO $$
DECLARE
  api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format('REVOKE ALL ON SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM %I', api_role);
      EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', api_role);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', api_role);
    END IF;
  END LOOP;
END
$$;
--> statement-breakpoint
-- 2. Self-heal: the only way the runtime can change a model row.
--    Touches reasoning columns of an enabled model and nothing else.
CREATE FUNCTION public.heal_model_reasoning(
  p_id text,
  p_efforts text[],
  p_default text,
  p_mandatory boolean
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  effort_order CONSTANT text[] := ARRAY['none','minimal','low','medium','high','xhigh','max'];
  is_default_model boolean;
  current_free text[];
  new_efforts text[];
  new_free text[] := '{}';
  new_default text;
BEGIN
  SELECT m.is_default, m.free_reasoning_efforts
    INTO is_default_model, current_free
    FROM public.models m
   WHERE m.id = p_id AND m.is_enabled
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Keep known efforts only, lowest first
  SELECT coalesce(array_agg(o.effort ORDER BY o.pos), '{}')
    INTO new_efforts
    FROM unnest(effort_order) WITH ORDINALITY AS o(effort, pos)
   WHERE o.effort = ANY(p_efforts);

  IF is_default_model THEN
    SELECT coalesce(array_agg(o.effort ORDER BY o.pos), '{}')
      INTO new_free
      FROM unnest(new_efforts) WITH ORDINALITY AS o(effort, pos)
     WHERE o.effort = ANY(current_free);
    -- Free users always keep one effort: the lowest that still reasons
    IF cardinality(new_free) = 0 AND cardinality(new_efforts) > 0 THEN
      SELECT ARRAY[o.effort] INTO new_free
        FROM unnest(new_efforts) WITH ORDINALITY AS o(effort, pos)
       ORDER BY (o.effort = 'none'), o.pos
       LIMIT 1;
    END IF;
  END IF;

  new_default := CASE WHEN p_default = ANY(new_efforts) THEN p_default END;

  UPDATE public.models m
     SET reasoning_efforts = new_efforts,
         free_reasoning_efforts = new_free,
         default_reasoning_effort = new_default,
         reasoning_mandatory = p_mandatory
   WHERE m.id = p_id
     AND (m.reasoning_efforts, m.free_reasoning_efforts, m.default_reasoning_effort, m.reasoning_mandatory)
         IS DISTINCT FROM (new_efforts, new_free, new_default, p_mandatory);
  RETURN FOUND;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.heal_model_reasoning(text, text[], text, boolean) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.heal_model_reasoning(text, text[], text, boolean) TO studybot_app;
--> statement-breakpoint
-- 3. Plan checks. plan_tier is ordered free < lite < pro < ultra.
CREATE FUNCTION public.is_model_allowed_for_user(
  p_user_id uuid,
  p_model_id text,
  p_reasoning_effort text
) RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH tier AS (
    SELECT coalesce(
      (SELECT p.tier
         FROM public.subscriptions s
         JOIN public.plans p ON p.polar_product_id = s.polar_product_id
        WHERE s.user_id = p_user_id AND s.status IN ('active', 'trialing')),
      'free'::public.plan_tier
    ) AS value
  )
  SELECT coalesce((
    SELECT CASE
             WHEN tier.value = 'free' THEN
               m.is_default
               AND (p_reasoning_effort IS NULL OR p_reasoning_effort = ANY(m.free_reasoning_efforts))
             ELSE m.min_plan <= tier.value
           END
      FROM public.models m, tier
     WHERE m.id = p_model_id AND m.is_enabled
  ), false)
$$;
--> statement-breakpoint
CREATE FUNCTION public.guard_message_model() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.model_id IS NOT NULL AND NOT public.is_model_allowed_for_user(
    (SELECT c.user_id FROM public.chats c WHERE c.id = NEW.chat_id),
    NEW.model_id,
    NEW.reasoning_effort
  ) THEN
    RAISE EXCEPTION 'model % is not available on this plan', NEW.model_id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE FUNCTION public.guard_settings_default_model() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.default_model_id IS NOT NULL
     AND NOT public.is_model_allowed_for_user(NEW.user_id, NEW.default_model_id, NULL) THEN
    RAISE EXCEPTION 'model % is not available on this plan', NEW.default_model_id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE FUNCTION public.guard_favourite_model() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_model_allowed_for_user(NEW.user_id, NEW.model_id, NULL) THEN
    RAISE EXCEPTION 'model % is not available on this plan', NEW.model_id
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
-- Only these columns are guarded, so feedback on old messages still works after a downgrade
CREATE TRIGGER guard_message_model
  BEFORE INSERT OR UPDATE OF model_id, reasoning_effort ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_message_model();
--> statement-breakpoint
CREATE TRIGGER guard_settings_default_model
  BEFORE INSERT OR UPDATE OF default_model_id ON public.user_settings
  FOR EACH ROW EXECUTE FUNCTION public.guard_settings_default_model();
--> statement-breakpoint
CREATE TRIGGER guard_favourite_model
  BEFORE INSERT ON public.user_favourite_models
  FOR EACH ROW EXECUTE FUNCTION public.guard_favourite_model();
--> statement-breakpoint
-- 4. The runtime role can never make anyone an admin
CREATE FUNCTION public.guard_user_role() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_user = 'studybot_app' THEN
    NEW.role := CASE WHEN TG_OP = 'UPDATE' THEN OLD.role ELSE 'user' END;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER guard_user_role
  BEFORE INSERT OR UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.guard_user_role();
