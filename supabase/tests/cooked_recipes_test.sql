-- Checks for cooking and hiding recipes (migration 20261221000001).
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
  ('tortilla', (select id from public.recipes where household_id is null and title = 'Spanish Potato Tortilla')),
  ('bread', (select id from public.recipes where household_id is null and title = 'Overnight No-Knead Bread'));
create or replace function pg_temp.v(k text) returns text language sql as $$ select v from ids where ids.k = $1 $$;
grant execute on function pg_temp.v(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('a');

insert into ids select 'eggs', public.add_to_pantry(pg_temp.v('a')::uuid, 'eggs', '2 dozen');
insert into ids select 'potatoes', public.add_to_pantry(pg_temp.v('a')::uuid, 'potatoes', '1 lb');
insert into ids select 'onion', public.add_to_pantry(pg_temp.v('a')::uuid, 'onion', '3');
select pg_temp.check((select ready_now from public.recipe_matches(pg_temp.v('a')::uuid) where id = pg_temp.v('tortilla')::bigint), 'tortilla is ready to cook');

-- cooking with amounts left: eggs and onion kept, potatoes used up
select pg_temp.check(public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, jsonb_build_array(
  jsonb_build_object('id', pg_temp.v('eggs'), 'left', '18'),
  jsonb_build_object('id', pg_temp.v('onion'), 'left', '2'),
  jsonb_build_object('id', pg_temp.v('potatoes')))) = 1, 'one item used up');
select pg_temp.check((select quantity from public.pantry_items where id = pg_temp.v('eggs')::uuid) = '18', 'eggs left are saved');
select pg_temp.check(not exists (select 1 from public.pantry_items where id = pg_temp.v('potatoes')::uuid), 'potatoes are gone');
select pg_temp.check((select cooked_at is not null and hidden_until > now() + interval '6 days' from public.recipe_hides
  where recipe_id = pg_temp.v('tortilla')::bigint), 'tortilla is hidden for a week');

-- a staples-only recipe is recorded too, so it leaves the list
select pg_temp.check(public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('bread')::bigint, '[]'::jsonb) = 0, 'bread uses no pantry items');
select pg_temp.check(exists (select 1 from public.recipe_hides where recipe_id = pg_temp.v('bread')::bigint), 'bread is recorded as cooked');

-- the old two-argument call still works and uses up the recipe's non-staples
insert into ids select 'potatoes2', public.add_to_pantry(pg_temp.v('a')::uuid, 'potatoes', '2 lb');
select pg_temp.check(public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint) = 3, 'two-argument call uses up 3 items');

-- hide for good survives cooking
update public.recipe_hides set hidden_until = null where recipe_id = pg_temp.v('bread')::bigint;
select public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('bread')::bigint, '[]'::jsonb);
select pg_temp.check((select hidden_until is null from public.recipe_hides where recipe_id = pg_temp.v('bread')::bigint), 'hide for good is kept');

-- b in the same household sees the hides; c doesn't
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.recipe_hides) = 2, 'b sees the household hides');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipe_hides) = 0, 'c sees none');
select pg_temp.fails($q$select public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('bread')::bigint, '[]'::jsonb)$q$, 'c cannot cook in a''s household');
insert into ids select 'c_eggs', public.add_to_pantry(pg_temp.v('c')::uuid, 'eggs', '6');
select pg_temp.as_user('a');
select pg_temp.fails($q$select public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, jsonb_build_array(jsonb_build_object('id', pg_temp.v('c_eggs'))))$q$, 'a cannot use c''s pantry items');
select pg_temp.fails($q$insert into public.recipe_hides(household_id, recipe_id) values (pg_temp.v('c')::uuid, pg_temp.v('bread')::bigint)$q$, 'a cannot hide recipes for c');

-- guests can't cook
select pg_temp.as_user('a', true);
select pg_temp.fails($q$select public.cook_recipe(pg_temp.v('a')::uuid, pg_temp.v('bread')::bigint, '[]'::jsonb)$q$, 'guest cannot cook');
rollback;
