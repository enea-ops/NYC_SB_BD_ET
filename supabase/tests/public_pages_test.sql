-- Public pages for recipes and events (?p=<token>). Run against a scratch database after all
-- migrations; every check raises on failure. Users: a = sharer/host, v = visitor who signs up,
-- o = someone a blocked, n = signed in but no Community profile.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000a1','a@x.test'), ('00000000-0000-0000-0000-0000000000a2','v@x.test'),
  ('00000000-0000-0000-0000-0000000000a3','o@x.test'), ('00000000-0000-0000-0000-0000000000a4','n@x.test');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  reset role;
  if u = 'anon' then
    perform set_config('request.jwt.claim.sub', '', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || u, true);
    perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-0000000000' || u, 'is_anonymous', false)::text, true);
    execute 'set local role authenticated';
  end if;
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'ok: % (%)', what, sqlerrm; return; end;
  raise exception 'FAILED: % (no error)', what;
end $$;
create temp table t (k text primary key, v text);
grant all on t to anon, authenticated;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- A library recipe with a credited photo, a cocktail, and the sharer's own things
insert into t select 'lib', id::text from public.recipes where household_id is null and drink_kind is null and photo_url is not null order by id limit 1;
insert into t select 'cocktail', id::text from public.recipes where drink_kind = 'cocktail' limit 1;

select pg_temp.as_user('a1');
insert into public.profiles(handle, display_name) values ('ana', 'Ana Ruiz');
insert into t values ('hh_a', public.my_household()::text);
insert into t values ('own', public.save_recipe(public.my_household(), '{"title":"Ana''s lentil soup","meal_type":"dinner","servings":4,
  "ingredients":[{"name":"lentils","quantity":"1 cup"},{"name":"onion","quantity":"1"}],"steps":["Soften the onion.","Simmer with lentils."]}', 'user')::text);
insert into t values ('imp', public.import_my_recipe(public.my_household(),
  '{"title":"Blog pie","meal_type":"dinner","ingredients":[{"name":"flour"}],"steps":["Bake."]}', '{"name":"Some Blog","url":"https://example.com/pie"}')::text);
insert into public.recipe_photos(household_id, recipe_id, path)
  select (select v::uuid from t where k = 'hh_a'), (select v::bigint from t where k = 'lib'), (select v from t where k = 'hh_a') || '/x.jpg';
with e as (insert into public.events(kind, title, starts_at, details, neighborhood)
           values ('potluck', 'Stoop potluck', now() + interval '4 days', 'Door code 4471', (select slug from public.neighborhoods limit 1)) returning id)
insert into t select 'event', id::text from e;
insert into public.event_dishes(event_id, label, course) select (select v::uuid from t where k = 'event'), l, c
  from (values ('Main dish','main'),('Salad','salad')) d(l,c);
with e as (insert into public.events(kind, title, starts_at) values ('party', 'Old party', now() - interval '3 days') returning id)
insert into t select 'old', id::text from e;

-- Nobody reads the table directly
select pg_temp.fails('select * from public.public_links', 'signed-in user cannot select public_links');

-- Making links
insert into t select 'l_lib', public.make_public_link('recipe', (select v::bigint from t where k = 'lib'))->>'token';
insert into t select 'l_own', public.make_public_link('recipe', (select v::bigint from t where k = 'own'))->>'token';
insert into t select 'l_ev', public.make_public_link('event', null, (select v::uuid from t where k = 'event'))->>'token';
select pg_temp.check((select count(*) from t where k like 'l\_%' and v ~ '^[0-9a-f]{24}$') = 3, 'three links with 24-hex tokens');
select pg_temp.check(public.make_public_link('recipe', (select v::bigint from t where k = 'lib'))->>'token' = (select v from t where k = 'l_lib'),
  'turning it on again gives the same link');
select pg_temp.check(public.my_public_link('event', null, (select v::uuid from t where k = 'event'))->>'token' = (select v from t where k = 'l_ev'),
  'host can look up the event link');
select pg_temp.fails($q$select public.make_public_link('recipe', (select v::bigint from t where k = 'imp'))$q$, 'imported recipe gets no public link');
select pg_temp.fails($q$select public.make_public_link('recipe', (select v::bigint from t where k = 'cocktail'))$q$, 'cocktail (21+) gets no public link');
select pg_temp.fails($q$select public.make_public_link('event', null, (select v::uuid from t where k = 'old'))$q$, 'past event gets no public link');
select pg_temp.fails($q$select public.make_public_link('nope')$q$, 'unknown kind refused');

select public.set_event_access((select v::uuid from t where k = 'event'), 'open');

-- Someone else can't make links for Ana's recipe or event
select pg_temp.as_user('a2');
insert into public.profiles(handle) values ('vic');
insert into t values ('hh_v', public.my_household()::text);
select pg_temp.fails($q$select public.make_public_link('recipe', (select v::bigint from t where k = 'own'))$q$, 'other household cannot link a private recipe');
select pg_temp.fails($q$select public.make_public_link('event', null, (select v::uuid from t where k = 'event'))$q$, 'non-host cannot link an event');
select pg_temp.fails($q$select public.stop_public_link((select v from t where k = 'l_own'))$q$, 'non-owner cannot stop a link');
select pg_temp.check(public.my_public_link('recipe', (select v::bigint from t where k = 'lib')) is null, 'my_public_link shows only your own links');

-- The page without an account
select pg_temp.as_user('anon');
select pg_temp.fails('select * from public.public_links', 'anon cannot select public_links');
select pg_temp.fails($q$select public.make_public_link('recipe', 1)$q$, 'anon cannot make links');
select pg_temp.fails($q$select public.save_public_link((select v from t where k = 'l_lib'), null)$q$, 'anon cannot save');
select pg_temp.check(public.public_page('000000000000000000000000') is null, 'unknown token shows nothing');
select pg_temp.check(public.public_page('not-a-token') is null, 'malformed token shows nothing');
select pg_temp.check((select public.public_page(v)->>'title' from t where k = 'l_lib') is not null, 'anon sees a library recipe page');
select pg_temp.check((select jsonb_array_length(public.public_page(v)->'ingredients') > 0 and jsonb_array_length(public.public_page(v)->'steps') > 0 from t where k = 'l_lib'),
  'library page has ingredients and steps');
select pg_temp.check((select public.public_page(v)->'photo'->>'url' like 'https://%' and public.public_page(v)->'photo'->>'license' is not null from t where k = 'l_lib'),
  'library page shows the credited library photo');
select pg_temp.check((select public.public_page(v)->'source'->>'name' is not null from t where k = 'l_lib'), 'library page credits its source');
select pg_temp.check((select public.public_page(v)::text not like '%x.jpg%' from t where k = 'l_lib'), 'household photo never on the page');
select pg_temp.check((select public.public_page(v)->>'shared_by' = 'Ana Ruiz' from t where k = 'l_own'), 'sharer shows by display name');
select pg_temp.check((select public.public_page(v)::text not like '%ana%' or public.public_page(v)::text like '%Ana%' from t where k = 'l_own')
  and (select position('"ana"' in public.public_page(v)::text) = 0 from t where k = 'l_own'), 'sharer handle not on the page');
select pg_temp.check((select public.public_page(v)->'photo' = 'null'::jsonb and public.public_page(v)->'source' = 'null'::jsonb from t where k = 'l_own'),
  'household recipe page: no photo, no source block');
select pg_temp.check((select public.public_page(v)->>'title' = 'Stoop potluck' from t where k = 'l_ev'), 'anon sees the event page');
select pg_temp.check((select public.public_page(v)::text not like '%4471%' from t where k = 'l_ev'), 'event details (door code) not on the public page');
select pg_temp.check((select jsonb_array_length(public.public_page(v)->'open_spots') = 2 from t where k = 'l_ev'), 'event page lists open spots');
select pg_temp.check((select public.public_page(v)->>'host' = 'Ana Ruiz' from t where k = 'l_ev'), 'event page names the host by display name');
reset role;
select pg_temp.check((select opens >= 3 from public.public_links where token = (select v from t where k = 'l_lib')), 'opens are counted');

-- Saving after sign-up
select pg_temp.as_user('a2');
select pg_temp.check((select public.save_public_link((select v from t where k = 'l_lib'), (select v::uuid from t where k = 'hh_v'))->>'to') = 'plan',
  'library recipe saves to the To schedule tray');
select pg_temp.check((select count(*) from public.meal_plan where day is null and recipe_id = (select v::bigint from t where k = 'lib')) = 1, 'tray has it once');
select pg_temp.check((select (public.save_public_link((select v from t where k = 'l_lib'), (select v::uuid from t where k = 'hh_v'))->>'added')::boolean) = false,
  'saving again does not add a second copy');
insert into t select 'copy', public.save_public_link((select v from t where k = 'l_own'), (select v::uuid from t where k = 'hh_v'))->>'id';
select pg_temp.check((select household_id = (select v::uuid from t where k = 'hh_v') and attribution = 'Shared by Ana Ruiz on Tote & Table'
                      from public.recipes where id = (select v::bigint from t where k = 'copy')), 'household recipe is copied into my recipes, credited');
select pg_temp.check((select count(*) from public.recipe_ingredients where recipe_id = (select v::bigint from t where k = 'copy')) = 2
                 and (select count(*) from public.recipe_steps where recipe_id = (select v::bigint from t where k = 'copy')) = 2, 'copy has ingredients and steps');
select pg_temp.fails($q$select public.save_public_link((select v from t where k = 'l_own'), (select v::uuid from t where k = 'hh_a'))$q$, 'cannot save into someone else''s household');
select pg_temp.check((select public.save_public_link((select v from t where k = 'l_ev'), null)->>'event') = (select v from t where k = 'event'), 'event save returns the event');
select pg_temp.check((select rsvp = 'going' from public.event_guests where event_id = (select v::uuid from t where k = 'event')
                      and user_id = '00000000-0000-0000-0000-0000000000a2'), 'visitor of an open event is on the guest list as going');
select pg_temp.check((select public.event_detail((select v::uuid from t where k = 'event'))->>'details') = 'Door code 4471', 'once a guest, they see the details');

-- No profile yet: event save asks for one
select pg_temp.as_user('a4');
select pg_temp.fails($q$select public.save_public_link((select v from t where k = 'l_ev'), null)$q$, 'event save needs a Community profile');

-- Blocked people can't join from the link
select pg_temp.as_user('a3');
insert into public.profiles(handle) values ('ozzie');
select pg_temp.as_user('a1');
select public.block_user('ozzie');
select pg_temp.as_user('a3');
select pg_temp.fails($q$select public.save_public_link((select v from t where k = 'l_ev'), null)$q$, 'blocked person cannot join from the link');

-- Stopping a link, and links that die on their own
select pg_temp.as_user('a1');
select public.stop_public_link((select v from t where k = 'l_lib'));
select pg_temp.check(public.my_public_link('recipe', (select v::bigint from t where k = 'lib')) is null, 'stopped link is gone for the owner');
select pg_temp.as_user('anon');
select pg_temp.check((select public.public_page(v) is null from t where k = 'l_lib'), 'stopped link shows nothing');
reset role;
select pg_temp.check((select saves = 1 from public.public_links where token = (select v from t where k = 'l_lib')), 'saves counted once');
-- Ana leaves her household: her recipe's link stops working
delete from public.household_members where user_id = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.as_user('anon');
select pg_temp.check((select public.public_page(v) is null from t where k = 'l_own'), 'recipe link dies when the sharer leaves the household');
reset role;
update public.events set starts_at = now() - interval '2 days' where id = (select v::uuid from t where k = 'event');
select pg_temp.as_user('anon');
select pg_temp.check((select public.public_page(v) is null from t where k = 'l_ev'), 'event link dies once the event is over');
rollback;
