-- Cron: nightly expiry sweep at 12:00 UTC (7am NYC)
create extension if not exists pg_cron;
select cron.schedule('pantry-expiry-sweep', '0 12 * * *', $$select private.generate_expiry_alerts()$$);

-- Storage: private bucket for receipt / fridge photos, one folder per household
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do nothing;

create or replace function private.is_member_folder(folder text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.household_members m
                 where m.household_id::text = folder and m.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_member_folder(text) from public, anon;
grant execute on function private.is_member_folder(text) to authenticated;

create policy "household photos read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (select private.is_member_folder((storage.foldername(name))[1])));
create policy "household photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (select private.is_member_folder((storage.foldername(name))[1])));
create policy "household photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (select private.is_member_folder((storage.foldername(name))[1])));
