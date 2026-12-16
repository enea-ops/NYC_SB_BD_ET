-- Event sign-up board: kinds, host assignments, claiming and dropping, guest page.
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: h = host, g = in-app guest (follows the host), o = outsider. Email guest "Sam".
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000b1','host@x.test'), ('00000000-0000-0000-0000-0000000000b2','guest@x.test'),
  ('00000000-0000-0000-0000-0000000000b3','out@x.test');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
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
create or replace function pg_temp.item(lbl text) returns uuid language sql as $$
  select (d->>'id')::uuid from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = lbl limit 1 $$;
create or replace function pg_temp.gitem(tok text, lbl text) returns jsonb language sql as $$
  select d from jsonb_array_elements(public.guest_event(tok)->'dishes') d where d->>'label' = lbl limit 1 $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Setup: host, a follower guest, an outsider, and an email guest
select pg_temp.as_user('b2'); insert into public.profiles(handle, display_name) values ('gia', 'Gia Rossi');
select pg_temp.as_user('b3'); insert into public.profiles(handle) values ('otto');
select pg_temp.as_user('b1'); insert into public.profiles(handle, display_name, is_public) values ('hal', 'Hal Host', true);
select pg_temp.as_user('b2'); select public.follow('hal');
select pg_temp.as_user('b1');
with e as (insert into public.events(kind, title, starts_at) values ('party', 'Rooftop party', now() + interval '5 days') returning id)
insert into t select 'event', id::text from e;
select public.invite_to_event((select v::uuid from t where k = 'event'), 'gia');
insert into t select 'sam', token from public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"sam@example.com","name":"Sam"}]');
insert into t select 'samid', (public.event_detail(v::uuid)->'email_guests'->0->>'id') from t where k = 'event';

-- Old-style inserts still work and default to dishes; supplies became things to bring
insert into public.event_dishes(event_id, label, course) select v::uuid, 'Ice and cups', 'supplies' from t where k = 'event';
insert into public.event_dishes(event_id, label) select v::uuid, 'Main dish' from t where k = 'event';
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Main dish","kind":"dish","course":"main"},{"label":"Ice and cups","kind":"item"}]' from t where k = 'event'), 'old-style inserts: dish by default, supplies become things to bring');

-- Host adds every kind of spot
select pg_temp.check((select count(*) from public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'Clean up', p_count => 3)) = 3, 'host adds three cleanup spots at once');
select public.add_board_item(v::uuid, 'item', 'Folding chairs') from t where k = 'event';
select public.add_board_item(v::uuid, 'other', 'Make a playlist', p_note => 'Something mellow') from t where k = 'event';
select public.add_board_item(v::uuid, 'dish', '', 'dessert', p_recipe_id => (select id from public.recipes where household_id is null order by id limit 1)) from t where k = 'event';
select pg_temp.check((select count(*) from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d
                      where d->>'kind' = 'dish' and d->>'course' = 'dessert' and d->>'label' = d->>'recipe_title') = 1, 'dish linked to a library recipe takes its title');
select pg_temp.check((select d->>'course' from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = 'Clean up' limit 1) = 'supplies', 'non-dish spots file under supplies for older apps');
select pg_temp.check((select d->>'note' from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = 'Make a playlist') = 'Something mellow', 'note saved');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'chore', 'x')$q$, 'unknown kind refused');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', '   ')$q$, 'empty label refused');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'Grill', p_count => 2, p_assign_handle => 'gia')$q$, 'cannot assign several spots to one person at once');

-- Host assigns spots to the in-app guest and the email guest
select public.add_board_item(v::uuid, 'task', 'Set up tables', p_assign_handle => '@gia') from t where k = 'event';
select public.add_board_item(v::uuid, 'item', 'Speaker', p_assign_invite => (select v::uuid from t where k = 'samid')) from t where k = 'event';
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'Bouncer', p_assign_handle => 'otto')$q$, 'cannot assign someone who is not invited');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Set up tables","claimed_by":"gia","assigned":true}]' from t where k = 'event'), 'host sees Gia assigned to setup');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Speaker","claimed_by":"Sam","claimed_by_guest":true,"assigned":true}]' from t where k = 'event'), 'host sees Sam assigned the speaker');
select pg_temp.check((select d->>'claimed_invite' from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = 'Speaker') = (select v from t where k = 'samid'), 'host sees which email guest holds it');
select public.assign_board_item(pg_temp.item('Folding chairs'), 'hal');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Folding chairs","mine":true,"assigned":false}]' from t where k = 'event'), 'host taking a spot is a plain claim');

-- The in-app guest: sees the assignment, gets notified, picks a spot up, can't assign
select pg_temp.as_user('b2');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_assigned' and detail = 'Set up tables' and actor_handle = 'hal') = 1, 'guest notified of the assignment');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Set up tables","mine":true,"assigned":true}]' from t where k = 'event'), 'guest sees the spot is theirs');
select pg_temp.check((select d->>'claimed_invite' from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = 'Speaker') is null, 'guest does not see invite ids');
select pg_temp.check(public.claim_dish(pg_temp.item('Clean up')), 'guest picks up a cleanup spot');
select pg_temp.check(not public.claim_dish((select (d->>'id')::uuid from jsonb_array_elements(public.event_detail((select v::uuid from t where k = 'event'))->'dishes') d where d->>'label' = 'Speaker')), 'cannot take a spot that is assigned');
select pg_temp.fails($q$select public.assign_board_item(pg_temp.item('Make a playlist'), 'gia')$q$, 'guest cannot assign');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'Dishes', p_assign_handle => 'hal')$q$, 'guest cannot add with an assignee');
select pg_temp.fails($q$insert into public.event_dishes(event_id, label, kind, claimed_by, assigned_by) select v::uuid, 'Fake', 'task', auth.uid(), '00000000-0000-0000-0000-0000000000b1' from t where k = 'event'$q$, 'guest cannot fake a host assignment');
select pg_temp.fails($q$update public.event_dishes set assigned_by = null$q$, 'no direct updates');
select public.add_board_item(v::uuid, 'other', 'Bring a board game', p_claim => true) from t where k = 'event';
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Bring a board game","mine":true,"can_remove":true}]' from t where k = 'event'), 'guest adds a spot and takes it');
select public.unclaim_dish(pg_temp.item('Set up tables'));
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Set up tables","claimed_by":null,"assigned":false}]' from t where k = 'event'), 'dropping an assigned spot opens it back up');

-- Host hears about claims and drops, by kind
select pg_temp.as_user('b1');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_claimed' and detail = 'Clean up') = 1, 'host notified of a job claim');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_dropped' and detail = 'Set up tables' and actor_handle = 'gia') = 1, 'host notified that an assigned job was dropped');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_assigned') = 0, 'host is not notified of their own assignments');
-- Reassign from one person to another, then open it back up
select public.assign_board_item(pg_temp.item('Make a playlist'), 'gia');
select public.assign_board_item(pg_temp.item('Make a playlist'), null, (select v::uuid from t where k = 'samid'));
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Make a playlist","claimed_by":"Sam","assigned":true}]' from t where k = 'event'), 'host moves a spot to another guest');
select pg_temp.fails($q$select public.assign_board_item(pg_temp.item('Make a playlist'), 'gia', (select v::uuid from t where k = 'samid'))$q$, 'one person per spot');

-- Email guest on the no-account page
select pg_temp.as_user('anon');
select pg_temp.check((select pg_temp.gitem(v, 'Speaker') @> '{"kind":"item","mine":true,"assigned":true,"by":"you"}' from t where k = 'sam'), 'email guest sees the spot the host gave them');
select pg_temp.check((select pg_temp.gitem(v, 'Make a playlist') @> '{"kind":"other","note":"Something mellow","assigned":true}' from t where k = 'sam'), 'email guest sees notes');
select pg_temp.check((select pg_temp.gitem(v, 'Clean up') ->> 'kind' from t where k = 'sam') = 'task', 'email guest sees jobs');
select pg_temp.check(public.guest_claim_dish(v, (select (d->>'id')::uuid from jsonb_array_elements(public.guest_event(v)->'dishes') d where d->>'label' = 'Clean up' and d->>'taken' = 'false' limit 1)), 'email guest picks up a job') from t where k = 'sam';
select public.guest_add_dish(v, 'Wash dishes', p_kind => 'task') from t where k = 'sam';
select pg_temp.check((select pg_temp.gitem(v, 'Wash dishes') @> '{"kind":"task","mine":true}' from t where k = 'sam'), 'email guest adds a job of their own');
select public.guest_add_dish(v, 'Napkins', 'supplies') from t where k = 'sam';
select pg_temp.check((select pg_temp.gitem(v, 'Napkins') ->> 'kind' from t where k = 'sam') = 'item', 'old guest pages adding supplies get a thing to bring');
select public.guest_unclaim_dish(v, (pg_temp.gitem(v, 'Speaker')->>'id')::uuid) from t where k = 'sam';
select pg_temp.check((select pg_temp.gitem(v, 'Speaker') @> '{"taken":false,"assigned":false}' from t where k = 'sam'), 'email guest drops the assigned spot');
select pg_temp.fails($q$select public.assign_board_item(pg_temp.item('Clean up'), 'gia')$q$, 'anon cannot assign');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'x')$q$, 'anon cannot add through the app function');

select pg_temp.as_user('b1');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_claimed' and guest_name = 'Sam') = 2, 'host notified of the email guest''s jobs');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'task_dropped' and guest_name = 'Sam' and detail = 'Speaker') = 1, 'host notified the email guest dropped the speaker');

-- Outsiders see nothing
select pg_temp.as_user('b3');
select pg_temp.fails($q$select public.add_board_item((select v::uuid from t where k = 'event'), 'task', 'Crash it')$q$, 'outsider cannot add');
select pg_temp.fails($q$select public.claim_dish(pg_temp.item('Clean up'))$q$, 'outsider cannot claim');
select pg_temp.check((select count(*) from public.event_dishes) = 0, 'outsider cannot read the board');

-- Market list only gets food and things to bring
select pg_temp.as_user('b2');
select pg_temp.check(public.claim_dish(pg_temp.item('Ice and cups')), 'guest takes the ice');
select pg_temp.check((select count(*) from public.event_dishes where claimed_by = auth.uid() and kind in ('task','other')) >= 1, 'guest also holds a job');
insert into t values ('hh', public.create_household('Gia''s place')::text);
select pg_temp.check(public.event_to_list((select v::uuid from t where k = 'event'), (select v::uuid from t where k = 'hh')) = 1, 'only the ice goes on the market list, not the jobs');
-- Removing a guest opens their spots
select pg_temp.as_user('b1');
select public.remove_guest(v::uuid, 'gia') from t where k = 'event';
select pg_temp.check((select count(*) from public.event_dishes where claimed_by = '00000000-0000-0000-0000-0000000000b2') = 0, 'removed guest''s spots open up');
select pg_temp.check((select count(*) from public.event_dishes where event_id = (select v::uuid from t where k = 'event')) > 0, 'board kept');

rollback;
