-- Visit feedback parity with mobile app.

create table if not exists public.visit_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dining_spot_id uuid not null references public.dining_spots(id) on delete cascade,
  spot_type text not null check (spot_type in ('dining', 'campus_service')),
  enjoyed boolean not null,
  visit_date date not null,
  overall_rating integer not null check (overall_rating between 1 and 5),
  value_rating integer not null check (value_rating between 1 and 5),
  service_rating integer not null check (service_rating between 1 and 5),
  would_recommend boolean not null,
  best_part text,
  comment text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint visit_feedback_unique_user_spot_date unique (user_id, dining_spot_id, visit_date)
);

create index if not exists idx_visit_feedback_spot_created
  on public.visit_feedback (dining_spot_id, created_at desc);

create index if not exists idx_visit_feedback_user_created
  on public.visit_feedback (user_id, created_at desc);

alter table public.visit_feedback enable row level security;

drop policy if exists "Users can insert own visit feedback" on public.visit_feedback;
create policy "Users can insert own visit feedback"
on public.visit_feedback
for insert
with check (auth.uid() = user_id);

drop policy if exists "Users can update own visit feedback" on public.visit_feedback;
create policy "Users can update own visit feedback"
on public.visit_feedback
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "Users can view own visit feedback" on public.visit_feedback;
create policy "Users can view own visit feedback"
on public.visit_feedback
for select
using (auth.uid() = user_id);

drop policy if exists "Owners and collaborators can view spot visit feedback" on public.visit_feedback;
create policy "Owners and collaborators can view spot visit feedback"
on public.visit_feedback
for select
using (
  exists (
    select 1
    from public.dining_spots ds
    where ds.id = visit_feedback.dining_spot_id
      and ds.owner_id = auth.uid()
  )
  or exists (
    select 1
    from public.restaurant_collaborators rc
    where rc.dining_spot_id = visit_feedback.dining_spot_id
      and rc.user_id = auth.uid()
      and rc.status in ('accepted', 'active')
  )
  or exists (
    select 1
    from public.admin_users au
    where au.user_id = auth.uid()
  )
);

do $$
begin
  if to_regprocedure('public.update_updated_at_column()') is not null then
    drop trigger if exists update_visit_feedback_updated_at on public.visit_feedback;
    create trigger update_visit_feedback_updated_at
      before update on public.visit_feedback
      for each row
      execute function public.update_updated_at_column();
  end if;
end
$$;
