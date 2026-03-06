-- Extend reports to support owner/vendor pickup misconduct reporting context.

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS metadata JSONB;

ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_target_type_check;

ALTER TABLE public.reports
  ADD CONSTRAINT reports_target_type_check
  CHECK (target_type IN ('review', 'restaurant', 'user', 'menu_item'));

ALTER TABLE public.reports
  DROP CONSTRAINT IF EXISTS reports_category_check;

ALTER TABLE public.reports
  ADD CONSTRAINT reports_category_check
  CHECK (
    category IN (
      'spam',
      'inappropriate',
      'fake_review',
      'incorrect_info',
      'closed_permanently',
      'offensive_content',
      'harassment',
      'pickup_no_show',
      'pickup_abusive_behavior',
      'pickup_fraudulent_order',
      'pickup_other_misconduct',
      'other'
    )
  );

COMMENT ON COLUMN public.reports.metadata IS
'Optional structured context for moderation reports, such as pickup order ids, dining spot ids, and owner-submitted evidence.';

CREATE INDEX IF NOT EXISTS idx_reports_pickup_order_context
  ON public.reports ((metadata->>'pickupOrderId'))
  WHERE metadata ? 'pickupOrderId';
