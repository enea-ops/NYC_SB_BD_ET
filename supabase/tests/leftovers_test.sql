-- Checks for leftovers (migration 20270109000001).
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
  ('fresh', (select id from public.recipes where household_id is null and keeps_days = 0 order by id limit 1)),
  ('long', (select id from public.recipes where household_id is null and keeps_days >= 7 order by id limit 1)),
  ('nodays', (select id from public.recipes where household_id is null and keeps_days is null order by id limit 1));
create or replace function pg_temp.v(k text) returns text language sql as $$ select v from ids where ids.k = $1 $$;
grant execute on function pg_temp.v(text) to authenticated;

set local role authenticated;
select pg_temp.as_user('a');

-- 2 portions of tortilla (keeps 2 days), on tomorrow's lunch
insert into ids select 'r1', public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 2, current_date + 1)::text;
insert into ids select 'item', (pg_temp.v('r1')::jsonb)->>'item';
select pg_temp.check((select i.name = 'leftover spanish potato tortilla' and i.category = 'leftovers' and i.household_id = pg_temp.v('a')::uuid
  and i.storage_guide = 'prepared_foods' from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
  where p.id = pg_temp.v('item')::uuid), 'leftover is a household item named after the dish');
select pg_temp.check((select quantity = '2 portions' and leftover_of = pg_temp.v('tortilla')::bigint and expiry_basis = 'estimate'
  and expires_on = current_date + 2 from public.pantry_items where id = pg_temp.v('item')::uuid), 'use-by is cooked day + recipe keeps_days');
select pg_temp.check((select count(*) = 1 from public.meal_plan where pantry_item_id = pg_temp.v('item')::uuid and day = current_date + 1
  and meal_type = 'lunch' and out_kind = 'leftovers' and recipe_id is null and note = 'Spanish Potato Tortilla'), 'on tomorrow''s lunch');
select pg_temp.check(public.plan_leftovers(pg_temp.v('item')::uuid) = ((pg_temp.v('r1')::jsonb)->>'plan')::uuid, 'planning it again returns the same block');
select pg_temp.check((select count(*) = 1 from public.meal_plan where pantry_item_id = pg_temp.v('item')::uuid), 'still one block');
select public.plan_leftovers(pg_temp.v('item')::uuid, current_date + 2, 'dinner');
select pg_temp.check((select count(*) = 2 from public.meal_plan where pantry_item_id = pg_temp.v('item')::uuid), 'another day is a second block');

-- use-by caps
select pg_temp.check(((public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('fresh')::bigint, 1))->>'days')::int = 1, 'eat-fresh recipe keeps 1 day');
select pg_temp.check(((public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('long')::bigint, 1))->>'days')::int = 4, 'never more than 4 days');
select pg_temp.check(((public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('nodays')::bigint, 3))->>'days')::int = 3, 'no keeps_days: 3 days');
select pg_temp.check(((public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('fresh')::bigint, 1))->>'plan') is null, 'no lunch day, no plan block');
select pg_temp.check((select count(*) = 1 from public.ingredients where name = (select 'leftover ' || lower(title) from public.recipes where id = pg_temp.v('fresh')::bigint)),
  'cooking the same dish again reuses its item');
select pg_temp.fails($q$select public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 0)$q$, 'zero portions');
select pg_temp.fails($q$select public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 25)$q$, 'too many portions');
select pg_temp.fails($q$select public.plan_leftovers(pg_temp.v('item')::uuid, current_date - 1)$q$, 'no planning in the past');
select pg_temp.fails($q$select public.plan_leftovers(pg_temp.v('item')::uuid, null, 'brunch')$q$, 'unknown meal');

-- freezing works like any item (prepared_foods freezer time)
select pg_temp.check(public.set_pantry_expiry(pg_temp.v('item')::uuid, 'frozen') = current_date + 60, 'frozen leftovers keep 60 days');

-- eating the last of it: no "Ran out" card; the plan block stays, unlinked
select public.use_pantry_item(pg_temp.v('item')::uuid, null);
select pg_temp.check(not exists (select 1 from public.pantry_runouts r join public.ingredients i on i.id = r.ingredient_id where i.category = 'leftovers'), 'no ran-out card for leftovers');
select pg_temp.check((select count(*) = 2 from public.meal_plan where out_kind = 'leftovers' and pantry_item_id is null and note = 'Spanish Potato Tortilla'), 'plan blocks stay');
-- ordinary items still make ran-out cards
insert into ids select 'eggs', public.add_to_pantry(pg_temp.v('a')::uuid, 'eggs', '6');
select public.use_pantry_item(pg_temp.v('eggs')::uuid, null);
select pg_temp.check(exists (select 1 from public.pantry_runouts r join public.ingredients i on i.id = r.ingredient_id where i.name = 'eggs'), 'eggs still ran out');

-- b in the same household sees and plans them; c can't
select pg_temp.as_user('b');
insert into ids select 'r2', public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 1)::text;
select pg_temp.check((select quantity = '1 portion' from public.pantry_items where id = ((pg_temp.v('r2')::jsonb)->>'item')::uuid), 'b saved 1 portion');
select pg_temp.as_user('c');
select pg_temp.fails($q$select public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 1)$q$, 'c cannot save leftovers in a''s household');
select pg_temp.fails($q$select public.plan_leftovers(((pg_temp.v('r2')::jsonb)->>'item')::uuid)$q$, 'c cannot plan a''s leftovers');
select pg_temp.fails($q$insert into public.meal_plan(household_id, day, meal_type, out_kind, pantry_item_id) values (pg_temp.v('c')::uuid, current_date + 1, 'lunch', 'leftovers', ((pg_temp.v('r2')::jsonb)->>'item')::uuid)$q$, 'c cannot link a''s pantry item to their plan');
select pg_temp.as_user('a');
select pg_temp.fails($q$insert into public.meal_plan(household_id, day, meal_type, recipe_id, pantry_item_id) values (pg_temp.v('a')::uuid, current_date + 1, 'lunch', pg_temp.v('tortilla')::bigint, ((pg_temp.v('r2')::jsonb)->>'item')::uuid)$q$, 'only leftovers blocks link a pantry item');

-- guests can't
select pg_temp.as_user('a', true);
select pg_temp.fails($q$select public.save_leftovers(pg_temp.v('a')::uuid, pg_temp.v('tortilla')::bigint, 1)$q$, 'guest cannot save leftovers');
rollback;
