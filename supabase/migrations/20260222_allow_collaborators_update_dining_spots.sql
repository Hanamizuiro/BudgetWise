-- Allow accepted collaborators to update dining spot details.
-- Stall deletion remains controlled by existing owner/admin checks and policies.

DO $$
BEGIN
  IF to_regclass('public.dining_spots') IS NULL THEN
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS "Owners and collaborators can update dining spots" ON public.dining_spots';

  EXECUTE $policy$
    CREATE POLICY "Owners and collaborators can update dining spots"
      ON public.dining_spots
      FOR UPDATE
      USING (
        auth.uid() IS NOT NULL
        AND (
          owner_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.restaurant_collaborators rc
            WHERE rc.dining_spot_id = public.dining_spots.id
              AND rc.user_id = auth.uid()
              AND rc.status = 'accepted'
          )
          OR EXISTS (
            SELECT 1
            FROM public.admin_users au
            WHERE au.user_id = auth.uid()
          )
        )
      )
      WITH CHECK (
        auth.uid() IS NOT NULL
        AND (
          owner_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.restaurant_collaborators rc
            WHERE rc.dining_spot_id = public.dining_spots.id
              AND rc.user_id = auth.uid()
              AND rc.status = 'accepted'
          )
          OR EXISTS (
            SELECT 1
            FROM public.admin_users au
            WHERE au.user_id = auth.uid()
          )
        )
      )
  $policy$;
END
$$;
