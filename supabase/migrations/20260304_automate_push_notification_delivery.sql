-- ============================================================================
-- Automate push notification delivery
--
-- Problem: The edge function `send-push-notifications` only runs when a cron
-- job or webhook triggers it. If that cron is missing or delayed, notifications
-- pile up with push_sent = FALSE and users never receive push alerts.
--
-- Solution:
--   1) pg_cron: Schedule the edge function to run every 2 minutes as a
--      reliable fallback.
--   2) pg_net: Fire an HTTP request to the edge function immediately when
--      a new notification row is inserted, for near-instant delivery.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) pg_cron schedule (every 2 minutes)
--    Supabase projects have pg_cron enabled by default.
--    The job invokes the edge function via pg_net HTTP POST.
-- ---------------------------------------------------------------------------

DO $$
DECLARE
  v_supabase_url TEXT;
  v_service_role_key TEXT;
BEGIN
  -- Attempt to read project URL and service role key from vault or env.
  -- These are available via supabase_functions.get_secret on Supabase-hosted
  -- projects. If not available, skip cron setup silently.
  BEGIN
    SELECT decrypted_secret INTO v_supabase_url
    FROM vault.decrypted_secrets
    WHERE name = 'project_url'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_supabase_url := NULL;
  END;

  -- Try to get the service role key
  BEGIN
    SELECT decrypted_secret INTO v_service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'service_role_key'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_service_role_key := NULL;
  END;

  -- Only create the cron job if we have the required secrets
  IF v_supabase_url IS NOT NULL AND v_service_role_key IS NOT NULL THEN
    -- Remove any existing cron job for this function
    PERFORM cron.unschedule('send-push-notifications')
    WHERE EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'send-push-notifications'
    );

    -- Schedule the edge function to run every 2 minutes
    PERFORM cron.schedule(
      'send-push-notifications',
      '*/2 * * * *',
      format(
        $cron$
        SELECT net.http_post(
          url := %L || '/functions/v1/send-push-notifications',
          headers := jsonb_build_object(
            'Authorization', 'Bearer ' || %L,
            'Content-Type', 'application/json'
          ),
          body := '{}'::jsonb
        );
        $cron$,
        v_supabase_url,
        v_service_role_key
      )
    );

    RAISE NOTICE '[push-automation] pg_cron job scheduled: send-push-notifications every 2 minutes';
  ELSE
    RAISE NOTICE '[push-automation] Skipping pg_cron setup: project_url or service_role_key not found in vault';
  END IF;
EXCEPTION WHEN OTHERS THEN
  -- pg_cron or vault may not be available; skip silently
  RAISE NOTICE '[push-automation] pg_cron setup skipped: %', SQLERRM;
END
$$;

-- ---------------------------------------------------------------------------
-- 2) pg_net trigger: fire edge function within seconds of INSERT
--    This provides near-instant push delivery without waiting for the cron.
-- ---------------------------------------------------------------------------

-- Helper function: invoke the edge function via pg_net
-- Debounced by checking if there are already queued notifications waiting.
-- This prevents flooding the edge function with one request per INSERT.
CREATE OR REPLACE FUNCTION public.trigger_push_notification_dispatch()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_supabase_url TEXT;
  v_service_role_key TEXT;
  v_pending_count INTEGER;
BEGIN
  -- Only fire for notifications that need push delivery
  IF COALESCE(NEW.push_sent, FALSE) = TRUE THEN
    RETURN NEW;
  END IF;

  -- Debounce: if there are already multiple unsent notifications, the cron
  -- or a previous trigger invocation will handle them in batch.
  SELECT COUNT(*) INTO v_pending_count
  FROM public.user_notifications
  WHERE COALESCE(push_sent, FALSE) = FALSE
    AND COALESCE(delivery_state, 'queued') = 'queued'
    AND id <> NEW.id
    AND created_at >= NOW() - INTERVAL '30 seconds';

  IF v_pending_count > 5 THEN
    -- Too many pending — let the cron or a previous trigger handle batching
    RETURN NEW;
  END IF;

  -- Get secrets for the HTTP call
  BEGIN
    SELECT decrypted_secret INTO v_supabase_url
    FROM vault.decrypted_secrets
    WHERE name = 'project_url'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW; -- Can't call edge function without URL
  END;

  BEGIN
    SELECT decrypted_secret INTO v_service_role_key
    FROM vault.decrypted_secrets
    WHERE name = 'service_role_key'
    LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    RETURN NEW; -- Can't call edge function without key
  END;

  IF v_supabase_url IS NULL OR v_service_role_key IS NULL THEN
    RETURN NEW;
  END IF;

  -- Fire-and-forget HTTP POST via pg_net (non-blocking)
  BEGIN
    PERFORM net.http_post(
      url := v_supabase_url || '/functions/v1/send-push-notifications',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || v_service_role_key,
        'Content-Type', 'application/json'
      ),
      body := '{}'::jsonb
    );
  EXCEPTION WHEN OTHERS THEN
    -- pg_net not available or HTTP call failed; cron will pick it up
    RAISE WARNING '[push-dispatch] pg_net call failed: %', SQLERRM;
  END;

  RETURN NEW;
END;
$$;

-- Create the trigger on user_notifications INSERT
DROP TRIGGER IF EXISTS trigger_push_notification_dispatch ON public.user_notifications;
CREATE TRIGGER trigger_push_notification_dispatch
  AFTER INSERT ON public.user_notifications
  FOR EACH ROW
  WHEN (COALESCE(NEW.push_sent, FALSE) = FALSE)
  EXECUTE FUNCTION public.trigger_push_notification_dispatch();

-- ---------------------------------------------------------------------------
-- 3) Clean up stale push tokens that haven't been used in 90 days.
--    This prevents wasting Expo push API calls on dead tokens.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cleanup_stale_push_tokens()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete tokens not used in 90 days (device likely changed)
  DELETE FROM public.user_push_tokens
  WHERE is_active = FALSE
    AND updated_at < NOW() - INTERVAL '90 days';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  -- Also deactivate tokens not refreshed in 30 days
  UPDATE public.user_push_tokens
  SET is_active = FALSE, updated_at = NOW()
  WHERE is_active = TRUE
    AND last_used_at < NOW() - INTERVAL '30 days';

  RETURN deleted_count;
END;
$$;

-- Schedule token cleanup weekly (Sundays at 3am)
DO $$
BEGIN
  PERFORM cron.unschedule('cleanup-stale-push-tokens')
  WHERE EXISTS (
    SELECT 1 FROM cron.job WHERE jobname = 'cleanup-stale-push-tokens'
  );

  PERFORM cron.schedule(
    'cleanup-stale-push-tokens',
    '0 3 * * 0',
    $cron$SELECT public.cleanup_stale_push_tokens();$cron$
  );

  RAISE NOTICE '[push-automation] Token cleanup cron scheduled: weekly at 3am Sunday';
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '[push-automation] Token cleanup cron setup skipped: %', SQLERRM;
END
$$;
