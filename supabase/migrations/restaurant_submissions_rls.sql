-- Restaurant Submissions RLS Policies
-- Allows admins to manage submissions and owners to view their own

-- Enable RLS on the table (if not already enabled)
ALTER TABLE public.restaurant_submissions ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (for clean migration)
DROP POLICY IF EXISTS "Admins can view all submissions" ON public.restaurant_submissions;
DROP POLICY IF EXISTS "Admins can update submissions" ON public.restaurant_submissions;
DROP POLICY IF EXISTS "Admins can delete submissions" ON public.restaurant_submissions;
DROP POLICY IF EXISTS "Owners can view their own submissions" ON public.restaurant_submissions;
DROP POLICY IF EXISTS "Owners can insert submissions" ON public.restaurant_submissions;
DROP POLICY IF EXISTS "Owners can update their own pending submissions" ON public.restaurant_submissions;

-- ============================================================================
-- Admin Policies
-- ============================================================================

-- Admins can view ALL submissions (pending, approved, rejected)
CREATE POLICY "Admins can view all submissions"
ON public.restaurant_submissions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE admin_users.user_id = auth.uid()
  )
);

-- Admins can update submissions (approve/reject)
CREATE POLICY "Admins can update submissions"
ON public.restaurant_submissions
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE admin_users.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE admin_users.user_id = auth.uid()
  )
);

-- Admins can delete submissions
CREATE POLICY "Admins can delete submissions"
ON public.restaurant_submissions
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.admin_users 
    WHERE admin_users.user_id = auth.uid()
  )
);

-- ============================================================================
-- Restaurant Owner Policies
-- ============================================================================

-- Owners can view their own submissions
CREATE POLICY "Owners can view their own submissions"
ON public.restaurant_submissions
FOR SELECT
TO authenticated
USING (
  owner_id IN (
    SELECT id FROM public.restaurant_owners 
    WHERE user_id = auth.uid()
  )
);

-- Owners can insert new submissions (via their owner record)
CREATE POLICY "Owners can insert submissions"
ON public.restaurant_submissions
FOR INSERT
TO authenticated
WITH CHECK (
  owner_id IN (
    SELECT id FROM public.restaurant_owners 
    WHERE user_id = auth.uid()
  )
);

-- Owners can update their own PENDING submissions only
CREATE POLICY "Owners can update their own pending submissions"
ON public.restaurant_submissions
FOR UPDATE
TO authenticated
USING (
  owner_id IN (
    SELECT id FROM public.restaurant_owners 
    WHERE user_id = auth.uid()
  )
  AND submission_status = 'pending'
)
WITH CHECK (
  owner_id IN (
    SELECT id FROM public.restaurant_owners 
    WHERE user_id = auth.uid()
  )
  AND submission_status = 'pending'
);

-- ============================================================================
-- Grant permissions
-- ============================================================================
GRANT SELECT, INSERT, UPDATE, DELETE ON public.restaurant_submissions TO authenticated;

-- ============================================================================
-- Summary
-- ============================================================================
-- Run this in Supabase SQL Editor to enable:
-- 1. Admins can view/update/delete ALL submissions
-- 2. Owners can view their own submissions
-- 3. Owners can insert new submissions
-- 4. Owners can update their own pending submissions
-- ============================================================================
