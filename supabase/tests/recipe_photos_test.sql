-- Checks for recipe photos (migration 20270107000001).
-- Run against a scratch database after all migrations; every check raises on failure.
-- a and b share a household; c is in another household.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x'), ('00000000-0000-0000-0000-00000000000b','b@x'),
  ('00000000-0000-0000-0000-00000000000c','c@x');

create or replace function pg_temp.as_user(u text, anon boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', anon)::text, true);
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok: % (%)', what, sqlerrm; return; end;
  raise exception 'FAILED: % (no error)', what;
end $$;
create or replace function pg_temp.hh(u text) returns uuid language sql as $$
  select household_id from public.household_members where user_id = ('00000000-0000-0000-0000-00000000000' || u)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;

delete from public.household_members where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.household_members(household_id, user_id) select pg_temp.hh('a'), '00000000-0000-0000-0000-00000000000b';
create temp table ids(k text primary key, v text);
grant all on ids to authenticated;
insert into ids values ('a', pg_temp.hh('a')), ('c', pg_temp.hh('c')),
  ('lib', (select min(id) from public.recipes where household_id is null));
-- a recipe of c's own household
insert into public.recipes(title, meal_type, household_id, source) values ('C family stew', 'dinner', pg_temp.hh('c'), 'user');
insert into ids values ('cown', (select id from public.recipes where title = 'C family stew'));
create or replace function pg_temp.v(k text) returns text language sql as $$ select v from ids where ids.k = $1 $$;
grant execute on function pg_temp.v(text) to authenticated;

-- Library photo needs https, a license and a source page
select pg_temp.fails($q$update public.recipes set photo_url = 'http://x.org/a.jpg', photo_license = 'CC0', photo_source_url = 'https://x.org' where id = pg_temp.v('lib')::bigint$q$, 'library photo must be https');
select pg_temp.fails($q$update public.recipes set photo_url = 'https://x.org/a.jpg' where id = pg_temp.v('lib')::bigint$q$, 'library photo needs a license');
update public.recipes set photo_url = 'https://upload.wikimedia.org/a.jpg', photo_credit = 'Someone', photo_license = 'CC BY-SA 4.0',
  photo_source_url = 'https://commons.wikimedia.org/wiki/File:A.jpg' where id = pg_temp.v('lib')::bigint;

set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check((select photo_credit from public.recipes where id = pg_temp.v('lib')::bigint) = 'Someone', 'members read the library photo credit');

-- Storage: a can upload into their household folder, not into c's
insert into storage.objects(bucket_id, name) values ('recipe-photos', pg_temp.v('a') || '/1-1.jpg');
select pg_temp.fails(format($q$insert into storage.objects(bucket_id, name) values ('recipe-photos', %L)$q$, pg_temp.v('c') || '/1-1.jpg'), 'no upload into another household folder');

insert into public.recipe_photos(household_id, recipe_id, path) values (pg_temp.v('a')::uuid, pg_temp.v('lib')::bigint, pg_temp.v('a') || '/1-1.jpg');
select pg_temp.check((select added_by from public.recipe_photos where recipe_id = pg_temp.v('lib')::bigint) = '00000000-0000-0000-0000-00000000000a', 'photo records who added it');
select pg_temp.fails(format($q$insert into public.recipe_photos(household_id, recipe_id, path) values (%L, %s, %L)$q$, pg_temp.v('c'), pg_temp.v('lib'), pg_temp.v('c') || '/x.jpg'), 'no photo row for another household');
select pg_temp.fails(format($q$insert into public.recipe_photos(household_id, recipe_id, path) values (%L, %s, %L)$q$, pg_temp.v('a'), pg_temp.v('cown'), pg_temp.v('a') || '/x.jpg'), 'no photo of another household''s own recipe');
select pg_temp.fails(format($q$update public.recipe_photos set path = %L where household_id = %L$q$, pg_temp.v('c') || '/x.jpg', pg_temp.v('a')), 'photo path must be in the household folder');
select pg_temp.fails(format($q$update public.recipe_photos set path = %L where household_id = %L$q$, pg_temp.v('a') || '/../x.jpg', pg_temp.v('a')), 'no .. in photo path');

-- b shares the household and sees it; c does not
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.recipe_photos) = 1, 'household member sees the photo');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'recipe-photos') = 1, 'household member can read the file');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipe_photos) = 0, 'other households do not see the photo');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'recipe-photos') = 0, 'other households cannot read the file');
delete from public.recipe_photos;  -- silently matches nothing for c
-- c can photograph their own recipe
insert into storage.objects(bucket_id, name) values ('recipe-photos', pg_temp.v('c') || '/2-1.jpg');
insert into public.recipe_photos(household_id, recipe_id, path) values (pg_temp.v('c')::uuid, pg_temp.v('cown')::bigint, pg_temp.v('c') || '/2-1.jpg');

-- Guest (anonymous) sessions can't add photos
select pg_temp.as_user('a', true);
select pg_temp.fails(format($q$insert into storage.objects(bucket_id, name) values ('recipe-photos', %L)$q$, pg_temp.v('a') || '/g.jpg'), 'guests cannot upload');

select pg_temp.as_user('b');
delete from public.recipe_photos where household_id = pg_temp.v('a')::uuid;
select pg_temp.check((select count(*) from public.recipe_photos) = 0, 'household member can remove the photo');
reset role;
select pg_temp.check((select count(*) from public.recipe_photos) = 1, 'c''s photo untouched');
rollback;
