-- ============================================================================
-- Enable Supabase Realtime for user_notifications table
--
-- Problem: The NotificationContext subscribes to user_notifications via
-- Supabase Realtime (postgres_changes) with a user_id filter, but the
-- table was never added to the supabase_realtime publication. This means
-- no INSERT/UPDATE/DELETE events are ever broadcast — the live toast
-- (with audio cue) never fires, and in-app notification counts don't
-- update in real-time.
--
-- Solution: Add user_notifications to the supabase_realtime publication
-- and set REPLICA IDENTITY FULL so UPDATE and DELETE payloads include
-- the full row (needed for the user_id filter to work correctly).
-- ============================================================================

-- 1) Set REPLICA IDENTITY FULL so Realtime can filter on user_id for
--    UPDATE and DELETE events (not just INSERT).
ALTER TABLE public.user_notifications REPLICA IDENTITY FULL;

-- 2) Add the table to the realtime publication.
--    Use a DO block so the migration is idempotent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'user_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_notifications;
    RAISE NOTICE '[realtime] user_notifications added to supabase_realtime publication';
  ELSE
    RAISE NOTICE '[realtime] user_notifications already in supabase_realtime publication';
  END IF;
END
$$;
