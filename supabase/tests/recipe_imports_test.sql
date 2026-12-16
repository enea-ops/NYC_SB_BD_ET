-- Checks for imported recipes (website / PDF). Run against a scratch database after all
-- migrations; every check raises on failure. Users: b = importer, c = another household.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000b','b@x'), ('00000000-0000-0000-0000-00000000000c','c@x');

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
create temp table ids(k text primary key, v bigint);
grant all on ids to authenticated;

set local role authenticated;
select pg_temp.as_user('b');
insert into public.profiles(handle, display_name, is_public) values ('bea', 'Bea', true);

-- ---------------------------------------------------------------- import
insert into ids values ('pie', public.import_my_recipe(public.my_household(), $j${
  "title": "Sour cherry pie", "description": "Lattice pie.", "meal_type": "snack", "servings": 8, "prep": 40, "cook": 55,
  "ingredients": [{"name": "flour", "quantity": "2 1/2 cups"}, {"name": "sour cherries", "quantity": "5 cups", "note": "pitted"}],
  "steps": ["Make the crust.", {"text": "Bake.", "timer": 55}]
}$j$::jsonb, '{"url": "https://example.com/pie", "name": "Example Kitchen", "author": "A. Baker"}'));

select pg_temp.check((select source = 'user' and source_id = 'imported' and source_url = 'https://example.com/pie'
                        and attribution = 'Example Kitchen' and source_author = 'A. Baker' and household_id is not null
                        and collected_on = current_date and own_work_confirmed_at is null
                      from public.recipes where id = (select v from ids where k = 'pie')),
  'imported recipe is private to the household and keeps its source');
select pg_temp.check((select imported and source_name = 'Example Kitchen' from public.my_recipes(public.my_household()) where id = (select v from ids where k = 'pie')),
  'my_recipes says it was imported and from where');
select pg_temp.check((select source_name = 'Imported recipe' and attribution = 'Example Kitchen'
                      from public.recipe_library where id = (select v from ids where k = 'pie')),
  'recipe card shows the source credit');
select pg_temp.check(pg_temp.fails($q$select public.import_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[{"name":"flour"}],"steps":["a"]}', '{}')$q$),
  'import needs a source');
select pg_temp.check(pg_temp.fails($q$select public.import_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[{"name":"flour"}],"steps":["a"]}', '{"url":"javascript:alert(1)"}')$q$),
  'source link must be http(s)');
select pg_temp.check(pg_temp.fails($q$select public.import_my_recipe(public.my_household(), '{"title":"x","meal_type":"dinner","ingredients":[],"steps":["a"]}', '{"name":"Book"}')$q$),
  'imported recipe still needs ingredients');
insert into ids values ('pdf', public.import_my_recipe(public.my_household(),
  '{"title":"Card soup","meal_type":"dinner","ingredients":[{"name":"onions","quantity":"2"}],"steps":["Simmer."]}', '{"name":"Grandma''s recipe card.pdf"}'));
select pg_temp.check((select source_url is null and attribution = 'Grandma''s recipe card.pdf' from public.recipes where id = (select v from ids where k = 'pdf')),
  'PDF import without a link keeps the file name as the source');

-- ---------------------------------------------------------------- stays in the household
select pg_temp.check(pg_temp.fails($q$select public.publish_post('recipe', 'Pie', null, '{}', null, null, 'public', null, (select v from ids where k = 'pie'))$q$),
  'imported recipe cannot be posted to the Community');
select pg_temp.check(pg_temp.fails($q$select public.submit_recipe((select v from ids where k = 'pie'), 'Bea', true, true, 'v1', 'terms')$q$),
  'imported recipe cannot be submitted to the catalog');
-- editing keeps it imported
select public.upsert_my_recipe(public.my_household(), public.get_recipe_for_edit((select v from ids where k = 'pie')) || '{"servings": 6, "stages": ["adult_18_64"]}', (select v from ids where k = 'pie'));
select pg_temp.check((select source_id = 'imported' and servings = 6 from public.recipes where id = (select v from ids where k = 'pie')),
  'editing an imported recipe keeps it imported');
select public.set_my_recipe_source((select v from ids where k = 'pie'), '{"url": "https://example.com/pie-2", "name": "Example Kitchen"}');
select pg_temp.check((select source_id = 'imported' and source_url = 'https://example.com/pie-2' and source_author is null from public.recipes where id = (select v from ids where k = 'pie')),
  'source can be corrected and stays imported');
select pg_temp.check(pg_temp.fails($q$select public.set_my_recipe_source((select v from ids where k = 'pie'), '{}')$q$),
  'source cannot be blanked without marking it as own');

-- ---------------------------------------------------------------- another household
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.recipes where id = (select v from ids where k = 'pie')) = 0, 'other household cannot read the imported recipe');
select pg_temp.check(pg_temp.fails($q$select public.set_my_recipe_source((select v from ids where k = 'pie'), '{}', true)$q$),
  'other household cannot mark it as theirs');

-- ---------------------------------------------------------------- marking it as your own
select pg_temp.as_user('b');
select public.set_my_recipe_source((select v from ids where k = 'pie'), '{"url": "https://my-blog.example/pie"}', true);
select pg_temp.check((select source_id = 'household' and own_work_confirmed_at is not null from public.recipes where id = (select v from ids where k = 'pie')),
  'marking as own records when');
select pg_temp.check((select public.publish_post('recipe', 'Pie', null, '{}', null, null, 'public', null, (select v from ids where k = 'pie')) is not null),
  'own recipe can be posted');
select pg_temp.check((select public.submit_recipe((select v from ids where k = 'pie'), 'Bea', true, true, 'v1', 'terms') is not null),
  'own recipe can be submitted');
rollback;
