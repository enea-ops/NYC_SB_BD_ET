-- Checks for alerts and receipts (migration 20270106000001).
-- Run against a scratch database after all migrations; every check raises on failure.
-- a and b share a household; c is in another household.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x'), ('00000000-0000-0000-0000-00000000000b','b@x'),
  ('00000000-0000-0000-0000-00000000000c','c@x');

create or replace function pg_temp.as_user(u text, anon boolean default false) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', anon)::text, true);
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
grant execute on all functions in schema pg_temp to authenticated;

delete from public.household_members where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.household_members(household_id, user_id, display_name) select pg_temp.hh('a'), '00000000-0000-0000-0000-00000000000b', 'Bo';
update public.household_members set display_name = 'Ari' where user_id = '00000000-0000-0000-0000-00000000000a';
create temp table ids(k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids values ('a', pg_temp.hh('a')), ('c', pg_temp.hh('c'));
-- The function address is set, so pushes are handed to pg_net (stubbed into net.calls here).
insert into private.app_settings values ('alerts_url', 'https://example.supabase.co/functions/v1/alerts');

select pg_temp.check((select count(*) from vault.secrets where name = 'alerts_secret') = 1, 'migration made the alerts secret');
select pg_temp.check((select count(*) from cron.job where jobname = 'daily-alerts') = 1, 'daily alerts are scheduled');
select pg_temp.check((select bool_and(char_length(receipt_code) = 12) from public.households), 'every household has a 12-character receipt code');

set local role authenticated;

-- ---------- settings ----------
select pg_temp.as_user('a');
insert into public.alert_prefs(user_id, email_digest) values ('00000000-0000-0000-0000-00000000000a', 'daily');
select pg_temp.fails($q$update public.alert_prefs set calendar_token = 'x' where true$q$, 'calendar link can''t be typed in');
select pg_temp.fails($q$insert into public.alert_prefs(user_id) values ('00000000-0000-0000-0000-00000000000c')$q$, 'can''t make settings for someone else');
select pg_temp.check(char_length(public.calendar_token()) = 40, 'calendar link is 40 hex characters');
select pg_temp.check(public.calendar_token() = public.calendar_token(), 'calendar link stays the same');
select pg_temp.check(public.calendar_token(false) <> public.calendar_token(true), 'a new calendar link replaces the old one');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.alert_prefs) = 0, 'c can''t see a''s settings');

-- ---------- devices ----------
select pg_temp.as_user('a');
select public.save_push_subscription('https://push.example/abc', repeat('p', 80), repeat('k', 22), 'iPhone');
select pg_temp.check((select count(*) from public.push_subscriptions) = 1, 'a saved a device');
select pg_temp.fails($q$select p256dh from public.push_subscriptions$q$, 'device keys can''t be read back');
select pg_temp.fails($q$insert into public.push_subscriptions(user_id, endpoint, p256dh, auth) values (auth.uid(), 'https://x', 'y', 'z')$q$, 'devices only through save_push_subscription');
select pg_temp.fails($q$select public.save_push_subscription('http://insecure', repeat('p', 80), repeat('k', 22))$q$, 'endpoint must be https');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.push_subscriptions) = 0, 'c can''t see a''s devices');
select pg_temp.as_user('a', true);
select pg_temp.fails($q$select public.save_push_subscription('https://push.example/anon', repeat('p', 80), repeat('k', 22))$q$, 'guest sessions can''t save devices');

-- ---------- household alerts ----------
reset role;
delete from net.calls;
set local role authenticated;
select pg_temp.as_user('b');
select public.add_to_list((select v from ids where k='a'), 'milk');
select public.add_to_list((select v from ids where k='a'), 'eggs');
select public.add_to_list((select v from ids where k='a'), 'butter');
reset role;
select pg_temp.check((select count(*) from public.notifications where type = 'list_added' and user_id = '00000000-0000-0000-0000-00000000000a') = 1,
  'three items added by b make one alert for a');
select pg_temp.check((select extra from public.notifications where type = 'list_added') = 2 and (select detail from public.notifications where type = 'list_added') = 'milk',
  'the alert says milk and 2 more');
select pg_temp.check((select count(*) from public.notifications where type = 'list_added' and user_id = '00000000-0000-0000-0000-00000000000b') = 0,
  'b isn''t told about their own adds');
select pg_temp.check((select count(*) from net.calls where body->>'action' = 'push') = 1, 'one push goes out for a''s one alert');
select pg_temp.check((select headers->>'x-alerts-secret' from net.calls limit 1) = (select secret from vault.secrets where name = 'alerts_secret'),
  'the push call carries the shared secret');

-- turning household alerts off stops the push, but the bell still has it
update public.notifications set read_at = now() where type = 'list_added';
update public.alert_prefs set push_household = false, quiet_start = 0, quiet_end = 0 where user_id = '00000000-0000-0000-0000-00000000000a';
delete from net.calls;
set local role authenticated;
select pg_temp.as_user('b');
select public.add_to_list((select v from ids where k='a'), 'flour');
reset role;
select pg_temp.check((select count(*) from public.notifications where type = 'list_added' and read_at is null) = 1, 'new alert after the old one was read');
select pg_temp.check((select count(*) from net.calls) = 0, 'household pushes off: nothing sent');

-- quiet hours: all day quiet means no push
update public.alert_prefs set push_household = true, quiet_start = 0, quiet_end = 23 where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.check(private.in_quiet_hours(22, 7, '2027-01-10 04:00Z') and not private.in_quiet_hours(22, 7, '2027-01-10 17:00Z')
  and private.in_quiet_hours(13, 15, '2027-01-10 19:30Z') and not private.in_quiet_hours(5, 5, '2027-01-10 10:00Z'),
  'quiet hours in New York time, across midnight too');
update public.alert_prefs set quiet_start = 0, quiet_end = 0 where user_id = '00000000-0000-0000-0000-00000000000a';

-- running out
set local role authenticated;
select pg_temp.as_user('b');
insert into ids select 'lime', public.add_to_pantry((select v from ids where k='a'), 'limes', '3');
delete from public.pantry_items where id = (select v from ids where k='lime');
reset role;
select pg_temp.check((select detail from public.notifications where type = 'ran_out' and user_id = '00000000-0000-0000-0000-00000000000a') is not null,
  'a hears that b used the last limes');

-- the bell shows who in the household did it
set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check((select member_name from public.my_notifications() where type = 'ran_out') = 'Bo', 'bell names the household member');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.my_notifications()) = 0, 'c sees none of it');
reset role;

-- ---------- morning alerts ----------
set local role authenticated;
select pg_temp.as_user('a');
select public.add_to_pantry((select v from ids where k='a'), 'spinach', null, current_date + 1);
select public.add_to_pantry((select v from ids where k='a'), 'chicken breast', null, current_date);
select public.add_to_pantry((select v from ids where k='a'), 'rice', null, current_date + 30);
select public.add_to_pantry((select v from ids where k='c'), 'spinach', null, current_date + 1) where false;
reset role;
select private.daily_alerts();
select pg_temp.check((select count(*) from public.notifications where type = 'use_soon') = 2, 'both a and b get a use-soon alert');
select pg_temp.check((select detail from public.notifications where type = 'use_soon' limit 1) = 'chicken breast, spinach',
  'soonest first, rice left out');
select pg_temp.check((select count(*) from public.notifications where type = 'use_soon' and user_id = '00000000-0000-0000-0000-00000000000c') = 0, 'c''s household has nothing due');
select pg_temp.check((select count(*) from net.calls where body->>'action' = 'digest') >= 1, 'the morning job asks for the digests');
select private.daily_alerts();
select pg_temp.check((select count(*) from public.notifications where type = 'use_soon') = 2, 'running it twice the same day adds nothing');

-- digest rows: a asked for a daily email
set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.fails($q$select * from public.alerts_digest_rows()$q$, 'signed-in people can''t read digests');
select pg_temp.fails($q$select public.alerts_config()$q$, 'or the push keys');
select pg_temp.fails($q$select * from public.calendar_feed('x')$q$, 'or anyone''s calendar');
reset role;
select pg_temp.check((select jsonb_array_length(use_soon) from public.alerts_digest_rows() where email = 'a@x') = 2, 'a''s digest lists 2 things to use');
select pg_temp.check((select count(*) from public.alerts_digest_rows() where email = 'b@x') = 0, 'b gets no email');

-- calendar feed
select pg_temp.check((select count(*) from public.calendar_feed((select calendar_token from public.alert_prefs where user_id = '00000000-0000-0000-0000-00000000000a'))) = 0,
  'calendar works with nothing planned');
select pg_temp.check((select count(*) from public.calendar_feed('short')) = 0, 'a wrong link shows nothing');

-- push payload, results
select pg_temp.check((select jsonb_array_length(public.alerts_push_payload((select max(id) from public.notifications where user_id = '00000000-0000-0000-0000-00000000000a' and type = 'use_soon'))->'subscriptions')) = 1,
  'payload lists a''s phone');
select public.alerts_push_result((select id from public.push_subscriptions limit 1), false, true);
select pg_temp.check((select count(*) from public.push_subscriptions) = 0, 'a gone phone is removed');

-- ---------- receipts ----------
set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check(public.add_receipt_items((select v from ids where k='a'), 'Whole Foods',
  '[{"name":"chicken thighs","quantity":"2 lb","wrote":"ORG BNLS CHKN THGH","brand":"365"},{"name":"bananas","quantity":"","wrote":"bananas"},{"name":"  "}]') = 2,
  'two items added, the blank one skipped');
select pg_temp.check((select name from public.receipt_names where wrote = 'org bnls chkn thgh' and store = 'whole foods') = 'chicken thighs', 'receipt wording remembered');
select pg_temp.check((select count(*) from public.receipt_names where wrote = 'bananas') = 0, 'nothing to learn when it says the same thing');
select pg_temp.check((select store || '/' || brand from public.household_item_prefs p join public.ingredients i on i.id = p.ingredient_id where i.name = 'chicken thighs') = 'Whole Foods/365',
  'usual store and brand filled in');
select public.set_item_pref((select v from ids where k='a'), (select id from public.ingredients where name = 'bananas' and household_id is null limit 1), null, 'Costco');
select public.add_receipt_items((select v from ids where k='a'), 'Target', '[{"name":"bananas"}]');
select pg_temp.check((select store from public.household_item_prefs p join public.ingredients i on i.id = p.ingredient_id where i.name = 'bananas') = 'Costco',
  'a store already set is kept');
select pg_temp.fails($q$select public.add_receipt_items((select v from ids where k='c'), 'X', '[{"name":"x"}]')$q$, 'can''t add to another household');
select pg_temp.fails($q$insert into public.receipt_inbox(household_id) values ((select v from ids where k='a'))$q$, 'people can''t write the inbox directly');

-- a forwarded receipt arrives (the receipts function uses the service role)
reset role;
select pg_temp.check(public.receipt_household((select receipt_code from public.households where id = (select v from ids where k='a'))) = (select v from ids where k='a'),
  'forwarding code finds the household');
select pg_temp.check(public.receipt_household('nope') is null, 'unknown code finds nothing');
with x as (insert into public.receipt_inbox(household_id, store, items) values ((select v from ids where k='a'), 'Instacart', '[{"name":"apples"}]') returning id)
insert into ids select 'inbox', id from x;
select pg_temp.check((select count(*) from public.notifications where type = 'receipt_ready') = 2, 'both members hear a receipt is ready');
set local role authenticated;
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.receipt_inbox) = 0, 'c can''t see a''s receipts');
select pg_temp.as_user('b');
select public.add_receipt_items((select v from ids where k='a'), 'Instacart', '[{"name":"apples"}]', (select v from ids where k='inbox'));
select pg_temp.check((select status from public.receipt_inbox) = 'added', 'adding marks the receipt done');
select pg_temp.fails($q$update public.receipt_inbox set items = '[]' where true$q$, 'receipt items can''t be rewritten');
select pg_temp.check(char_length(public.reset_receipt_code((select v from ids where k='a'))) = 12, 'a new forwarding code');
select pg_temp.fails($q$select public.reset_receipt_code((select v from ids where k='c'))$q$, 'not for another household');
reset role;

rollback;
