-- Checks for drinks (batch 12) and drink-food pairings. Run against a scratch database after all migrations;
-- every check raises on failure.
begin;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000000d','d@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ---------------------------------------------------------------- seeded data
select pg_temp.check(not exists (select 1 from private.drink_issues()), 'no drink issues');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check((select count(*) >= 130 from public.recipes where household_id is null and drink_kind is not null), 'drinks are seeded with a kind');
select pg_temp.check((select count(distinct drink_kind) = 9 from public.recipes where drink_kind is not null), 'every drink kind has drinks');
select pg_temp.check(not exists (
  select 1 from public.recipes r join public.drink_kinds k on k.slug = r.drink_kind and k.alcoholic
  join public.recipe_audiences a on a.recipe_id = r.id where a.audience in ('teen_13_17','child_6_12','preschool_2_5','family_friendly','pregnant','breastfeeding')),
  'alcoholic drinks are adults-only');
select pg_temp.check((select drink_kind from public.recipes where household_id is null and title = 'Mango Lassi') = 'shake', 'older drinks got a kind');
select pg_temp.check((select count(*) from public.drink_styles) = 18, 'drink styles are seeded');
select pg_temp.check((select count(*) >= 350 from public.drink_pairings), 'pairing rules are seeded');
select pg_temp.check(not exists (select 1 from public.recipe_library where title = 'Classic Margarita' and 'halal_friendly' = any(diet_tags)), 'cocktails are not halal-friendly');

-- ---------------------------------------------------------------- matching
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated","is_anonymous":false}', true);
select pg_temp.check((select label from public.drink_pairings_for((select id from public.recipes where household_id is null and title = 'Herb-Crusted Rack of Lamb'), 1)) = 'Bold red',
  'rack of lamb gets a bold red first');
select pg_temp.check(exists (select 1 from public.drink_pairings_for((select id from public.recipes where household_id is null and title = 'Shrimp Tacos with Lime Slaw')) where label = 'Classic Margarita'),
  'shrimp tacos get a margarita');
select pg_temp.check(exists (select 1 from public.drink_pairings_for((select id from public.recipes where household_id is null and title = 'Shrimp Tacos with Lime Slaw')) where not alcoholic),
  'there is always an alcohol-free pick for tacos');
select pg_temp.check(not exists (select 1 from public.drink_pairings_for((select id from public.recipes where household_id is null and title = 'Classic Margarita'))),
  'drinks get no drink pairings');
select pg_temp.check((select count(*) from public.foods_for_drink('sparkling', null, '{appetizer,board,finger_food}', 5)) = 5, 'sparkling wine finds starters');
select pg_temp.check(not exists (select 1 from public.foods_for_drink('bold_red', null, null, 50) where 'drink' = any(categories)), 'drinks never pair with drinks');
select pg_temp.check(pg_temp.fails($q$insert into public.drink_pairings(drink_style, food_cuisine, note) values ('rose', 'french', 'x')$q$), 'the app cannot write pairing rules');
reset role;

rollback;
