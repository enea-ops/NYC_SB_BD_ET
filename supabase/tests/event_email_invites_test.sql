-- Email invites and the no-account guest page. Run against a scratch database after all
-- migrations; every check raises on failure. Users: h = host, f = h's follower,
-- s = stranger who signs up from an invite link, x = someone else who gets a forwarded link.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-0000000000e1','host@x.test'), ('00000000-0000-0000-0000-0000000000e2','fol@x.test'),
  ('00000000-0000-0000-0000-0000000000e3','sam@x.test'),  ('00000000-0000-0000-0000-0000000000e4','other@x.test');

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
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Host makes a potluck (insert ... returning, like the app) and invites by email
select pg_temp.as_user('e1');
insert into public.profiles(handle, display_name, is_public) values ('hana', 'Hana Lee', true);
with e as (insert into public.events(kind, title, starts_at, details) values ('potluck', 'Winter potluck', now() + interval '3 days', 'Buzz 4R') returning id)
insert into t select 'event', id::text from e;
insert into public.event_dishes(event_id, label, course) select v::uuid, l, c from t, (values ('Main dish','main'),('Salad','salad'),('Dessert','dessert')) d(l,c) where k = 'event';
insert into t select 'dish:' || label, id::text from public.event_dishes;
insert into t select case email when 'sam@example.com' then 'sam' else 'jo' end, token
  from public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":" Sam@Example.com ","name":"Sam Ortiz"},{"email":"jo@example.com"}]');
select pg_temp.check((select count(*) from t where k in ('sam','jo') and char_length(v) = 64) = 2, 'two invites with 64-char tokens, email normalized');
select pg_temp.check((select count(*) from public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"sam@example.com"}]')) = 1, 'inviting the same email again reuses the invite');
select pg_temp.fails($q$select public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"not an email"}]')$q$, 'bad email refused');
select pg_temp.check((select jsonb_array_length(public.event_detail((select v::uuid from t where k = 'event'))->'email_guests')) = 2, 'host sees both email guests');
select pg_temp.check((select public.event_detail((select v::uuid from t where k = 'event'))->'email_guests'->0->>'email') is not null, 'host sees addresses and links');
select pg_temp.check((select count(*) from public.my_events() where open_dishes = 3) = 1, 'my_events counts open dishes');

-- Nobody reads the invite table directly
select pg_temp.fails('select * from public.event_invites', 'host cannot select event_invites directly');
select pg_temp.as_user('anon');
select pg_temp.fails('select * from public.event_invites', 'anon cannot select event_invites');
select pg_temp.fails('select * from public.events', 'anon cannot read events table');
select pg_temp.fails($q$select public.event_detail((select v::uuid from t where k = 'event'))$q$, 'anon cannot call event_detail');
select pg_temp.fails($q$select public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"a@b.co"}]')$q$, 'anon cannot invite');

-- Guest page without an account
select pg_temp.check(public.guest_event('0000000000000000000000000000000000000000000000000000000000000000') is null, 'unknown token shows nothing');
select pg_temp.check(public.guest_event('short') is null, 'malformed token shows nothing');
select pg_temp.check((select public.guest_event(v)->>'title' from t where k = 'sam') = 'Winter potluck', 'link holder sees the event');
select pg_temp.check((select public.guest_event(v)->>'details' from t where k = 'sam') = 'Buzz 4R', 'link holder sees details');
select pg_temp.check((select public.guest_event(v)::text not like '%@example.com%' from t where k = 'sam'), 'guest page never shows email addresses');
select pg_temp.check((select public.guest_event(v)->'me'->>'suggested_name' from t where k = 'jo') = 'jo', 'unnamed guest gets the email local part as a suggestion');
select public.guest_rsvp(v, 'going', 'Sam') from t where k = 'sam';
select pg_temp.check((select public.guest_event(v)->'me'->>'rsvp' from t where k = 'sam') = 'going', 'guest RSVPs going');
select pg_temp.fails($q$select public.guest_rsvp((select v from t where k = 'sam'), 'invited')$q$, 'guest cannot set rsvp back to invited');
select pg_temp.check(public.guest_claim_dish((select v from t where k = 'sam'), (select v::uuid from t where k = 'dish:Salad')), 'guest claims a dish');
select pg_temp.check(not public.guest_claim_dish((select v from t where k = 'jo'), (select v::uuid from t where k = 'dish:Salad')), 'second guest cannot take a claimed dish');
select public.guest_add_dish(v, 'Sparkling cider', 'drink') from t where k = 'jo';
select pg_temp.check((select count(*) from jsonb_array_elements(public.guest_event((select v from t where k = 'jo'))->'dishes') d where d->>'mine' = 'true') = 1, 'guest adds their own dish, claimed by them');
select pg_temp.check((select d->>'by' from jsonb_array_elements(public.guest_event((select v from t where k = 'jo'))->'dishes') d where d->>'label' = 'Salad') = 'Sam', 'other guests see first names on the sheet');
select pg_temp.check((select public.guest_event(v)->>'going' from t where k = 'sam') = '2', 'going count includes host and email guest');
select public.guest_unclaim_dish(s.v, (d->>'id')::uuid) from t s, t j, jsonb_array_elements(public.guest_event(j.v)->'dishes') d
 where s.k = 'sam' and j.k = 'jo' and d->>'label' = 'Sparkling cider';
select pg_temp.check((select d->>'taken' from jsonb_array_elements(public.guest_event((select v from t where k = 'jo'))->'dishes') d where d->>'label' = 'Sparkling cider') = 'true', 'a guest cannot drop someone else''s dish');
select pg_temp.fails('select id from public.event_dishes', 'anon cannot read event_dishes directly');

-- Host sees guest activity
select pg_temp.as_user('e1');
select pg_temp.check((select count(*) from public.my_notifications() where guest_name = 'Sam' and type in ('rsvp','dish_claimed')) = 2, 'host notified with the guest''s name');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Salad","claimed_by":"Sam","claimed_by_guest":true}]' from t where k = 'event'), 'host sees Sam claimed the salad');
select pg_temp.check((select count(*) from public.my_events() where going = 1 and open_dishes = 2) = 1, 'my_events counts email guests going and their claims');
select pg_temp.check(not public.claim_dish((select v::uuid from t where k = 'dish:Salad')), 'in-app claim cannot take a guest''s dish');
select pg_temp.fails($q$insert into public.event_dishes(event_id, label, claimed_invite) select v::uuid, 'Fake', (select (public.event_detail(v::uuid)->'email_guests'->0->>'id')::uuid) from t where k = 'event'$q$, 'in-app insert cannot fake a guest claim');
select pg_temp.check(public.mark_invites_emailed(array(select (x->>'id')::uuid from t, jsonb_array_elements(public.event_detail(v::uuid)->'email_guests') x where k = 'event')) = 2, 'host marks invites emailed');
select pg_temp.check((select count(*) from public.invite_email_payload(array(select (x->>'id')::uuid from t, jsonb_array_elements(public.event_detail(v::uuid)->'email_guests') x where k = 'event'))) = 2, 'host gets email payload for own invites');

-- A follower can't use the host-only functions or see addresses
select pg_temp.as_user('e2');
insert into public.profiles(handle) values ('fred');
select public.follow('hana');
select pg_temp.as_user('e1');
select public.invite_to_event((select v::uuid from t where k = 'event'), 'fred');
select pg_temp.as_user('e2');
select pg_temp.check((select public.event_detail(v::uuid)->'email_guests'->0->>'email' from t where k = 'event') is null, 'in-app guest does not see email addresses');
select pg_temp.check((select public.event_detail(v::uuid)->'email_guests'->0->>'token' from t where k = 'event') is null, 'in-app guest does not see invite links');
select pg_temp.check((select public.event_detail(v::uuid)->'email_guests'->0->>'name' from t where k = 'event') is not null, 'in-app guest sees email guest names');
select pg_temp.fails($q$select public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"a@b.co"}]')$q$, 'guest cannot invite by email');
select pg_temp.check((select count(*) from public.invite_email_payload(array(select (x->>'id')::uuid from t, jsonb_array_elements(public.event_detail(v::uuid)->'email_guests') x where k = 'event'))) = 0, 'guest gets no email payload');
select pg_temp.check(public.mark_invites_emailed(array(select (x->>'id')::uuid from t, jsonb_array_elements(public.event_detail(v::uuid)->'email_guests') x where k = 'event')) = 0, 'guest cannot mark invites');
select pg_temp.fails($q$select public.remove_email_invite((select (public.event_detail(v::uuid)->'email_guests'->0->>'id')::uuid from t where k = 'event'))$q$, 'guest cannot remove an email invite');

-- Sam signs up from the link: RSVP and dish carry over
select pg_temp.as_user('e3');
select pg_temp.fails($q$select public.accept_event_invite((select v from t where k = 'sam'))$q$, 'accept needs a profile first');
insert into public.profiles(handle, display_name) values ('samo', 'Sam Ortiz');
select pg_temp.check(public.accept_event_invite((select v from t where k = 'sam')) = (select v::uuid from t where k = 'event'), 'accept returns the event');
select pg_temp.check((select rsvp from public.event_guests where user_id = '00000000-0000-0000-0000-0000000000e3') = 'going', 'RSVP carried over');
select pg_temp.check((select public.event_detail(v::uuid)->'dishes' @> '[{"label":"Salad","claimed_by":"samo","mine":true}]' from t where k = 'event'), 'dish claim carried over to the account');
select pg_temp.check((select count(*) from public.my_events()) = 1, 'event is in Sam''s events');
select pg_temp.check(public.accept_event_invite((select v from t where k = 'sam')) is not null, 'accepting twice is harmless');
select pg_temp.as_user('anon');
select pg_temp.fails($q$select public.guest_rsvp((select v from t where k = 'sam'), 'declined')$q$, 'used link cannot act as a guest anymore');
select pg_temp.check((select public.guest_event(v)->'me'->>'joined' from t where k = 'sam') = 'true', 'used link says it joined');

-- A forwarded, already-used link can't be taken over by another account
select pg_temp.as_user('e4');
insert into public.profiles(handle) values ('oscar');
select pg_temp.fails($q$select public.accept_event_invite((select v from t where k = 'sam'))$q$, 'used link refused for a different account');
select pg_temp.check((select count(*) from public.my_events()) = 0, 'other account did not join');

-- Host removes Jo: their dish opens up, the link stops working
select pg_temp.as_user('e1');
select pg_temp.check((select public.event_detail(v::uuid)->'email_guests' @> '[{"name":"jo"}]' from t where k = 'event'), 'joined guest leaves the email list');
select public.remove_email_invite((x->>'id')::uuid) from t, jsonb_array_elements(public.event_detail(v::uuid)->'email_guests') x where k = 'event' and x->>'name' = 'jo';
select pg_temp.check((select claimed_invite is null and claimed_by is null from public.event_dishes where label = 'Sparkling cider'), 'removed guest''s dish opens up');
select pg_temp.as_user('anon');
select pg_temp.check((select public.guest_event(v) from t where k = 'jo') is null, 'removed guest''s link stops working');

-- Past events are read-only for link holders
select pg_temp.as_user('e1');
insert into t select 'new', token from public.invite_by_email((select v::uuid from t where k = 'event'), '[{"email":"late@example.com"}]');
reset role;
update public.events set starts_at = now() - interval '2 days';
select pg_temp.as_user('anon');
select pg_temp.fails($q$select public.guest_rsvp((select v from t where k = 'new'), 'going')$q$, 'cannot RSVP after the event');

rollback;
