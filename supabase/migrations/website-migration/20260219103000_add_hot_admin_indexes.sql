-- Additional hot-path indexes for admin and notification views.

do $$
begin
  if to_regclass('public.reviews') is not null then
    create index if not exists idx_reviews_created_at_desc
      on public.reviews (created_at desc);
  end if;

  if to_regclass('public.reports') is not null then
    create index if not exists idx_reports_status_created_at_desc
      on public.reports (status, created_at desc);
  end if;

  if to_regclass('public.notifications') is not null then
    create index if not exists idx_notifications_user_read_created_at_desc
      on public.notifications (user_id, is_read, created_at desc);
  end if;

  if to_regclass('public.user_notifications') is not null then
    create index if not exists idx_user_notifications_user_read_created_at_desc
      on public.user_notifications (user_id, is_read, created_at desc);
  end if;
end
$$;
