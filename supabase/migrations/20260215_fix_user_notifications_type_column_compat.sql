-- ============================================================================
-- Compatibility fix for user_notifications.type vs notification_type
-- Resolves errors from legacy triggers/functions inserting into `type`
-- while app code reads `notification_type`.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notifications'
  ) THEN
    -- Ensure both columns exist so either old/new writers can work.
    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'user_notifications'
        AND column_name = 'type'
    ) THEN
      ALTER TABLE public.user_notifications
      ADD COLUMN "type" TEXT;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'user_notifications'
        AND column_name = 'notification_type'
    ) THEN
      ALTER TABLE public.user_notifications
      ADD COLUMN notification_type TEXT;
    END IF;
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
    -- Backfill both directions for existing rows.
    UPDATE public.user_notifications
    SET notification_type = "type"
    WHERE notification_type IS NULL
      AND "type" IS NOT NULL;

    UPDATE public.user_notifications
    SET "type" = notification_type
    WHERE "type" IS NULL
      AND notification_type IS NOT NULL;

    -- Keep both columns in sync for future inserts/updates.
    CREATE OR REPLACE FUNCTION public.sync_user_notifications_type_columns()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    AS $fn$
    BEGIN
      IF NEW.notification_type IS NULL AND NEW."type" IS NOT NULL THEN
        NEW.notification_type := NEW."type";
      ELSIF NEW."type" IS NULL AND NEW.notification_type IS NOT NULL THEN
        NEW."type" := NEW.notification_type;
      END IF;

      RETURN NEW;
    END;
    $fn$;

    DROP TRIGGER IF EXISTS trg_sync_user_notifications_type_columns
    ON public.user_notifications;

    CREATE TRIGGER trg_sync_user_notifications_type_columns
    BEFORE INSERT OR UPDATE ON public.user_notifications
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_user_notifications_type_columns();
  END IF;
END $$;
