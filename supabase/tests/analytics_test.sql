-- Checks for usage analytics and error tracking (migration 20270108000001).
-- Run against a scratch database after all migrations; every check raises on failure.
-- a is an app admin, b is a new user, nobody else can read anything.
begin;
insert into auth.users(id, email, created_at, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a','a@x', now() - interval '3 days', now() - interval '3 days'),
  ('00000000-0000-0000-0000-00000000000b','b@x', now() - interval '2 days', null);
insert into private.app_admins(user_id) values ('00000000-0000-0000-0000-00000000000a');

create or replace function pg_temp.as_user(u text, anon boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', anon)::text, true);
end $$;
create or replace function pg_temp.signed_out() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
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
grant execute on all functions in schema pg_temp to anon, authenticated;
create temp table ids(k text primary key, v text);
grant all on ids to anon, authenticated;
insert into ids values ('hb', pg_temp.hh('b'));
create or replace function pg_temp.v(k text) returns text language sql as $$ select v from ids where ids.k = $1 $$;
grant execute on function pg_temp.v(text) to anon, authenticated;

select pg_temp.check((select count(*) from cron.job where jobname = 'prune-analytics') = 1, 'old rows are pruned nightly');

-- ---------- signed out: the sign-in page can send events, nothing else ----------
set local role anon;
select pg_temp.signed_out();
select pg_temp.check(public.track('11111111-1111-4111-8111-111111111111', null, '[
  {"name":"app_opened","props":{"signed_in":false}},
  {"name":"auth_viewed"},
  {"name":"signup_viewed"},
  {"name":"signup_submitted"},
  {"name":"Bad Name"},
  {"name":"x"},
  "not an object"
]'::jsonb, 'abc123') = 4, 'signed out: good events kept, bad names skipped');
select pg_temp.check(public.track('22222222-2222-4222-8222-222222222222', null, '[{"name":"auth_viewed"}]'::jsonb) = 1, 'a second browser on the sign-in page');
select pg_temp.check(public.track('11111111-1111-4111-8111-111111111111', null,
  jsonb_build_array(jsonb_build_object('name', 'page_view', 'props', jsonb_build_object('big', repeat('x', 3000))))) = 0, 'oversized props are skipped, not an error');
select pg_temp.check(public.track(null, null, '[{"name":"auth_viewed"}]'::jsonb) = 0, 'no device id: nothing stored');
select pg_temp.fails($q$select count(*) from private.app_events$q$, 'anon cannot read events');
select pg_temp.fails($q$select * from public.admin_funnel(30)$q$, 'anon cannot run reports');
select pg_temp.check(public.log_client_error('11111111-1111-4111-8111-111111111111', 'error',
  'TypeError: Cannot read properties of undefined (reading "name")', E'TypeError: x\n    at Pantry (index-abc.js:10:20)', 'pantry', 'UA', 'abc123'), 'signed out: an error is logged');
select pg_temp.check(not public.log_client_error('11111111-1111-4111-8111-111111111111', 'error',
  'TypeError: Cannot read properties of undefined (reading "name")', E'TypeError: x\n    at Pantry (index-abc.js:10:20)', 'pantry', 'UA', 'abc123'), 'the same error from the same browser within a minute is dropped');
select pg_temp.check(not public.log_client_error('11111111-1111-4111-8111-111111111111', 'weird', 'x'), 'unknown error kinds are refused');
reset role;

-- ---------- signed in: events carry the user, triggers record milestones ----------
set local role authenticated;
select pg_temp.as_user('b');
select pg_temp.check(public.track('11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333333', '[
  {"name":"app_opened","props":{"signed_in":true}},
  {"name":"setup_step","props":{"step":0}},
  {"name":"setup_step","props":{"step":1}},
  {"name":"setup_done"},
  {"name":"page_view","page":"pantry"},
  {"name":"page_view","page":"list"},
  {"name":"page_view","page":"pantry","at":"2000-01-01T00:00:00Z"}
]'::jsonb) = 7, 'signed in: events stored');
select public.add_to_pantry(pg_temp.v('hb')::uuid, 'eggs');
select public.add_to_pantry(pg_temp.v('hb')::uuid, 'milk');
select public.add_to_list(pg_temp.v('hb')::uuid, 'bread');
-- the same error from a second person groups under one fingerprint, with different numbers in it
select pg_temp.check(public.log_client_error('44444444-4444-4444-8444-444444444444', 'error',
  'TypeError: Cannot read properties of undefined (reading "title")', E'TypeError: x\n    at Pantry (index-def.js:99:1)', 'pantry'), 'signed in: an error is logged');
select pg_temp.check(public.log_client_error('44444444-4444-4444-8444-444444444444', 'shown', 'Could not save 3 items'), 'a message shown to the user is logged');
select pg_temp.fails($q$select * from public.admin_errors(7)$q$, 'a non-admin cannot see errors');
select pg_temp.fails($q$select * from private.user_milestones$q$, 'a user cannot read milestones');
-- guests (anonymous sign-ins) are never attributed
select pg_temp.as_user('b', true);
select public.track('55555555-5555-4555-8555-555555555555', null, '[{"name":"app_opened"}]'::jsonb);
reset role;

select pg_temp.check((select user_id is null from private.app_events where device_id = '55555555-5555-4555-8555-555555555555'), 'guest events have no user');
select pg_temp.check((select times from private.user_milestones where user_id = '00000000-0000-0000-0000-00000000000b' and kind = 'pantry_item') = 2, 'pantry milestone counted twice');
select pg_temp.check((select count(*) from private.user_milestones where user_id = '00000000-0000-0000-0000-00000000000b' and kind = 'list_item') = 1, 'list milestone recorded');
select pg_temp.check((select bool_and(user_id = '00000000-0000-0000-0000-00000000000b') from private.app_events where session_id = '33333333-3333-4333-8333-333333333333'), 'signed-in events carry the user');
select pg_temp.check(not exists (select 1 from private.app_events where session_id = '33333333-3333-4333-8333-333333333333' and at < now() - interval '1 day'), 'a nonsense client time is replaced by now');
-- milestones from a job with no person are not counted
select pg_temp.signed_out();
insert into public.pantry_items(household_id, ingredient_id) select pg_temp.v('hb')::uuid, id from public.ingredients limit 1;
select pg_temp.check((select times from private.user_milestones where user_id = '00000000-0000-0000-0000-00000000000b' and kind = 'pantry_item') = 2, 'service inserts are not counted as a person');

-- ---------- reports for the admin ----------
set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check((select people from public.admin_funnel(30) where step = 1) = 2, 'funnel: two browsers saw the sign-in page');
select pg_temp.check((select people from public.admin_funnel(30) where step = 3) = 1, 'funnel: one browser sent the form');
select pg_temp.check((select people from public.admin_funnel(30) where step = 4) = 2, 'funnel: two accounts created');
select pg_temp.check((select people from public.admin_funnel(30) where step = 5) = 1, 'funnel: one confirmed');
select pg_temp.check((select people from public.admin_funnel(30) where step = 6) = 1, 'funnel: one opened the app signed in');
select pg_temp.check((select people from public.admin_funnel(30) where step = 7) = 1, 'funnel: one finished setup');
select pg_temp.check((select people from public.admin_funnel(30) where step = 8) = 1, 'funnel: one added to the pantry');
select pg_temp.check((select people from public.admin_funnel(30) where step = 11) = 0, 'funnel: nobody cooked yet');
select pg_temp.check((select people from public.admin_funnel(30) where step = 12) = 1, 'funnel: b signed up two days ago and opened the app today');
select pg_temp.check((select count(*) from public.admin_funnel(30)) = 12, 'funnel has 12 steps');
select pg_temp.check((select people from public.admin_setup_steps(30) where step = 'Your cooking') = 1, 'setup steps counted');
select pg_temp.check((select people from public.admin_setup_steps(30) where step = 'Your pantry') = 0, 'setup steps with nobody show zero');
select pg_temp.check((select views from public.admin_pages(30) where page = 'pantry') = 2, 'page views counted');
select pg_temp.check((select times from public.admin_errors(7) where message like 'TypeError%') = 2, 'one bug from two people is one row');
select pg_temp.check((select people from public.admin_errors(7) where message like 'TypeError%') = 2, 'and counts both people');
select pg_temp.check((select count(*) from public.admin_errors(7)) = 2, 'two distinct errors');
reset role;

-- deleting an account deletes its analytics
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select pg_temp.check(not exists (select 1 from private.app_events where user_id = '00000000-0000-0000-0000-00000000000b')
  and not exists (select 1 from private.user_milestones where user_id = '00000000-0000-0000-0000-00000000000b'), 'account deletion removes its analytics');
rollback;
