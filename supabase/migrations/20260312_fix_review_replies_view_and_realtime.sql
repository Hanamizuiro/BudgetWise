BEGIN;

ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS reply_text TEXT,
  ADD COLUMN IF NOT EXISTS reply_author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reply_author_role TEXT,
  ADD COLUMN IF NOT EXISTS reply_created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reply_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.reviews
  DROP CONSTRAINT IF EXISTS reviews_reply_author_role_check;

ALTER TABLE public.reviews
  ADD CONSTRAINT reviews_reply_author_role_check
    CHECK (
      reply_author_role IS NULL
      OR reply_author_role IN ('owner', 'admin', 'collaborator')
    );

CREATE INDEX IF NOT EXISTS idx_reviews_reply_author_id
  ON public.reviews(reply_author_id)
  WHERE reply_author_id IS NOT NULL;

DROP VIEW IF EXISTS public.reviews_with_profiles;

CREATE VIEW public.reviews_with_profiles AS
SELECT
  r.*, 
  p.full_name AS user_name,
  p.avatar_url AS user_avatar,
  p.avatar_url AS user_avatar_url,
  rp.full_name AS reply_author_name,
  rp.avatar_url AS reply_author_avatar
FROM public.reviews r
LEFT JOIN public.users_profiles p ON r.user_id = p.id
LEFT JOIN public.users_profiles rp ON r.reply_author_id = rp.id;

DROP POLICY IF EXISTS "Admins can update any review" ON public.reviews;

CREATE POLICY "Admins can update any review" ON public.reviews
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid())
)
WITH CHECK (
  EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid())
);

ALTER TABLE public.reviews REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'reviews'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reviews;
  END IF;
END
$$;

COMMIT;
