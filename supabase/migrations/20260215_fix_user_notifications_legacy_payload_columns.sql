-- ============================================================================
-- Legacy payload compatibility for user_notifications
-- Some DB triggers/functions still write legacy fields (title/message/data).
-- This migration adds those columns safely and keeps payload fields in sync.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    ALTER TABLE public.user_notifications
      ADD COLUMN IF NOT EXISTS title TEXT,
      ADD COLUMN IF NOT EXISTS message TEXT,
      ADD COLUMN IF NOT EXISTS body TEXT,
      ADD COLUMN IF NOT EXISTS data JSONB,
      ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    -- Backfill payload columns both ways so old/new readers can coexist.
    UPDATE public.user_notifications
    SET metadata = COALESCE(metadata, data, '{}'::jsonb)
    WHERE metadata IS NULL;

    UPDATE public.user_notifications
    SET data = COALESCE(data, metadata, '{}'::jsonb)
    WHERE data IS NULL;

    -- Keep message/body aligned.
    UPDATE public.user_notifications
    SET body = message
    WHERE body IS NULL AND message IS NOT NULL;

    UPDATE public.user_notifications
    SET message = body
    WHERE message IS NULL AND body IS NOT NULL;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.sync_user_notifications_payload_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.metadata IS NULL AND NEW.data IS NOT NULL THEN
    NEW.metadata := NEW.data;
  ELSIF NEW.data IS NULL AND NEW.metadata IS NOT NULL THEN
    NEW.data := NEW.metadata;
  END IF;

  IF NEW.body IS NULL AND NEW.message IS NOT NULL THEN
    NEW.body := NEW.message;
  ELSIF NEW.message IS NULL AND NEW.body IS NOT NULL THEN
    NEW.message := NEW.body;
  END IF;

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    DROP TRIGGER IF EXISTS trg_sync_user_notifications_payload_columns
    ON public.user_notifications;

    CREATE TRIGGER trg_sync_user_notifications_payload_columns
    BEFORE INSERT OR UPDATE ON public.user_notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_user_notifications_payload_columns();
  END IF;
END $$;

