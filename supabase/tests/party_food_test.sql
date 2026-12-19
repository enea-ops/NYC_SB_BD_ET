-- Checks for boards, finger foods and appetizers (batch 11). Run against a scratch database after all migrations;
-- every check raises on failure.
begin;
insert into auth.users(id, email) values ('00000000-0000-0000-0000-00000000000c','c@x');

create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- ---------------------------------------------------------------- categories
select pg_temp.check((select count(*) from public.meal_categories where slug in ('board', 'finger_food')) = 2, 'board and finger_food categories exist');
select pg_temp.check((select is_primary from public.meal_categories where slug = 'appetizer'), 'Appetizers is a main chip');
select pg_temp.check((select label from public.meal_categories where slug = 'board') = 'Boards & platters', 'boards label');

-- ---------------------------------------------------------------- seeded data
select pg_temp.check((select count(*) from public.recipes where household_id is null and title in ('Classic Charcuterie Board',
  'Little Hands Snack Board', 'Pigs in a Blanket with Honey Mustard', 'Baked Brie with Fig Jam & Walnuts', 'Seven-Layer Dip')) = 5,
  'party recipes are seeded');
select pg_temp.check((select count(*) from public.ingredients where household_id is null and name in ('soppressata', 'cornichons', 'fig jam',
  'marcona almonds', 'mini phyllo shells', 'hot honey')) = 6, 'new board items are in the catalog');
select pg_temp.check(exists (select 1 from public.ingredient_allergens a join public.ingredients i on i.id = a.ingredient_id
  where i.name = 'marcona almonds' and a.allergen = 'tree_nut'), 'Marcona almonds are labeled tree nut');
select pg_temp.check(exists (select 1 from public.recipe_meal_categories c join public.recipes r on r.id = c.recipe_id
  where r.title = 'Classic Deviled Eggs with Smoked Paprika' and c.category = 'finger_food'), 'existing party recipes are tagged');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check(not exists (select lower(title) from public.recipes where household_id is null group by 1 having count(*) > 1), 'no duplicate catalog titles');
select pg_temp.check((select bool_and(r.allergens @> array['tree_nut']) from public.recipe_library r
  where r.household_id is null and r.title in ('Classic Charcuterie Board', 'Spanish Tapas Board')), 'boards with Marcona almonds show the tree nut allergen');

-- ---------------------------------------------------------------- filtering as a member
insert into public.households(id, name) values ('00000000-0000-0000-0000-0000000000c1', 'Party test');
insert into public.household_members(household_id, user_id, role) values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000c', 'owner');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}';
select pg_temp.check((select count(*) from public.recipe_matches('00000000-0000-0000-0000-0000000000c1', p_category => 'board')) >= 15, 'Boards filter finds boards');
select pg_temp.check((select count(*) from public.recipe_matches('00000000-0000-0000-0000-0000000000c1', p_category => 'finger_food')) >= 40, 'Finger foods filter finds bites');
select pg_temp.check((select bool_and('toddler_12_24' = any(life_stages)) from public.recipe_matches('00000000-0000-0000-0000-0000000000c1',
  p_category => 'board', p_query => 'Little Hands')), 'the toddler board is for toddlers');
rollback;
