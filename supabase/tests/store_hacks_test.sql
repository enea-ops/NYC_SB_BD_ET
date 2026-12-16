-- Checks for Prepped & quick meals (store hacks). Run against a scratch database after all migrations;
-- every check raises on failure. Users: a = app admin, b = hack author, c = another household.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x'), ('00000000-0000-0000-0000-00000000000b','b@x'),
  ('00000000-0000-0000-0000-00000000000c','c@x');
insert into private.app_admins(user_id) values ('00000000-0000-0000-0000-00000000000a');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', false)::text, true);
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------- the seeded catalog
select pg_temp.check((select count(*) >= 30 from public.recipe_hacks h join public.recipes r on r.id = h.recipe_id where r.household_id is null),
  'catalog has the seeded store hacks');
select pg_temp.check(not exists (select 1 from public.recipe_hacks h
    where not exists (select 1 from public.recipe_meal_categories c where c.recipe_id = h.recipe_id and c.category = 'store_shortcut')),
  'every hack is in the store_shortcut category');
select pg_temp.check(not exists (select 1 from public.recipe_hacks h where cardinality(h.store_items) = 0 or cardinality(h.markets) = 0),
  'every hack names its store items and markets');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check((select not ('kosher_style' = any(diet_tags)) from public.recipe_library where title = 'Oven-Ready Chicken Parmesan with Garlic Spaghetti'),
  'poultry that contains milk is not tagged kosher-style');

set local role authenticated;
create temp table ids(k text primary key, v bigint);
grant all on ids to authenticated;

-- ---------------------------------------------------------------- reading as a member
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.markets) = 6 and (select count(*) from public.hack_bases) = 6, 'lookups are readable');
select pg_temp.check((select count(*) >= 30 from public.recipe_matches(public.my_household(), p_category => 'store_shortcut')),
  'library filter returns the hacks');
select pg_temp.check((select count(*) >= 30 from public.recipe_hacks), 'catalog hacks are readable');
select pg_temp.check(pg_temp.fails($q$insert into public.recipe_hacks(recipe_id, base) select id, 'frozen_aisle' from public.recipes where household_id is null limit 1$q$),
  'nobody writes recipe_hacks directly');

-- ---------------------------------------------------------------- store items to the market list
insert into ids values ('tacos', (select id from public.recipes where household_id is null and title = 'Rotisserie Chicken Street Tacos'));
select public.add_to_pantry(public.my_household(), 'pico de gallo');
select pg_temp.check(public.add_hack_items_to_list(public.my_household(), (select v from ids where k = 'tacos')) = 2,
  'adds the store items not already in the pantry');
select pg_temp.check((select count(*) = 2 from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id
    where s.household_id = public.my_household() and i.name in ('rotisserie chicken', 'coleslaw mix')
      and s.for_recipe = 'Rotisserie Chicken Street Tacos'), 'list items note the recipe');
select pg_temp.check(public.add_hack_items_to_list(public.my_household(), (select v from ids where k = 'tacos')) = 0, 'no duplicates on a second tap');
select pg_temp.check(pg_temp.fails($q$select public.add_hack_items_to_list(public.my_household(), (select id from public.recipes where household_id is null and title = 'Garlic Roasted Green Beans'))$q$),
  'only for recipes that are hacks');

-- ---------------------------------------------------------------- building your own hack
insert into ids values ('mine', public.upsert_my_recipe(public.my_household(), $j${
  "title": "Bea's rotisserie ramen", "description": "Instant ramen made a meal.", "meal_type": "dinner", "servings": 2,
  "prep": 5, "cook": 8, "skill": "beginner", "stages": ["adult_18_64"], "methods": ["stovetop"],
  "ingredients": [{"name": "rotisserie chicken", "quantity": "1 cup"}, {"name": "ramen noodles", "quantity": "2 packs"},
                  {"name": "eggs", "quantity": "2"}, {"name": "aunt may's chili crisp", "quantity": "1 tsp"}],
  "steps": ["Boil the noodles.", "Add chicken and soft eggs."],
  "hack": {"base": "rotisserie_chicken", "markets": ["costco", "not_a_store"], "store_items": ["Rotisserie Chicken", "aunt may's chili crisp", "caviar"],
           "market_tips": {"costco": "Deli counter at the back.", "wegmans": "dropped: not a chosen market"}, "note": "Chicken is already cooked."}
}$j$::jsonb));
select pg_temp.check((select markets = '{costco}' and store_items = array['aunt may''s chili crisp','rotisserie chicken']
                             and market_tips = '{"costco": "Deli counter at the back."}'::jsonb and shortcut_note = 'Chicken is already cooked.'
                      from public.recipe_hacks where recipe_id = (select v from ids where k = 'mine')),
  'hack saved: unknown markets, non-ingredients and stray tips dropped, private items allowed');
select pg_temp.check(exists (select 1 from public.recipe_meal_categories where recipe_id = (select v from ids where k = 'mine') and category = 'store_shortcut'),
  'own hack joins the store_shortcut category');
select pg_temp.check((select public.get_recipe_for_edit((select v from ids where k = 'mine'))->'hack'->>'base') = 'rotisserie_chicken',
  'editor payload includes the hack');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), public.get_recipe_for_edit((select v from ids where k = 'mine')) || '{"hack":{"base":"made_up"}}', (select v from ids where k = 'mine'))$q$),
  'unknown base refused');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), public.get_recipe_for_edit((select v from ids where k = 'mine')) || '{"hack":{"base":"frozen_aisle","store_items":["caviar"]}}', (select v from ids where k = 'mine'))$q$),
  'a hack needs at least one of its own ingredients as a store item');

-- ---------------------------------------------------------------- other households
select pg_temp.as_user('c');
select pg_temp.check(not exists (select 1 from public.recipe_hacks where recipe_id = (select v from ids where k = 'mine')),
  'another household cannot read the hack');
select pg_temp.check(pg_temp.fails($q$select public.add_hack_items_to_list(public.my_household(), (select v from ids where k = 'mine'))$q$),
  'another household cannot add its items');

-- ---------------------------------------------------------------- submit and approve: the hack goes to the catalog
select pg_temp.as_user('b');
-- catalog copies need catalog ingredients, so drop the private item first
select public.upsert_my_recipe(public.my_household(),
  (public.get_recipe_for_edit((select v from ids where k = 'mine')) - 'ingredients')
  || '{"ingredients":[{"name":"rotisserie chicken","quantity":"1 cup"},{"name":"ramen noodles","quantity":"2 packs"},{"name":"eggs","quantity":"2"}]}',
  (select v from ids where k = 'mine'));
select pg_temp.check((select store_items = '{rotisserie chicken}' from public.recipe_hacks where recipe_id = (select v from ids where k = 'mine')),
  'store items follow ingredient edits');
insert into ids values ('sub', public.submit_recipe((select v from ids where k = 'mine'), 'Bea', true, true, 'v1', 'terms'));
select pg_temp.check((select snapshot->'hack'->>'base' = 'rotisserie_chicken' from public.recipe_submissions where id = (select v from ids where k = 'sub')),
  'submission snapshot carries the hack');
select pg_temp.as_user('a');
insert into ids values ('cat', public.review_submission((select v from ids where k = 'sub'), true));
select pg_temp.check((select base = 'rotisserie_chicken' and markets = '{costco}' from public.recipe_hacks where recipe_id = (select v from ids where k = 'cat')),
  'approved catalog copy keeps the hack');
select pg_temp.as_user('c');
select pg_temp.check(exists (select 1 from public.recipe_matches(public.my_household(), p_category => 'store_shortcut') where id = (select v from ids where k = 'cat')),
  'approved hack shows up for everyone');

-- ---------------------------------------------------------------- un-marking a hack
select pg_temp.as_user('b');
select public.upsert_my_recipe(public.my_household(), public.get_recipe_for_edit((select v from ids where k = 'mine')) || '{"hack":null}', (select v from ids where k = 'mine'));
select pg_temp.check(not exists (select 1 from public.recipe_hacks where recipe_id = (select v from ids where k = 'mine'))
  and not exists (select 1 from public.recipe_meal_categories where recipe_id = (select v from ids where k = 'mine') and category = 'store_shortcut'),
  'clearing the hack removes it and its category');

rollback;
