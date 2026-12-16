-- Checks for Community shares: what I bought (haul), what I cooked (cooked), my meal plan (plan).
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: b = sharer, c = follower in another household, d = stranger with no profile access.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000b','b@x'), ('00000000-0000-0000-0000-00000000000c','c@x'),
  ('00000000-0000-0000-0000-00000000000d','d@x');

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
create temp table ids(k text primary key, v text);
grant all on ids to authenticated;

set local role authenticated;

-- c and d: profiles, c follows b (b is public so it's accepted at once)
select pg_temp.as_user('c');
insert into public.profiles(handle, display_name, is_public) values ('cal', 'Cal', true);
insert into ids values ('c_home', public.my_household()::text);
select pg_temp.as_user('d');
insert into public.profiles(handle, display_name, is_public) values ('dee', 'Dee', false);

select pg_temp.as_user('b');
insert into public.profiles(handle, display_name, is_public) values ('bea', 'Bea', true);
insert into ids values ('b_home', public.my_household()::text);
select pg_temp.as_user('c');
select public.follow('bea');
select pg_temp.as_user('b');

-- b's kitchen: two pantry items, one own recipe, one imported recipe, one catalog recipe
with p as (insert into public.pantry_items(household_id, ingredient_id, quantity)
           select public.my_household(), i.id, '2' from public.ingredients i
           where i.household_id is null and i.name in ('onion', 'garlic') returning id, ingredient_id)
insert into ids select 'p_' || i.name, p.id::text from p join public.ingredients i on i.id = p.ingredient_id;
insert into ids values ('own', public.save_recipe(public.my_household(),
  '{"title":"Bea''s soup","ingredients":[{"name":"onions","quantity":"2"}],"steps":["Simmer."]}', 'user')::text);
insert into ids values ('imp', public.import_my_recipe(public.my_household(),
  '{"title":"Their pie","meal_type":"snack","ingredients":[{"name":"flour","quantity":"2 cups"}],"steps":["Bake."]}',
  '{"url":"https://example.com/pie","name":"Example Kitchen"}')::text);
insert into ids select 'cat', id::text from public.recipes where household_id is null order by id limit 1;

-- ---------------------------------------------------------------- haul
insert into ids values ('haul', public.publish_post('haul', 'Picked up today', null, '{}', null, 'Union Square Greenmarket', 'followers',
  public.my_household(), null, jsonb_build_object('pantry', jsonb_build_array((select v from ids where k = 'p_onion'))))::text);
select pg_temp.check((select kind = 'haul' and jsonb_array_length(payload->'items') = 1 and payload->'items'->0->>'name' = 'onion'
                        and payload->'items'->0->>'quantity' = '2' and not (payload::text like '%added_by%')
                      from public.posts where id = (select v from ids where k = 'haul')::uuid),
  'haul post snapshots only the picked pantry items, names and amounts');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('haul', 'x', null, '{}', null, null, 'followers', public.my_household(), null, '{"pantry": []}')$q$),
  'haul needs at least one item');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('haul', 'x', null, '{}', null, null, 'followers', public.my_household(), null, null)$q$),
  'haul needs a pick');

-- ---------------------------------------------------------------- cooked
insert into ids values ('cooked', public.publish_post('cooked', 'Cooked today', null, '{}', null, null, 'followers', public.my_household(), null,
  jsonb_build_object('recipes', jsonb_build_array((select v from ids where k = 'own')::bigint, (select v from ids where k = 'imp')::bigint,
                                                  (select v from ids where k = 'cat')::bigint)))::text);
select pg_temp.check((select jsonb_array_length(payload->'dishes') = 3 from public.posts where id = (select v from ids where k = 'cooked')::uuid),
  'cooked post lists every picked dish');
select pg_temp.check((select d ? 'ingredients' and d ? 'steps' and not d ? 'recipe_id'
                      from public.posts p, jsonb_array_elements(p.payload->'dishes') d
                      where p.id = (select v from ids where k = 'cooked')::uuid and d->>'title' = 'Bea''s soup'),
  'own recipe in a cooked post carries ingredients and steps');
select pg_temp.check((select not d ? 'ingredients' and not d ? 'steps' and d->>'credit' = 'Example Kitchen'
                      from public.posts p, jsonb_array_elements(p.payload->'dishes') d
                      where p.id = (select v from ids where k = 'cooked')::uuid and d->>'title' = 'Their pie'),
  'imported recipe in a cooked post is title and credit only');
select pg_temp.check((select (d->>'recipe_id')::bigint = (select v from ids where k = 'cat')::bigint and not d ? 'ingredients'
                      from public.posts p, jsonb_array_elements(p.payload->'dishes') d
                      where p.id = (select v from ids where k = 'cooked')::uuid and d ? 'recipe_id'),
  'catalog recipe in a cooked post links to the catalog');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('recipe', 'Pie', null, '{}', null, null, 'followers', public.my_household(), (select v from ids where k = 'imp')::bigint)$q$),
  'imported recipe still cannot be posted as a recipe');

-- ---------------------------------------------------------------- plan
with x(k, day, meal, rid, out_kind) as (values
    ('mon', current_date, 'dinner', (select v from ids where k = 'own')::bigint, null),
    ('tue', current_date + 1, 'lunch', (select v from ids where k = 'imp')::bigint, null),
    ('wed', current_date + 2, 'dinner', (select v from ids where k = 'cat')::bigint, null),
    ('out', current_date + 2, 'lunch', null, 'takeout')),
m as (insert into public.meal_plan(household_id, day, meal_type, recipe_id, out_kind, note)
      select public.my_household(), x.day, x.meal, x.rid, x.out_kind, x.k from x returning id, note)
insert into ids select 'm_' || note, id::text from m;
with t as (insert into public.meal_plan(household_id, recipe_id) values (public.my_household(), (select v from ids where k = 'own')::bigint) returning id)
insert into ids select 'm_tray', id::text from t;

insert into ids values ('plan', public.publish_post('plan', 'This week', null, '{}', null, null, 'followers', public.my_household(), null,
  jsonb_build_object('meals', (select jsonb_agg(v) from ids where k in ('m_tue', 'm_wed', 'm_out', 'm_tray'))))::text);
select pg_temp.check((select jsonb_array_length(payload->'meals') = 3 from public.posts where id = (select v from ids where k = 'plan')::uuid),
  'plan post has the picked scheduled meals only (not the tray, not unpicked days)');
select pg_temp.check((select string_agg(coalesce(d->>'title', d->>'out'), ',' order by ord) = 'Their pie,takeout,' || (select title from public.recipes where id = (select v from ids where k = 'cat')::bigint)
                      from public.posts p, jsonb_array_elements(p.payload->'meals') with ordinality as e(d, ord)
                      where p.id = (select v from ids where k = 'plan')::uuid),
  'plan meals are in day and meal order, eating out shown by kind');
select pg_temp.check((select not (payload::text like '%Bake%') and not (payload::text like '%flour%') from public.posts where id = (select v from ids where k = 'plan')::uuid),
  'plan post never copies an imported recipe''s contents');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('plan', 'x', null, '{}', null, null, 'followers', public.my_household(), null,
                                       jsonb_build_object('meals', jsonb_build_array((select v from ids where k = 'm_tray'))))$q$),
  'tray-only pick is refused');

-- ---------------------------------------------------------------- other households
select pg_temp.as_user('c');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('haul', 'x', null, '{}', null, null, 'followers', (select v from ids where k = 'b_home')::uuid, null,
                                       jsonb_build_object('pantry', jsonb_build_array((select v from ids where k = 'p_onion'))))$q$),
  'cannot share another household''s pantry');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('cooked', 'x', null, '{}', null, null, 'followers', public.my_household(), null,
                                       jsonb_build_object('recipes', jsonb_build_array((select v from ids where k = 'own')::bigint)))$q$),
  'cannot share another household''s recipe as cooked');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('plan', 'x', null, '{}', null, null, 'followers', public.my_household(), null,
                                       jsonb_build_object('meals', jsonb_build_array((select v from ids where k = 'm_wed'))))$q$),
  'cannot share another household''s meal plan');
select pg_temp.check((select count(*) = 3 from public.get_feed('following') where kind in ('haul', 'cooked', 'plan')),
  'follower sees the haul, cooked and plan posts');
select pg_temp.check(public.plan_from_post((select v from ids where k = 'plan')::uuid, public.my_household()) = 1,
  'plan_from_post copies only the catalog recipe');
select pg_temp.check(public.plan_from_post((select v from ids where k = 'plan')::uuid, public.my_household()) = 0,
  'plan_from_post does not add the same recipe to the tray twice');
select pg_temp.check((select count(*) = 1 from public.meal_plan where household_id = public.my_household() and day is null),
  'copied recipe waits in the follower''s tray');
select pg_temp.check(pg_temp.fails($q$select public.plan_from_post((select v from ids where k = 'plan')::uuid, (select v from ids where k = 'b_home')::uuid)$q$),
  'cannot copy into someone else''s household');

select pg_temp.as_user('d');
select pg_temp.check((select count(*) = 0 from public.posts where kind in ('haul', 'cooked', 'plan')),
  'non-follower cannot read followers-only shares');
select pg_temp.check(pg_temp.fails($q$select public.plan_from_post((select v from ids where k = 'plan')::uuid, public.my_household())$q$),
  'non-follower cannot copy a followers-only plan');
rollback;
