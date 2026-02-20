-- Improve admin submissions query performance:
-- - ORDER BY created_at DESC with pagination
-- - FILTER submission_status
-- - ILIKE search on name/address

create extension if not exists pg_trgm;

do $$
begin
  if to_regclass('public.spot_submissions') is not null then
    create index if not exists idx_spot_submissions_created_at_desc
      on public.spot_submissions (created_at desc);

    create index if not exists idx_spot_submissions_status_created_at_desc
      on public.spot_submissions (submission_status, created_at desc);

    create index if not exists idx_spot_submissions_name_trgm
      on public.spot_submissions using gin (name gin_trgm_ops);

    create index if not exists idx_spot_submissions_address_trgm
      on public.spot_submissions using gin (address gin_trgm_ops);
  end if;

  if to_regclass('public.restaurant_submissions') is not null then
    create index if not exists idx_restaurant_submissions_created_at_desc
      on public.restaurant_submissions (created_at desc);

    create index if not exists idx_restaurant_submissions_status_created_at_desc
      on public.restaurant_submissions (submission_status, created_at desc);

    create index if not exists idx_restaurant_submissions_name_trgm
      on public.restaurant_submissions using gin (name gin_trgm_ops);

    create index if not exists idx_restaurant_submissions_address_trgm
      on public.restaurant_submissions using gin (address gin_trgm_ops);
  end if;
end
$$;
