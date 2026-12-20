-- Recipe photos.
-- 1. A library recipe can carry one photo with its credit and license (filled by later seed
--    migrations, only from sources whose license lets us show the photo with credit).
-- 2. Anyone in a household can add their own photo of any recipe they can see. It is stored in a
--    private bucket under the household's folder and only that household sees it. On the recipe
--    card the household's own photo wins over the library photo.

-- ---------------------------------------------------------------------
-- 1. Library photo, with credit
-- ---------------------------------------------------------------------
alter table public.recipes
  add column if not exists photo_url text,
  add column if not exists photo_credit text,        -- e.g. "Jane Doe"
  add column if not exists photo_license text,       -- e.g. "CC BY-SA 4.0", "Public domain"
  add column if not exists photo_source_url text;    -- page the photo and its license come from

alter table public.recipes drop constraint if exists recipes_photo_url_https;
alter table public.recipes add constraint recipes_photo_url_https
  check (photo_url is null or photo_url like 'https://%');
alter table public.recipes drop constraint if exists recipes_photo_needs_license;
alter table public.recipes add constraint recipes_photo_needs_license
  check (photo_url is null or (photo_license is not null and photo_source_url like 'https://%'));

-- ---------------------------------------------------------------------
-- 2. A household's own photo of a recipe
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-photos', 'recipe-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists "recipe photos read" on storage.objects;
drop policy if exists "recipe photos upload" on storage.objects;
drop policy if exists "recipe photos delete" on storage.objects;
create policy "recipe photos read" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-photos' and (select private.is_member_folder((storage.foldername(name))[1])));
create policy "recipe photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-photos' and (select private.is_permanent_user())
              and (select private.is_member_folder((storage.foldername(name))[1])));
create policy "recipe photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-photos' and (select private.is_member_folder((storage.foldername(name))[1])));

create table if not exists public.recipe_photos (
  household_id uuid not null references public.households(id) on delete cascade,
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  path text not null,                                   -- object in the recipe-photos bucket
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (household_id, recipe_id),
  -- the file must sit in this household's folder
  constraint recipe_photos_path_in_folder check (path like household_id::text || '/%' and path not like '%..%')
);
create index if not exists recipe_photos_recipe_idx on public.recipe_photos(recipe_id);
create index if not exists recipe_photos_added_by_idx on public.recipe_photos(added_by);
alter table public.recipe_photos enable row level security;

-- A household can photograph a library recipe or one of its own, not another household's.
create or replace function private.recipe_visible_to(p_recipe bigint, p_household uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.recipes r
                 where r.id = p_recipe and (r.household_id is null or r.household_id = p_household));
$$;
revoke execute on function private.recipe_visible_to(bigint, uuid) from public, anon;
grant execute on function private.recipe_visible_to(bigint, uuid) to authenticated;

drop policy if exists "members select" on public.recipe_photos;
drop policy if exists "members insert" on public.recipe_photos;
drop policy if exists "members update" on public.recipe_photos;
drop policy if exists "members delete" on public.recipe_photos;
drop policy if exists "no guest accounts" on public.recipe_photos;
create policy "members select" on public.recipe_photos for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members insert" on public.recipe_photos for insert to authenticated
  with check ((select private.is_member(household_id)) and private.recipe_visible_to(recipe_id, household_id));
create policy "members update" on public.recipe_photos for update to authenticated
  using ((select private.is_member(household_id)))
  with check ((select private.is_member(household_id)) and private.recipe_visible_to(recipe_id, household_id));
create policy "members delete" on public.recipe_photos for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.recipe_photos as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

grant select, insert, update, delete on public.recipe_photos to authenticated;

-- Others in the household see a new photo without reloading
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recipe_photos') then
    alter publication supabase_realtime add table public.recipe_photos;
  end if;
end $$;
