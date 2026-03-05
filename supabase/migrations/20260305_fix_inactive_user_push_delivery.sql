-- ============================================================================
-- Fix push notification delivery for inactive users
--
-- Problem: Users who don't open the app for a while have their push tokens
-- deactivated (is_active = FALSE after 30 days). The get_pending_push_notifications
-- RPC only JOINs on is_active = TRUE, so notifications created while the token
-- is inactive are stuck in queued state forever — even after the user reopens
-- the app and re-registers their token.
--
-- Fixes:
--   1) Extend token deactivation window from 30 days to 90 days.
--   2) Add trigger_unsent_push_for_user() RPC: when a user's token is
--      re-activated (app reopened), re-queue their stuck notifications
--      and fire the edge function so they arrive immediately.
--   3) Update cleanup_stale_push_tokens() to use 90-day window.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1) Update token cleanup to use 90-day deactivation window instead of 30.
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
  -- Delete tokens that have been inactive for 180 days (device likely gone)
  DELETE FROM public.user_push_tokens
  WHERE is_active = FALSE
    AND updated_at < NOW() - INTERVAL '180 days';

  GET DIAGNOSTICS deleted_count = ROW_COUNT;

  -- Deactivate tokens not refreshed in 90 days (was 30 — too aggressive)
  UPDATE public.user_push_tokens
  SET is_active = FALSE, updated_at = NOW()
  WHERE is_active = TRUE
    AND last_used_at < NOW() - INTERVAL '90 days';

  RETURN deleted_count;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2) RPC to re-queue unsent notifications and trigger push delivery.
--    Called by the client after a push token is re-registered on app resume.
--    This catches notifications that were created while the user's token was
--    inactive and therefore never picked up by get_pending_push_notifications.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.trigger_unsent_push_for_user(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  requeued_count INTEGER;
  v_supabase_url TEXT;
  v_service_role_key TEXT;
BEGIN
  -- Only allow authenticated users to trigger for their own notifications
  IF auth.uid() IS NULL OR auth.uid() <> p_user_id THEN
    RAISE EXCEPTION 'Unauthorized: can only trigger for your own notifications';
  END IF;

  -- Re-queue notifications that are stuck:
  --   push_sent = FALSE (never sent)
  --   delivery_state = 'queued' or 'failed' with retries left
  --   Created within the last 7 days (don't resurrect ancient notifications)
  UPDATE public.user_notifications
  SET delivery_state = 'queued',
      next_retry_at = NOW(),
      last_error = NULL
  WHERE user_id = p_user_id
    AND COALESCE(push_sent, FALSE) = FALSE
    AND COALESCE(delivery_state, 'queued') IN ('queued', 'failed')
    AND created_at >= NOW() - INTERVAL '7 days'
    AND COALESCE(retry_count, 0) < COALESCE(max_retry, 6);

  GET DIAGNOSTICS requeued_count = ROW_COUNT;

  -- If we re-queued any, fire the edge function to deliver them now
  IF requeued_count > 0 THEN
    BEGIN
      SELECT decrypted_secret INTO v_supabase_url
      FROM vault.decrypted_secrets
      WHERE name = 'project_url'
      LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
      v_supabase_url := NULL;
    END;

    BEGIN
      SELECT decrypted_secret INTO v_service_role_key
      FROM vault.decrypted_secrets
      WHERE name = 'service_role_key'
      LIMIT 1;
    EXCEPTION WHEN OTHERS THEN
      v_service_role_key := NULL;
    END;

    IF v_supabase_url IS NOT NULL AND v_service_role_key IS NOT NULL THEN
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
        -- pg_net not available; the cron job will pick them up
        NULL;
      END;
    END IF;
  END IF;

  RETURN requeued_count;
END;
$$;

-- Grant execute to authenticated users (they can only trigger for themselves)
GRANT EXECUTE ON FUNCTION public.trigger_unsent_push_for_user(UUID) TO authenticated;
