-- Checks for picky-eater help (batch 13). Run against a scratch database after all migrations;
-- every check raises on failure.
begin;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000000d','d@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ---------------------------------------------------------------- seeded data
select pg_temp.check((select note from public.audiences where slug = 'picky_eaters') like 'Mild, familiar meals%', 'picky eaters audience has a note');
select pg_temp.check((select count(*) from public.recipes where household_id is null and title in ('Build-Your-Own Mild Taco Night',
  'Two-Way Butter Noodles', 'Snack Plate Dinner', 'Pink Beet Pancakes', 'Strawberry Yogurt Freezer Bites')) = 5, 'picky-eater recipes are seeded');
select pg_temp.check((select count(*) from public.recipe_audiences a join public.recipes r on r.id = a.recipe_id
  where r.household_id is null and a.audience = 'picky_eaters') >= 130, 'at least 130 catalog recipes are picky-eater friendly');
select pg_temp.check(exists (select 1 from public.recipe_audiences a join public.recipes r on r.id = a.recipe_id
  where r.title = 'Weeknight Sloppy Joes' and a.audience = 'picky_eaters'), 'existing kid favorites are tagged');
select pg_temp.check((select count(*) from public.recipe_audiences a join public.recipes r on r.id = a.recipe_id
  where r.household_id is null and a.audience = 'picky_eaters' and r.title in (
    'Cinnamon French Toast', 'Puff Pastry Chicken Pot Pie', 'Tiny Stars with Tomato Lentil Sauce', 'Fruit Skewers with Strawberry Yogurt Dip')) = 4,
  'retag list matched by title');
select pg_temp.check((select bool_and(s.instruction like 'Picky-eater trick: %') from public.recipes r
  join lateral (select instruction from public.recipe_steps where recipe_id = r.id order by position desc limit 1) s on true
  where r.household_id is null and r.title in ('Two-Way Butter Noodles', 'Corn Dog Mini Muffins')), 'new recipes end with a picky-eater trick');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check(not exists (select lower(title) from public.recipes where household_id is null group by 1 having count(*) > 1), 'no duplicate catalog titles');

-- ---------------------------------------------------------------- filtering as a member
insert into public.households(id, name) values ('00000000-0000-0000-0000-0000000000d1', 'Picky test');
insert into public.household_members(household_id, user_id, role) values ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-00000000000d', 'owner');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000d","role":"authenticated"}';
select pg_temp.check((select count(*) from public.recipe_matches('00000000-0000-0000-0000-0000000000d1', p_life_stage => 'picky_eaters')) >= 130, 'Picky eaters filter finds the meals');
select pg_temp.check((select count(*) from public.recipe_matches('00000000-0000-0000-0000-0000000000d1', p_life_stage => 'picky_eaters', p_audience => 'toddlers')) >= 30, 'Picky eaters + Toddlers works together');
rollback;
