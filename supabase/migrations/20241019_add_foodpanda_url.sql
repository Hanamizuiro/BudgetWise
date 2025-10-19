-- Adds Foodpanda storefront support to dining spots
-- Run this against your Supabase/Postgres database

alter table public.dining_spots
    add column if not exists foodpanda_url text;

comment on column public.dining_spots.foodpanda_url is 'Optional Foodpanda storefront link for this dining spot.';
