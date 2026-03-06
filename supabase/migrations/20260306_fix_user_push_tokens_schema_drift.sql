-- Repair schema drift for push token registration.
-- Some deployed environments are missing device_id and the unique constraint
-- expected by public.upsert_push_token(...) and client-side conflict handling.

ALTER TABLE public.user_push_tokens
  ADD COLUMN IF NOT EXISTS device_id TEXT;

ALTER TABLE public.user_push_tokens
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.user_push_tokens
SET updated_at = COALESCE(updated_at, NOW())
WHERE updated_at IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'user_push_tokens_user_id_push_token_key'
      AND conrelid = 'public.user_push_tokens'::regclass
  ) THEN
    ALTER TABLE public.user_push_tokens
      ADD CONSTRAINT user_push_tokens_user_id_push_token_key
      UNIQUE (user_id, push_token);
  END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_push_tokens_user
  ON public.user_push_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_push_tokens_active
  ON public.user_push_tokens(user_id, is_active);
