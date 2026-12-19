-- Checks for pantry expiry estimates (migration 20270102000001).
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
create temp table ids(k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids values ('a', pg_temp.hh('a')), ('c', pg_temp.hh('c'));

set local role authenticated;
select pg_temp.as_user('a');
create or replace function pg_temp.item(k text) returns public.pantry_items language sql as $$
  select p.* from public.pantry_items p where p.id = (select v from ids where ids.k = item.k) $$;
grant execute on all functions in schema pg_temp to authenticated;

-- the estimate starts the day the item is added
insert into ids select 'spinach', public.add_to_pantry((select v from ids where k='a'), 'spinach', '1 bag');
select pg_temp.check((pg_temp.item('spinach')).expires_on = current_date + 5 and (pg_temp.item('spinach')).expiry_basis = 'estimate',
  'spinach: estimate is today + 5 days');
insert into ids select 'chicken', public.add_to_pantry((select v from ids where k='a'), 'chicken breast', '1 lb');
select pg_temp.check((pg_temp.item('chicken')).expires_on = current_date + 2, 'chicken breast: today + 2 days');

-- a photo scan's guess doesn't override a catalog food's researched time
insert into ids select 'milk', public.add_to_pantry((select v from ids where k='a'), 'milk', null, null, 30);
select pg_temp.check((pg_temp.item('milk')).expires_on = current_date + 7, 'milk keeps its catalog 7 days, not the scan''s 30');

-- a date given when adding is the package date
insert into ids select 'yogurt', public.add_to_pantry((select v from ids where k='a'), 'plain yogurt', null, current_date + 20);
select pg_temp.check((pg_temp.item('yogurt')).expires_on = current_date + 20 and (pg_temp.item('yogurt')).expiry_basis = 'label',
  'given date is kept as the label date');

-- ticking off the market list estimates from today
select public.add_to_list((select v from ids where k='a'), 'rice');
insert into ids select 'rice', public.mark_bought((select s.id from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id where i.name = 'rice'));
select pg_temp.check((pg_temp.item('rice')).expires_on = current_date + 365, 'bought rice: today + a year');

-- a new household item takes its kind of food's keeping time instead of a flat 14 days
insert into ids select 'mystery', public.add_to_pantry((select v from ids where k='a'), 'grandma''s smoked turkey legs', null, null, null, 'meat');
select pg_temp.check((pg_temp.item('mystery')).expires_on = current_date + 2, 'new meat item: 2 days like raw poultry');

insert into ids select 'dumplings', public.add_to_pantry((select v from ids where k='a'), 'frozen pork dumplings');
select pg_temp.check((pg_temp.item('dumplings')).expires_on = current_date + 270, 'new "frozen ..." item: freezer time');

-- package date, freezer, thawed, back to estimate
select pg_temp.check(public.set_pantry_expiry((select v from ids where k='chicken'), 'frozen') = current_date + 270, 'frozen chicken: 270 days');
select pg_temp.check((pg_temp.item('chicken')).frozen_on = current_date and (pg_temp.item('chicken')).expiry_basis = 'frozen', 'frozen_on set');
select pg_temp.check(public.set_pantry_expiry((select v from ids where k='chicken'), 'thawed') = current_date + 2, 'thawed chicken: 2 days');
select pg_temp.check((pg_temp.item('chicken')).frozen_on is null, 'thawed clears frozen_on');
select pg_temp.check(public.set_pantry_expiry((select v from ids where k='spinach'), 'label', current_date + 9) = current_date + 9, 'package date');
select pg_temp.check(public.set_pantry_expiry((select v from ids where k='spinach'), 'estimate') = current_date + 5, 'back to the estimate');
select pg_temp.fails($$select public.set_pantry_expiry((select v from ids where k='spinach'), 'label')$$, 'package date needs a date');
select pg_temp.fails($$select public.set_pantry_expiry((select v from ids where k='spinach'), 'label', current_date + 9000)$$, 'far-off date refused');
select pg_temp.fails($$select public.set_pantry_expiry((select v from ids where k='spinach'), 'rotten')$$, 'unknown basis refused');

-- renaming an estimated item re-estimates it; a package date stays
select public.update_pantry_item((select v from ids where k='spinach'), 'kale', '1 bunch');
select pg_temp.check((pg_temp.item('spinach')).expires_on = current_date + (select shelf_life_days from public.ingredients where name = 'kale' and household_id is null),
  'renamed to kale: kale''s estimate');
select public.update_pantry_item((select v from ids where k='yogurt'), 'greek yogurt', null);
select pg_temp.check((pg_temp.item('yogurt')).expires_on = current_date + 20, 'label date survives a rename');

-- recipes: items due within 3 days are "uses up", frozen ones aren't
select public.set_pantry_expiry((select v from ids where k='chicken'), 'frozen');
select pg_temp.check(exists (select 1 from public.recipe_matches((select v from ids where k='a')) r where 'chicken breast' = any(r.uses_expiring)) is false,
  'frozen chicken is not due soon');
select public.set_pantry_expiry((select v from ids where k='chicken'), 'thawed');
select pg_temp.check(exists (select 1 from public.recipe_matches((select v from ids where k='a')) r where 'chicken breast' = any(r.uses_expiring)),
  'thawed chicken shows up as uses-up');
select pg_temp.check(not exists (select 1 from public.recipe_matches((select v from ids where k='a')) r where 'greek yogurt' = any(r.uses_expiring)),
  'yogurt 20 days out is not due soon');

-- other households can't touch it
select pg_temp.as_user('c');
select pg_temp.fails($$select public.set_pantry_expiry((select v from ids where k='spinach'), 'frozen')$$, 'other household refused');
select pg_temp.as_user('b');
select pg_temp.check(public.set_pantry_expiry((select v from ids where k='spinach'), 'frozen') = current_date + 240, 'household member can freeze it');

rollback;
