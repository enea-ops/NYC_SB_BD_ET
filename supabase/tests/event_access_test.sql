-- Who can join an event from its public page: open, approval, invite only, guest limit + waitlist.
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: a1 = host, a2 = vic, a3 = wes, a4 = blocked, a5 = signed in without a profile.
begin;
insert into auth.users(id, email) select ('00000000-0000-0000-0000-0000000000a' || n)::uuid, 'u' || n || '@x.test' from generate_series(1,5) n;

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
create or replace function pg_temp.fails(q text, what text, msg text default '') returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if position(msg in sqlerrm) = 0 then raise exception 'FAILED: % (wrong error: %)', what, sqlerrm; end if;
    raise notice 'ok: % (%)', what, sqlerrm; return; end;
  raise exception 'FAILED: % (no error)', what;
end $$;
create temp table t (k text primary key, v text);
grant all on t to anon, authenticated;
create or replace function pg_temp.v(key text) returns text language sql as $$ select v from t where k = key $$;
create or replace function pg_temp.ev() returns uuid language sql as $$ select v::uuid from t where k = 'ev' $$;
-- the host's view of one request, by name
create or replace function pg_temp.req(n text) returns jsonb language sql as $$
  select x from jsonb_array_elements(public.event_detail(pg_temp.ev())->'requests') x where x->>'name' = n $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

select pg_temp.as_user('a2'); insert into public.profiles(handle, display_name) values ('vic', 'Vic');
select pg_temp.as_user('a3'); insert into public.profiles(handle, display_name) values ('wes', 'Wes');
select pg_temp.as_user('a4'); insert into public.profiles(handle) values ('ozzie');
select pg_temp.as_user('a1'); insert into public.profiles(handle, display_name) values ('ana', 'Ana Ruiz');
select public.block_user('ozzie');
with e as (insert into public.events(kind, title, starts_at, details) values ('potluck', 'Stoop potluck', now() + interval '4 days', 'Door code 4471') returning id)
insert into t select 'ev', id::text from e;
insert into t select 'link', public.make_public_link('event', null, pg_temp.ev())->>'token';

-- Invite only is the default
select pg_temp.check(public.event_detail(pg_temp.ev())->>'access' = 'invite', 'new events are invite only');
select pg_temp.as_user('anon');
select pg_temp.check(public.public_page(pg_temp.v('link'))->>'access' = 'invite', 'the page says it is invite only');
select pg_temp.fails($q$select public.join_public_event(pg_temp.v('link'), 'Sam', 'sam@x.test')$q$, 'nobody joins an invite-only event from the page', 'invite only');
select pg_temp.as_user('a2');
select pg_temp.fails($q$select public.save_public_link(pg_temp.v('link'))$q$, 'nor with an account', 'invite only');

-- Settings: host only, checked
select pg_temp.fails($q$select public.set_event_access(pg_temp.ev(), 'open')$q$, 'a stranger cannot change who can join', 'Only the host');
select pg_temp.as_user('anon');
select pg_temp.fails($q$select public.set_event_access(pg_temp.ev(), 'open')$q$, 'nor anon', 'permission denied');
select pg_temp.fails($q$select * from public.event_requests$q$, 'anon cannot read requests', 'permission denied');
select pg_temp.as_user('a1');
select pg_temp.fails($q$select * from public.event_requests$q$, 'requests are not readable directly', 'permission denied');
select pg_temp.fails($q$select public.set_event_access(pg_temp.ev(), 'everyone')$q$, 'unknown access refused', 'Pick who');
select pg_temp.fails($q$select public.set_event_access(pg_temp.ev(), 'open', 0)$q$, 'limit of 0 refused', 'limit');
select public.set_event_access(pg_temp.ev(), 'approval', null, '  Any allergies?  ', false);

-- Approval, without an account
select pg_temp.as_user('anon');
select pg_temp.check((select p->>'question' = 'Any allergies?' and p->>'going' is null and (p->>'full')::boolean = false from public.public_page(pg_temp.v('link')) p),
  'page has the question, and no count when the host hides it');
select pg_temp.fails($q$select public.join_public_event(pg_temp.v('link'), ' ', 'sam@x.test')$q$, 'a name is needed', 'name');
select pg_temp.fails($q$select public.join_public_event(pg_temp.v('link'), 'Sam', 'nope')$q$, 'a real email is needed', 'email');
select pg_temp.fails($q$select public.join_public_event('000000000000000000000000', 'Sam', 'sam@x.test')$q$, 'an unknown link does nothing', 'shared');
insert into t select 'sam', j->>'token' from public.join_public_event(pg_temp.v('link'), 'Sam', ' Sam@X.test ', 'Peanuts') j where j->>'status' = 'requested';
select pg_temp.check(pg_temp.v('sam') ~ '^[0-9a-f]{64}$', 'asking gives a private page');
select pg_temp.fails($q$select public.join_public_event(pg_temp.v('link'), 'Sam', 'SAM@x.test')$q$, 'the same email cannot ask twice, and no link is given out', 'already');
select pg_temp.check(public.guest_event(pg_temp.v('sam')) is null, 'not in yet: the guest page shows nothing');
select pg_temp.fails($q$select public.guest_rsvp(pg_temp.v('sam'), 'going')$q$, 'not in yet: cannot answer');
select pg_temp.check((select s->>'status' = 'requested' and s::text not like '%4471%' and s::text not like '%"ana"%' from public.join_request_status(pg_temp.v('sam')) s),
  'their page says waiting, without the details or a handle');
insert into t select 'tia', public.join_public_event(pg_temp.v('link'), 'Tia', 'tia@x.test')->>'token';

-- Approval, with an account
select pg_temp.as_user('a5');
select pg_temp.fails($q$select public.save_public_link(pg_temp.v('link'))$q$, 'joining with an account needs a profile', 'profile');
select pg_temp.as_user('a4');
select pg_temp.fails($q$select public.save_public_link(pg_temp.v('link'))$q$, 'a blocked person cannot ask', 'shared');
select pg_temp.as_user('a2');
select pg_temp.check(public.save_public_link(pg_temp.v('link'), null, 'Vegan')->>'status' = 'requested', 'asking with an account');
select pg_temp.check(public.save_public_link(pg_temp.v('link'))->>'status' = 'requested', 'asking twice changes nothing');
select pg_temp.fails($q$select public.event_detail(pg_temp.ev())$q$, 'waiting: cannot open the event', 'not found');
select pg_temp.check((select count(*) from public.events) = 0 and (select count(*) from public.event_guests) = 0
  and (select count(*) from public.my_events()) = 0, 'waiting: no event, guest list or calendar entry');
select pg_temp.check((select status = 'requested' and title = 'Stoop potluck' from public.my_join_requests()), 'their waiting list shows it');
select pg_temp.check(public.public_page(pg_temp.v('link'))->>'mine' = 'requested', 'the page knows they asked');
select pg_temp.fails($q$select public.answer_join_requests(array[gen_random_uuid()], true)$q$, 'nobody else can answer requests', 'not found');

-- The host answers
select pg_temp.as_user('a1');
select pg_temp.check(pg_temp.req('Vic')->>'answer' = 'Vegan' and pg_temp.req('Sam')->>'email' = 'sam@x.test', 'host sees who asked, with answers');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'join_request') = 3, 'host hears about each request once');
insert into t select 'rid_sam', pg_temp.req('Sam')->>'id';
select pg_temp.as_user('a2');
select pg_temp.fails($q$select public.answer_join_requests(array[pg_temp.v('rid_sam')::uuid], true)$q$, 'a stranger cannot approve a real request', 'not found');
select pg_temp.as_user('a1');
select pg_temp.check((select count(*) from public.answer_join_requests(array[(pg_temp.req('Sam')->>'id')::uuid, (pg_temp.req('Vic')->>'id')::uuid], true)) = 1,
  'approving two gives one email invite to send');
select pg_temp.check((select bool_and(asked) from public.invite_email_payload(array[(pg_temp.req('Sam')->>'invite_id')::uuid])), 'the email knows they asked');
select public.answer_join_requests(array[(pg_temp.req('Tia')->>'id')::uuid], false);
select pg_temp.as_user('anon');
select pg_temp.check((select g->>'details' = 'Door code 4471' and g->'me'->>'rsvp' = 'going' from public.guest_event(pg_temp.v('sam')) g), 'approved: the same link opens the event');
select pg_temp.check(public.guest_event(pg_temp.v('tia')) is null and public.join_request_status(pg_temp.v('tia'))->>'status' = 'declined', 'declined: told so, sees nothing');
select pg_temp.as_user('a2');
select pg_temp.check(public.event_detail(pg_temp.ev())->>'details' = 'Door code 4471', 'approved with an account: the event opens');
select pg_temp.check(not (public.event_detail(pg_temp.ev()) ? 'requests'), 'guests never see requests');
select pg_temp.check((select count(*) filter (where type = 'join_approved') = 1 and count(*) filter (where type = 'invite') = 0 from public.my_notifications()), 'told once that they are in');

-- Removed means removed, until the host lets them back
select pg_temp.as_user('a1');
select public.set_event_access(pg_temp.ev(), 'open', 2);
select public.remove_guest(pg_temp.ev(), 'vic');
select public.remove_email_invite((pg_temp.req('Sam')->>'invite_id')::uuid);
select pg_temp.as_user('a2');
select pg_temp.check(public.save_public_link(pg_temp.v('link'))->>'status' = 'declined', 'a removed guest cannot walk back into an open event');
select pg_temp.as_user('anon');
select pg_temp.check(public.guest_event(pg_temp.v('sam')) is null and public.join_request_status(pg_temp.v('sam'))->>'status' = 'declined', 'nor a removed email guest');
select pg_temp.as_user('a1');
select public.answer_join_requests(array[(pg_temp.req('Sam')->>'id')::uuid], true);
select pg_temp.as_user('anon');
select pg_temp.check(public.guest_event(pg_temp.v('sam')) is not null, 'let back in: the link works again');

-- Open, with a limit of 2 (Sam is one)
select pg_temp.check((public.public_page(pg_temp.v('link'))->>'spots_left')::int = 1, 'page says one place left');
select pg_temp.as_user('a3');
select pg_temp.check(public.save_public_link(pg_temp.v('link'))->>'status' = 'in', 'open: in right away');
select pg_temp.check((select my_rsvp = 'going' from public.my_events()), 'and counted as going');
select pg_temp.as_user('anon');
select pg_temp.check((public.public_page(pg_temp.v('link'))->>'full')::boolean, 'now it is full');
insert into t select 'uma', j->>'token' from public.join_public_event(pg_temp.v('link'), 'Uma', 'uma@x.test') j where j->>'status' = 'waitlist';
select pg_temp.check(public.join_request_status(pg_temp.v('uma'))->>'status' = 'waitlist', 'full: the next person is on the waitlist');
select pg_temp.as_user('a1');
select pg_temp.check((select count(*) from public.my_notifications() where type = 'join_waitlist' and guest_name = 'Uma') = 1, 'host hears about the waitlist');
select public.answer_join_requests(array[(pg_temp.req('Uma')->>'id')::uuid], true);
select pg_temp.check((select count(*) from jsonb_array_elements(public.event_detail(pg_temp.ev())->'email_guests')) = 2, 'the host can go past the limit');
select public.set_event_access(pg_temp.ev(), 'open', null);
select pg_temp.as_user('anon');
insert into t select 'xi', j->>'token' from public.join_public_event(pg_temp.v('link'), 'Xi', 'xi@x.test') j where j->>'status' = 'in';
select pg_temp.check(public.guest_event(pg_temp.v('xi'))->'me'->>'rsvp' = 'going', 'open without an account: straight to the event page');

-- Taking a request back
select pg_temp.as_user('a1'); select public.set_event_access(pg_temp.ev(), 'approval');
select pg_temp.as_user('anon');
insert into t select 'yan', public.join_public_event(pg_temp.v('link'), 'Yan', 'yan@x.test')->>'token';
select pg_temp.fails($q$select public.cancel_join_request(pg_temp.v('sam'))$q$, 'someone already in has nothing to take back', 'no open request');
select public.cancel_join_request(pg_temp.v('yan'));
select pg_temp.check(public.join_request_status(pg_temp.v('yan')) is null, 'a request can be taken back');
select pg_temp.fails($q$select public.cancel_join_request()$q$, 'anon cannot take back by event', 'no open request');
select pg_temp.as_user('a1');
select pg_temp.check((select count(*) from public.my_notifications() where guest_name = 'Yan') = 0, 'and its alert is gone');

-- The host invites someone they had turned away
delete from public.event_guests where user_id = '00000000-0000-0000-0000-0000000000a2';
select pg_temp.as_user('a2'); select public.follow('ana');
select pg_temp.as_user('a1');
select public.respond_follow('vic', true);
select public.invite_to_event(pg_temp.ev(), 'vic');
select pg_temp.check(pg_temp.req('Vic')->>'status' = 'approved', 'inviting settles an old no');

-- Both invited and asking with one address
select pg_temp.as_user('anon');
insert into t select 'zed', public.join_public_event(pg_temp.v('link'), 'Zed', 'zed@x.test')->>'token';
select pg_temp.as_user('a1');
select public.invite_by_email(pg_temp.ev(), '[{"email":"zed@x.test"}]');
select public.answer_join_requests(array[(pg_temp.req('Zed')->>'id')::uuid], true);
select pg_temp.as_user('anon');
select pg_temp.check(public.guest_event(pg_temp.v('zed')) is not null, 'invited and approved with one address: both links work');

-- A stopped link stops new people, not the ones already in
select pg_temp.as_user('a1'); select public.stop_public_link(pg_temp.v('link'));
select pg_temp.as_user('anon');
select pg_temp.fails($q$select public.join_public_event(pg_temp.v('link'), 'Late', 'late@x.test')$q$, 'a stopped link takes nobody new', 'shared');
select pg_temp.check(public.guest_event(pg_temp.v('sam')) is not null, 'people already in keep their page');
rollback;
