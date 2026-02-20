-- ============================================================================
-- Owner/collaborator pickup queue access + owner note/status support
-- ============================================================================

ALTER TABLE public.pickup_orders
  ADD COLUMN IF NOT EXISTS owner_notes TEXT;

DROP POLICY IF EXISTS "Owners and collaborators can view pickup orders" ON public.pickup_orders;
CREATE POLICY "Owners and collaborators can view pickup orders"
  ON public.pickup_orders
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.dining_spots ds
      WHERE ds.id = pickup_orders.dining_spot_id
        AND ds.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_collaborators rc
      WHERE rc.dining_spot_id = pickup_orders.dining_spot_id
        AND rc.user_id = (SELECT auth.uid())
        AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owners and collaborators can update pickup orders" ON public.pickup_orders;
CREATE POLICY "Owners and collaborators can update pickup orders"
  ON public.pickup_orders
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.dining_spots ds
      WHERE ds.id = pickup_orders.dining_spot_id
        AND ds.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_collaborators rc
      WHERE rc.dining_spot_id = pickup_orders.dining_spot_id
        AND rc.user_id = (SELECT auth.uid())
        AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.dining_spots ds
      WHERE ds.id = pickup_orders.dining_spot_id
        AND ds.owner_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1
      FROM public.restaurant_collaborators rc
      WHERE rc.dining_spot_id = pickup_orders.dining_spot_id
        AND rc.user_id = (SELECT auth.uid())
        AND rc.status = 'accepted'
    )
    OR EXISTS (
      SELECT 1
      FROM public.admin_users au
      WHERE au.user_id = (SELECT auth.uid())
    )
  );

DROP POLICY IF EXISTS "Owners and collaborators can view pickup order items" ON public.pickup_order_items;
CREATE POLICY "Owners and collaborators can view pickup order items"
  ON public.pickup_order_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.pickup_orders po
      JOIN public.dining_spots ds ON ds.id = po.dining_spot_id
      WHERE po.id = pickup_order_items.pickup_order_id
        AND (
          ds.owner_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1
            FROM public.restaurant_collaborators rc
            WHERE rc.dining_spot_id = ds.id
              AND rc.user_id = (SELECT auth.uid())
              AND rc.status = 'accepted'
          )
          OR EXISTS (
            SELECT 1
            FROM public.admin_users au
            WHERE au.user_id = (SELECT auth.uid())
          )
        )
    )
  );
