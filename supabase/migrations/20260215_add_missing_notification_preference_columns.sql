-- ============================================================================
-- Ensure notification preference columns used by mobile settings exist
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name = 'user_notification_preferences'
  ) THEN
    ALTER TABLE public.user_notification_preferences
      ADD COLUMN IF NOT EXISTS new_menu_alerts BOOLEAN DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS new_restaurant_alerts BOOLEAN DEFAULT TRUE;
  END IF;
END $$;

                                  