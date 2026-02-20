-- Harden menu_item_variants integrity:
-- 1) Normalize/validate names at write-time
-- 2) Enforce unique variant name per menu item (case-insensitive, trimmed)
-- 3) Ensure only one default variant per menu item by auto-demoting others

CREATE OR REPLACE FUNCTION public.enforce_menu_item_variant_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_existing_id UUID;
BEGIN
  NEW.name := TRIM(COALESCE(NEW.name, ''));

  IF NEW.name = '' THEN
    RAISE EXCEPTION 'Variant name is required';
  END IF;

  IF char_length(NEW.name) > 50 THEN
    RAISE EXCEPTION 'Variant name must be 50 characters or less';
  END IF;

  SELECT mv.id
  INTO v_existing_id
  FROM public.menu_item_variants mv
  WHERE mv.menu_item_id = NEW.menu_item_id
    AND lower(trim(mv.name)) = lower(NEW.name)
    AND mv.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'Variant name already exists for this menu item';
  END IF;

  IF COALESCE(NEW.is_default, FALSE) = TRUE THEN
    UPDATE public.menu_item_variants
    SET is_default = FALSE
    WHERE menu_item_id = NEW.menu_item_id
      AND id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND is_default = TRUE;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_menu_item_variant_integrity ON public.menu_item_variants;

CREATE TRIGGER trg_enforce_menu_item_variant_integrity
BEFORE INSERT OR UPDATE ON public.menu_item_variants
FOR EACH ROW
EXECUTE FUNCTION public.enforce_menu_item_variant_integrity();

