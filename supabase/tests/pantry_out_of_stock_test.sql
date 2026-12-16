-- Checks for out-of-stock reminders and brand/store/quality preferences (migration 20261228000001).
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
insert into public.household_members(household_id, user_id) select pg_temp.hh('a'), '00000000-0000-0000-0000-00000000000b';
create temp table ids(k text primary key, v uuid);
grant all on ids to authenticated;
insert into ids values ('a', pg_temp.hh('a')), ('c', pg_temp.hh('c'));

set local role authenticated;
select pg_temp.as_user('a');
create or replace function pg_temp.runout(n text) returns text language sql as $$
  select r.how from public.pantry_runouts r join public.ingredients i on i.id = r.ingredient_id where i.name = n $$;
create or replace function pg_temp.listed(n text) returns text language sql as $$
  select l.for_recipe from public.shopping_items l join public.ingredients i on i.id = l.ingredient_id where i.name = n $$;
grant execute on all functions in schema pg_temp to authenticated;

-- using the last of something keeps it as out of stock
insert into ids select 'milk', public.add_to_pantry((select v from ids where k='a'), 'milk', '1 gallon');
select pg_temp.check(pg_temp.runout('milk') is null, 'milk in the pantry is not out of stock');
select pg_temp.check(public.use_pantry_item((select v from ids where k='milk'), '1/2 gallon') = 'kept', 'partial use keeps milk');
select pg_temp.check(pg_temp.runout('milk') is null, 'partial use is not out of stock');
select pg_temp.check(public.use_pantry_item((select v from ids where k='milk'), null) = 'used', 'milk used up');
select pg_temp.check(pg_temp.runout('milk') = 'used', 'milk is out of stock (used)');
select pg_temp.check(pg_temp.listed('milk') is null, 'non-staple is not put on the list by itself');

-- two of the same: only the last one counts
insert into ids select 'eggs1', public.add_to_pantry((select v from ids where k='a'), 'eggs', '1 dozen');
insert into ids select 'eggs2', public.add_to_pantry((select v from ids where k='a'), 'eggs', '1 dozen');
select public.use_pantry_item((select v from ids where k='eggs1'), null, 'tossed');
select pg_temp.check(pg_temp.runout('eggs') is null, 'eggs still in the pantry');
select public.use_pantry_item((select v from ids where k='eggs2'), null, 'tossed');
select pg_temp.check(pg_temp.runout('eggs') = 'tossed', 'eggs out of stock (tossed)');

-- a staple is restocked automatically and also shows as out of stock
select public.set_staples((select v from ids where k='a'), array['rice']);
insert into ids select 'rice', public.add_to_pantry((select v from ids where k='a'), 'rice', '2 lb');
select pg_temp.check(public.use_pantry_item((select v from ids where k='rice'), null) = 'restocked', 'staple restocked');
select pg_temp.check(pg_temp.runout('rice') = 'used' and pg_temp.listed('rice') = 'staple', 'rice out of stock and on the list');

-- one tap: add chosen, then all; nothing twice
select pg_temp.check(public.add_runouts_to_list((select v from ids where k='a'), array[(select id from public.ingredients where name = 'milk' and household_id is null)]) = 1, 'add milk to list');
select pg_temp.check(pg_temp.listed('milk') = 'ran out', 'milk listed as ran out');
select pg_temp.check(public.add_runouts_to_list((select v from ids where k='a')) = 1, 'add all adds only eggs');
select pg_temp.check(public.add_runouts_to_list((select v from ids where k='a')) = 0, 'add all again adds nothing');

-- buying it clears out of stock
select public.mark_bought((select id from public.shopping_items l where l.ingredient_id = (select id from public.ingredients where name = 'milk' and household_id is null)));
select pg_temp.check(pg_temp.runout('milk') is null, 'bought milk is no longer out of stock');
select public.add_to_pantry((select v from ids where k='a'), 'eggs', '1 dozen');
select pg_temp.check(pg_temp.runout('eggs') is null, 'eggs added by hand clear out of stock');

-- cooking with the last of something
insert into ids select 'onion', public.add_to_pantry((select v from ids where k='a'), 'onion', '1');
delete from public.pantry_items where id = (select v from ids where k='onion');
select pg_temp.check(pg_temp.runout('onion') = 'used', 'deleting the last onion marks it out of stock');

-- dismiss: don't remind me
delete from public.pantry_runouts where ingredient_id = (select id from public.ingredients where name = 'onion' and household_id is null);
select pg_temp.check(pg_temp.runout('onion') is null, 'a member can dismiss a reminder');
select pg_temp.fails($$insert into public.pantry_runouts(household_id, ingredient_id) values ((select v from ids where k='a'), 1)$$, 'members cannot write reminders directly');

-- brand, store and qualities
select public.set_item_pref((select v from ids where k='a'), (select id from public.ingredients where name = 'eggs' and household_id is null), ' Kirkland ', 'Costco', array['Cage free', 'Organic', 'Organic', ' ']);
select pg_temp.check((select brand || '|' || store || '|' || array_to_string(qualities, ',') from public.household_item_prefs) = 'Kirkland|Costco|Cage free,Organic', 'pref saved and tidied');
select public.set_item_pref((select v from ids where k='a'), (select id from public.ingredients where name = 'eggs' and household_id is null), '', null, '{}');
select pg_temp.check((select count(*) from public.household_item_prefs) = 0, 'empty pref is removed');
select public.set_item_pref((select v from ids where k='a'), (select id from public.ingredients where name = 'milk' and household_id is null), null, 'Trader Joe''s', array['Organic']);
select pg_temp.fails($$select public.set_item_pref((select v from ids where k='a'), 1, repeat('x', 61), null, '{}')$$, 'long brand refused');

-- b shares the household; c does not
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.pantry_runouts) >= 1, 'b sees the household reminders');
select pg_temp.check((select count(*) from public.household_item_prefs) = 1, 'b sees the household prefs');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.pantry_runouts) = 0, 'c sees no reminders');
select pg_temp.check((select count(*) from public.household_item_prefs) = 0, 'c sees no prefs');
select pg_temp.fails($$select public.add_runouts_to_list((select v from ids where k='a'))$$, 'c cannot add a''s reminders');
select pg_temp.fails($$select public.set_item_pref((select v from ids where k='a'), 1, 'x', null, '{}')$$, 'c cannot set a''s prefs');
select pg_temp.fails($$insert into public.household_item_prefs(household_id, ingredient_id, brand) values ((select v from ids where k='a'), 1, 'x')$$, 'c cannot insert a''s prefs');

-- guests are refused
select pg_temp.as_user('a', true);
select pg_temp.fails($$select public.add_runouts_to_list((select v from ids where k='a'))$$, 'guest cannot add reminders');
select pg_temp.check((select count(*) from public.pantry_runouts) = 0, 'guest sees no reminders');

-- deleting a household is not blocked by the reminder trigger
reset role;
delete from public.households where id = (select v from ids where k='a');
select pg_temp.check((select count(*) from public.pantry_runouts where household_id = (select v from ids where k='a')) = 0, 'household delete cascades cleanly');
rollback;
