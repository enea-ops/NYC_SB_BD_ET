-- Checks for what's in season and the batch 9 weeknight and seasonal recipes. Run against a scratch database after
-- all migrations; every check raises on failure.
begin;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000000b','b@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ---------------------------------------------------------------- seeded data
select pg_temp.check((select count(*) >= 100 from public.seasonal_produce), 'in-season produce is seeded');
select pg_temp.check(not exists (select 1 from public.seasonal_produce p join public.ingredients i on i.id = p.ingredient_id where i.household_id is not null),
  'seasons point at catalog items only');
select pg_temp.check((select bool_and(12 = any(months)) from public.seasonal_produce p join public.ingredients i on i.id = p.ingredient_id
  where i.name in ('kale', 'brussels sprouts', 'navel oranges', 'butternut squash')), 'kale, sprouts, oranges and squash are in season in December');
select pg_temp.check((select not (12 = any(months)) from public.seasonal_produce p join public.ingredients i on i.id = p.ingredient_id where i.name = 'tomatoes'),
  'tomatoes are not in season in December');
select pg_temp.check((select peak_season from public.seasonal_produce p join public.ingredients i on i.id = p.ingredient_id where i.name = 'tomatoes') = 'summer',
  'tomatoes count as summer');
select pg_temp.check((select grown from public.seasonal_produce p join public.ingredients i on i.id = p.ingredient_id where i.name = 'grapefruit') = 'shipped',
  'citrus is marked as shipped in');
select pg_temp.check((select count(*) from public.recipes where household_id is null and title in ('Garlic Parmesan Skillet Chicken Thighs',
  'Skillet Chicken Fajitas with Charred Peppers', 'Beef Kofta Skewers with Herb Yogurt', 'Sunday-Style Beef Meatballs in Tomato Sauce',
  'Slow Cooker Shredded Chicken for the Week')) = 5, 'weeknight recipes are seeded');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check(not exists (select lower(title) from public.recipes where household_id is null group by 1 having count(*) > 1), 'no duplicate catalog titles');

-- ---------------------------------------------------------------- recipes by season
select pg_temp.check((select tagged from public.recipe_in_season s join public.recipes r on r.id = s.recipe_id
  where r.household_id is null and r.title = 'Braised Chicken Thighs with White Beans & Rosemary' and s.season = 'winter'), 'tagged winter recipe shows in winter');
select pg_temp.check((select 'zucchini' = any(produce) from public.recipe_in_season s join public.recipes r on r.id = s.recipe_id
  where r.household_id is null and r.title = 'Zucchini Boats with Beef & Marinara' and s.season = 'summer'), 'summer recipe lists its summer produce');
select pg_temp.check(not exists (select 1 from public.recipe_in_season s join public.recipes r on r.id = s.recipe_id
  where r.household_id is null and r.title = 'Zucchini Boats with Beef & Marinara' and s.season = 'winter'), 'summer recipe is not a winter recipe');
select pg_temp.check(not exists (select 1 from public.recipe_in_season where not tagged and cardinality(produce) = 0), 'every untagged match names its produce');

-- ---------------------------------------------------------------- access
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","is_anonymous":false}', true);
select pg_temp.check((select count(*) >= 100 from public.seasonal_produce), 'signed-in people can read the season guide');
select pg_temp.check((select count(*) > 50 from public.recipe_in_season where season = 'winter'), 'signed-in people can read recipes by season');
select pg_temp.check(pg_temp.fails($$update public.seasonal_produce set note = 'x'$$) or (select count(*) = 0 from public.seasonal_produce where note = 'x'),
  'people cannot change the season guide');
select pg_temp.check(pg_temp.fails($$insert into public.seasonal_produce(ingredient_id, months, peak_months, peak_season) values (1, '{1}', '{1}', 'winter')$$),
  'people cannot add to the season guide');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","is_anonymous":true}', true);
select pg_temp.check((select count(*) = 0 from public.seasonal_produce), 'guest sessions see nothing');
reset role;
set local role anon;
select pg_temp.check(pg_temp.fails('select 1 from public.seasonal_produce'), 'signed-out visitors cannot read the guide');
select pg_temp.check(pg_temp.fails('select 1 from public.recipe_in_season'), 'signed-out visitors cannot read recipes by season');
rollback;
