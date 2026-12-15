-- Checks for user recipes and catalog submissions. Run against a scratch database after all
-- migrations; every check raises on failure. Users:
--   a = app admin, b = recipe author, c = another user (not in b's household)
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
-- true if the statement raises
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------- author writes a recipe
select pg_temp.as_user('b');
select pg_temp.check(not public.am_i_admin(), 'author is not an admin');
create temp table ids(k text primary key, v bigint);
grant all on ids to authenticated;
insert into ids values ('soup', public.upsert_my_recipe(public.my_household(), $j${
  "title": "Bea's red lentil soup", "description": "Weeknight soup that keeps all week.", "meal_type": "dinner",
  "servings": 4, "prep": 10, "cook": 30, "skill": "beginner", "cuisine": "middle_eastern",
  "categories": ["soup_stew", "meal_prep"], "stages": ["adult_18_64", "child_6_12"],
  "diets": ["mediterranean", "vegan"], "methods": ["one_pot", "stovetop"], "equipment": ["stockpot"],
  "extra_allergens": [{"allergen": "sesame", "level": "may_contain"}],
  "ingredients": [{"name": "lentils", "quantity": "1 cup"}, {"name": "carrots", "quantity": "2 medium"},
                  {"name": "cumin", "quantity": "1 tsp"}, {"name": "olive oil", "quantity": "2 tbsp"}],
  "steps": ["Rinse the lentils.", {"text": "Simmer everything for 25 minutes.", "timer": 25}],
  "nutrition": {"calories": 310, "protein_g": 17, "fiber_g": 9, "sugar_g": 4, "sodium_mg": 280}
}$j$::jsonb));

select pg_temp.check((select household_id is not null and author_id = auth.uid() and source = 'user' from public.recipes where id = (select v from ids where k = 'soup')),
  'new recipe belongs to the author''s household');
select pg_temp.check((select prep_minutes = 10 and cook_minutes = 30 and minutes = 40 and skill_level = 'beginner' from public.recipes where id = (select v from ids where k = 'soup')),
  'prep and cook times are stored separately and total is derived');
select pg_temp.check((select array_agg(tag order by tag) = '{mediterranean}' from public.recipe_diet_tags where recipe_id = (select v from ids where k = 'soup')),
  'only hand-picked diet tags are stored (vegan is derived, not taken from the author)');
select pg_temp.check((select fiber_g = 9 and sugar_g = 4 and sodium_mg = 280 and protein_g = 17 from public.recipe_nutrition where recipe_id = (select v from ids where k = 'soup')),
  'fiber, sugar, salt (sodium) and protein stored');
select pg_temp.check((select count(*) = 2 from public.recipe_steps where recipe_id = (select v from ids where k = 'soup')), 'steps stored');
select pg_temp.check((select (public.get_recipe_for_edit((select v from ids where k = 'soup'))->'steps'->1->>'timer') = '25'), 'payload round-trips step timers');
select pg_temp.check((select count(*) = 1 from public.my_recipes(public.my_household())), 'my_recipes lists it');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[],"steps":["a"]}')$q$),
  'recipe needs ingredients');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[{"name":"lentils"}],"steps":[]}')$q$),
  'recipe needs steps');

-- infant rules
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"Baby mash","meal_type":"lunch","stages":["infant_6_8"],"ingredients":[{"name":"bananas"}],"steps":["Mash."]}')$q$),
  'infant tag without safety record refused');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"Honey mash","meal_type":"lunch","stages":["infant_6_8"],"ingredients":[{"name":"bananas"},{"name":"honey"}],"steps":["Mash."],"infant":{"min_age":6,"texture":"mashed","choking":"Mash smooth.","storage":"Fridge 1 day."}}')$q$),
  'honey refused for a 6 month recipe');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"Baby mash","meal_type":"lunch","stages":["infant_0_5"],"ingredients":[{"name":"bananas"}],"steps":["Mash."]}')$q$),
  '0-5 months cannot be tagged');
insert into ids values ('baby', public.upsert_my_recipe(public.my_household(), $j${"title": "Banana avocado mash", "description": "First food.",
  "meal_type": "lunch", "prep": 5, "stages": ["infant_6_8"], "ingredients": [{"name": "bananas", "quantity": "1/2"}, {"name": "avocado", "quantity": "1/4"}],
  "steps": ["Mash until smooth."], "infant": {"min_age": 6, "texture": "puree", "choking": "Mash completely smooth.", "storage": "Serve fresh."}}$j$::jsonb));
select pg_temp.check((select reviewed_against like 'Author%' from public.recipe_infant_safety where recipe_id = (select v from ids where k = 'baby')),
  'household infant record marked as not reviewed');

-- nobody can write recipes or submissions directly
select pg_temp.check(pg_temp.fails($q$insert into public.recipes(title, meal_type, household_id, source, source_id) values ('Sneaky', 'dinner', null, 'catalog', 'community')$q$),
  'cannot insert a catalog recipe directly');
update public.recipes set household_id = null where id = (select v from ids where k = 'soup');
select pg_temp.check((select household_id is not null from public.recipes where id = (select v from ids where k = 'soup')), 'cannot move own recipe into the catalog');
select pg_temp.check(pg_temp.fails($q$insert into public.recipe_submissions(title, snapshot, credit_name, original_work, license_granted, consent_version, consent_text, status) values ('x','{}','x',true,true,'1','x','approved')$q$),
  'cannot insert a submission directly');
select pg_temp.check(pg_temp.fails($q$insert into public.recipe_diet_tags(recipe_id, tag) select id, 'keto' from public.recipes where household_id is null limit 1$q$),
  'cannot tag catalog recipes directly');

-- ---------------------------------------------------------------- other users
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipes where id = (select v from ids where k = 'soup')) = 0, 'other household cannot read the recipe');
select pg_temp.check(pg_temp.fails($q$select public.get_recipe_for_edit((select v from ids where k = 'soup'))$q$), 'other household cannot open it in the editor');
select pg_temp.check(pg_temp.fails($q$select public.upsert_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[{"name":"lentils"}],"steps":["a"]}', (select v from ids where k = 'soup'))$q$),
  'other household cannot edit it');

-- ---------------------------------------------------------------- submit
select pg_temp.as_user('b');
select pg_temp.check(pg_temp.fails($q$select public.submit_recipe((select v from ids where k = 'soup'), 'Bea', true, false, 'v1', 'terms')$q$), 'submission needs license consent');
select pg_temp.check(pg_temp.fails($q$select public.submit_recipe((select v from ids where k = 'soup'), 'Bea', false, true, 'v1', 'terms')$q$), 'submission needs original-work confirmation');
insert into ids values ('sub1', public.submit_recipe((select v from ids where k = 'soup'), 'Bea K.', true, true, 'v1', 'terms'));
select pg_temp.check(pg_temp.fails($q$select public.submit_recipe((select v from ids where k = 'soup'), 'Bea', true, true, 'v1', 'terms')$q$), 'one pending submission per recipe');
select pg_temp.check((select count(*) from public.recipes where household_id is null and title = 'Bea''s red lentil soup') = 0, 'pending recipe is not in the catalog');
select pg_temp.check(not exists (select 1 from public.recipe_matches(public.my_household()) m join public.recipes r on r.id = m.id where r.household_id is null and m.title = 'Bea''s red lentil soup'),
  'pending recipe not in library results');
select pg_temp.check(pg_temp.fails($q$select * from public.review_queue()$q$), 'author cannot see the review queue');
select pg_temp.check(pg_temp.fails($q$select public.review_submission((select v from ids where k = 'sub1'), true)$q$), 'author cannot approve');
select pg_temp.check((select count(*) from public.recipe_submissions) = 1, 'author sees own submission');
-- edits after submitting do not change what is reviewed
select public.upsert_my_recipe(public.my_household(), public.get_recipe_for_edit((select v from ids where k = 'soup')) || '{"description":"Changed after submitting"}', (select v from ids where k = 'soup'));
select pg_temp.check((select edited_since_submission from public.my_recipes(public.my_household()) where id = (select v from ids where k = 'soup')), 'edits after submitting are flagged');

select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipe_submissions) = 0, 'others cannot see submissions');

-- ---------------------------------------------------------------- admin
select pg_temp.as_user('a');
select pg_temp.check(public.am_i_admin(), 'admin is admin');
select pg_temp.check((select count(*) from public.notifications where type = 'recipe_submitted') = 1, 'admin notified of the submission');
select pg_temp.check((select count(*) from public.review_queue()) = 1, 'admin sees the queue');
-- the private household item blocks approval only if it isn't a shared catalog item (after the open-catalog migration)
select pg_temp.check(pg_temp.fails($q$select public.review_submission((select v from ids where k = 'sub1'), false, '')$q$), 'reject needs a reason');
insert into ids values ('cat1', public.review_submission((select v from ids where k = 'sub1'), true, 'Lovely'));
select pg_temp.check((select household_id is null and source_id = 'community' and source_author = 'Bea K.' and description = 'Weeknight soup that keeps all week.'
                      from public.recipes where id = (select v from ids where k = 'cat1')), 'approved copy is in the catalog, credited, from the reviewed snapshot');

select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipes where id = (select v from ids where k = 'cat1')) = 1, 'everyone can read the approved recipe');
select pg_temp.check((select attribution like 'Recipe by Bea K.%' from public.recipe_library where id = (select v from ids where k = 'cat1')), 'library shows the credit');
select pg_temp.check((select count(*) from public.recipes where id = (select v from ids where k = 'soup')) = 0, 'author''s household copy is still private');

-- infant submission needs the admin's reviewed-against note
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.notifications where type = 'recipe_approved') = 1, 'author notified of approval');
insert into ids values ('sub2', public.submit_recipe((select v from ids where k = 'baby'), 'Bea K.', true, true, 'v1', 'terms'));
select pg_temp.as_user('a');
select pg_temp.check(pg_temp.fails($q$select public.review_submission((select v from ids where k = 'sub2'), true)$q$), 'infant approval needs reviewed-against');
insert into ids values ('cat2', public.review_submission((select v from ids where k = 'sub2'), true, null, 'CDC and AAP infant feeding guidance'));
select pg_temp.check((select reviewed_against = 'CDC and AAP infant feeding guidance' from public.recipe_infant_safety where recipe_id = (select v from ids where k = 'cat2')),
  'catalog infant record carries the admin''s review');
select pg_temp.check((select infant_ok from public.recipe_library where id = (select v from ids where k = 'cat2')), 'approved infant recipe passes the library infant check');

-- resubmitting updates the same catalog recipe
select pg_temp.as_user('b');
insert into ids values ('sub3', public.submit_recipe((select v from ids where k = 'soup'), 'Bea K.', true, true, 'v1', 'terms'));
select pg_temp.as_user('a');
select pg_temp.check(public.review_submission((select v from ids where k = 'sub3'), true) = (select v from ids where k = 'cat1'), 'resubmission updates the same catalog recipe');
select pg_temp.check((select description = 'Changed after submitting' from public.recipes where id = (select v from ids where k = 'cat1')), 'catalog copy updated');

-- unpublish
select public.unpublish_catalog_recipe((select v from ids where k = 'cat1'), 'Test');
select pg_temp.check((select count(*) from public.recipes where id = (select v from ids where k = 'cat1')) = 0, 'admin can take a community recipe down');
select pg_temp.check(pg_temp.fails($q$select public.unpublish_catalog_recipe((select min(id) from public.recipes where source_id <> 'community' and household_id is null), 'x')$q$),
  'seeded recipes cannot be removed this way');

-- an ingredient typed by the author that is not a shared catalog item
select pg_temp.as_user('b');
insert into ids values ('odd', public.upsert_my_recipe(public.my_household(), $j${"title": "Spice mix toast", "description": "Toast.",
  "meal_type": "snack", "prep": 5, "stages": ["adult_18_64"], "ingredients": [{"name": "grandma zz spice mix", "quantity": "1 tsp"}],
  "steps": ["Toast."]}$j$::jsonb));
insert into ids values ('sub5', public.submit_recipe((select v from ids where k = 'odd'), 'Bea', true, true, 'v1', 'terms'));
select pg_temp.as_user('a');
select pg_temp.check((select cardinality(warnings) + cardinality(blockers) > 0 from public.review_queue() where id = (select v from ids where k = 'sub5')),
  'queue flags an unchecked or private ingredient');
select pg_temp.check(case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'ingredients' and column_name = 'household_id')
                          then pg_temp.fails($q$select public.review_submission((select v from ids where k = 'sub5'), true)$q$)
                          else true end,
  'a household-only ingredient blocks approval (after the open-catalog migration)');

-- withdraw
select pg_temp.as_user('b');
insert into ids values ('sub4', public.submit_recipe((select v from ids where k = 'soup'), 'Bea', true, true, 'v1', 'terms'));
select public.withdraw_submission((select v from ids where k = 'sub4'));
select pg_temp.check((select status = 'withdrawn' from public.recipe_submissions where id = (select v from ids where k = 'sub4')), 'author can withdraw');

rollback;
