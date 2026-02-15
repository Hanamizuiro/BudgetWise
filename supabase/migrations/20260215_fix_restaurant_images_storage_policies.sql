  -- Ensure restaurant image uploads work from mobile clients.
  -- The app uploads to the `restaurant-images` bucket and needs authenticated
  -- INSERT/UPDATE/DELETE permissions on storage.objects for that bucket.

  insert into storage.buckets (id, name, public)
  values ('restaurant-images', 'restaurant-images', true)
  on conflict (id) do update
  set public = excluded.public;

  drop policy if exists "Public can view restaurant images" on storage.objects;
  create policy "Public can view restaurant images"
  on storage.objects
  for select
  to public
  using (bucket_id = 'restaurant-images');

  drop policy if exists "Authenticated can upload restaurant images" on storage.objects;
  create policy "Authenticated can upload restaurant images"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'restaurant-images');

  drop policy if exists "Authenticated can update own restaurant images" on storage.objects;
  create policy "Authenticated can update own restaurant images"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'restaurant-images' and owner = auth.uid())
  with check (bucket_id = 'restaurant-images' and owner = auth.uid());

  drop policy if exists "Authenticated can delete own restaurant images" on storage.objects;
  create policy "Authenticated can delete own restaurant images"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'restaurant-images' and owner = auth.uid());
