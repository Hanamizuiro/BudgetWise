-- Migration: Add secure restaurant submission approval RPC
-- Description: Moves admin submission approval into a SECURITY DEFINER function
--              so admins can approve submissions without direct dining_spots INSERT policies.

DROP FUNCTION IF EXISTS public.approve_restaurant_submission(UUID, UUID);
DROP FUNCTION IF EXISTS public.approve_restaurant_submission(UUID);
DROP FUNCTION IF EXISTS public.approve_restaurant_submission(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.approve_restaurant_submission(TEXT);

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

  SELECT *
    INTO v_submission
  FROM restaurant_submissions
  WHERE id = submission_uuid;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Submission not found');
  END IF;

  IF v_submission.submission_status <> 'pending' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Only pending submissions can be approved'
    );
  END IF;

  SELECT user_id
    INTO v_owner_user_id
  FROM restaurant_owners
  WHERE id = v_submission.owner_id;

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
      true
    )
    RETURNING id INTO v_dining_spot_id;
  EXCEPTION WHEN unique_violation THEN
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

  UPDATE restaurant_submissions
  SET submission_status = 'approved',
      dining_spot_id = v_dining_spot_id,
      reviewed_at = NOW(),
      reviewed_by = admin_uuid,
      updated_at = NOW()
  WHERE id = submission_uuid;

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
