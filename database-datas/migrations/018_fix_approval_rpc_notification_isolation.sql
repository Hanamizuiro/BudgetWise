-- Migration: Isolate notification trigger from approval RPC
-- Description: Rewrites the approval RPC so that the notify_new_restaurant
--              trigger can never roll back the core approval transaction.
--              The dining spot is first created with is_visible = false,
--              then the submission is marked approved, and finally the spot
--              is made visible inside a nested exception-safe block.

DROP FUNCTION IF EXISTS public.approve_restaurant_submission(UUID, UUID);

CREATE OR REPLACE FUNCTION approve_restaurant_submission(
  submission_uuid UUID,
  admin_uuid UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_submission restaurant_submissions%ROWTYPE;
  v_owner_user_id UUID;
  v_dining_spot_id UUID;
BEGIN
  -- ── Input validation ──────────────────────────────────────────────────
  IF submission_uuid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission ID is required');
  END IF;

  IF admin_uuid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin user ID is required');
  END IF;

  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  IF auth.uid() <> admin_uuid THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin user mismatch');
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM admin_users
    WHERE user_id = admin_uuid
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin privileges required');
  END IF;

  -- ── Load submission ───────────────────────────────────────────────────
  SELECT *
    INTO v_submission
  FROM restaurant_submissions
  WHERE id = submission_uuid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;

  IF v_submission.submission_status <> 'pending' THEN
    -- If it's already approved and has a dining_spot_id, return success
    IF v_submission.submission_status = 'approved' AND v_submission.dining_spot_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'success', true,
        'dining_spot_id', v_submission.dining_spot_id
      );
    END IF;
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Only pending submissions can be approved'
    );
  END IF;

  -- ── Resolve owner ─────────────────────────────────────────────────────
  SELECT user_id
    INTO v_owner_user_id
  FROM restaurant_owners
  WHERE id = v_submission.owner_id;

  -- ── Create dining spot with is_visible = FALSE ────────────────────────
  -- This avoids firing the notify_new_restaurant trigger during insert.
  BEGIN
    INSERT INTO dining_spots (
      name,
      description,
      address,
      latitude,
      longitude,
      food_category,
      image_url,
      logo_image,
      phone,
      website,
      foodpanda_url,
      hours,
      owner_id,
      is_visible
    )
    VALUES (
      v_submission.name,
      v_submission.description,
      v_submission.address,
      v_submission.latitude,
      v_submission.longitude,
      v_submission.food_category,
      v_submission.image_url,
      v_submission.logo_image,
      v_submission.phone,
      v_submission.website,
      v_submission.foodpanda_url,
      v_submission.hours,
      v_owner_user_id,
      false  -- NOT visible yet — avoids trigger
    )
    RETURNING id INTO v_dining_spot_id;
  EXCEPTION WHEN unique_violation THEN
    -- Spot already exists (e.g. from a previous partial approval).  Find it.
    SELECT id
      INTO v_dining_spot_id
    FROM dining_spots
    WHERE lower(name) = lower(v_submission.name)
      AND (
        lower(coalesce(address, '')) = lower(coalesce(v_submission.address, ''))
        OR (
          abs(latitude - v_submission.latitude) < 0.0001
          AND abs(longitude - v_submission.longitude) < 0.0001
        )
      )
    ORDER BY created_at DESC
    LIMIT 1;

    IF v_dining_spot_id IS NULL THEN
      RAISE;
    END IF;
  END;

  -- ── Mark submission as approved ───────────────────────────────────────
  UPDATE restaurant_submissions
  SET submission_status = 'approved',
      dining_spot_id = v_dining_spot_id,
      reviewed_at = NOW(),
      reviewed_by = admin_uuid,
      updated_at = NOW()
  WHERE id = submission_uuid;

  -- ── Audit log (best-effort) ───────────────────────────────────────────
  BEGIN
    INSERT INTO admin_audit_logs (
      admin_user_id,
      action_type,
      target_type,
      target_id,
      new_values,
      notes
    )
    VALUES (
      admin_uuid,
      'approve_submission',
      'restaurant_submission',
      submission_uuid,
      jsonb_build_object('dining_spot_id', v_dining_spot_id),
      'Approved submission and created dining spot: ' || v_submission.name
    );
  EXCEPTION WHEN undefined_table OR undefined_column THEN
    NULL;
  END;

  -- ── Make dining spot visible (triggers notifications) ─────────────────
  -- This is wrapped in its own exception block so that a trigger failure
  -- (e.g. user_notifications constraint violation) does NOT roll back the
  -- core approval above.
  BEGIN
    UPDATE dining_spots
    SET is_visible = true,
        updated_at = NOW()
    WHERE id = v_dining_spot_id;
  EXCEPTION WHEN OTHERS THEN
    -- Log the error but do NOT fail the approval.
    -- The spot was created and the submission was approved — an admin can
    -- manually make the spot visible later if needed.
    RAISE WARNING 'notify_new_restaurant trigger failed for dining_spot %: %',
      v_dining_spot_id, SQLERRM;
  END;

  RETURN jsonb_build_object(
    'success', true,
    'dining_spot_id', v_dining_spot_id
  );
EXCEPTION WHEN OTHERS THEN
  RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

REVOKE ALL ON FUNCTION approve_restaurant_submission(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION approve_restaurant_submission(UUID, UUID) TO authenticated;
