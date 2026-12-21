-- Checks for money and food saved (migration 20270109000201).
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
create or replace function pg_temp.item(k text) returns public.pantry_items language sql as $$
  select p.* from public.pantry_items p where p.id = (select v from ids where ids.k = item.k) $$;
grant execute on all functions in schema pg_temp to authenticated;

-- the estimate starts the day the item is added
create or replace function pg_temp.s(k text) returns bigint language sql as $$
  select (public.food_savings((select v from ids where ids.k = 'a')) ->> s.k)::bigint $$;
grant execute on all functions in schema pg_temp to authenticated;

-- estimates: typical package price for common foods, aisle average for the rest
insert into ids select 'eggs', public.add_to_pantry((select v from ids where k='a'), 'eggs', '12');
insert into ids select 'beef', public.add_to_pantry((select v from ids where k='a'), 'ground beef', '1 lb');
insert into ids select 'odd', public.add_to_pantry((select v from ids where k='a'), 'grandma''s chili crisp', '1 jar');
select pg_temp.check((select cents from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='eggs')) = 230
  and (select basis from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='eggs')) = 'typical',
  'eggs: typical price for a dozen');
select pg_temp.check((select cents from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='odd')) > 0
  and (select basis from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='odd')) = 'aisle',
  'unknown item: aisle average');

-- nothing used yet
select pg_temp.check(pg_temp.s('used_cents') = 0 and pg_temp.s('tossed_cents') = 0, 'starts at zero');

-- partial use counts its share: 4 of 12 eggs = a third of $2.30
select public.use_pantry_item((select v from ids where k='eggs'), '8', 'used');
select pg_temp.check(pg_temp.s('used_cents') = 77, 'used 4 of 12 eggs: 77 cents');
select pg_temp.check((pg_temp.item('eggs')).value_cents = 153, 'the rest of the eggs is worth $1.53');
select pg_temp.check(pg_temp.s('used_items') = 0, 'a partial use is not a whole item');
-- an amount that isn't a number is left for later
select public.use_pantry_item((select v from ids where k='odd'), 'a little', 'used');
select pg_temp.check(pg_temp.s('used_cents') = 77, 'unparsed amount: nothing counted yet');
-- finishing it counts what was left
select public.use_pantry_item((select v from ids where k='eggs'), null, 'used');
select pg_temp.check(pg_temp.s('used_cents') = 230 and pg_temp.s('used_items') = 1, 'all the eggs: $2.30, one item');

-- a paid price wins, and is remembered for next time
select public.set_pantry_price((select v from ids where k='beef'), 599);
select pg_temp.check((select basis from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='beef')) = 'paid', 'paid price shown');
select pg_temp.fails($$select public.set_pantry_price((select v from ids where k='beef'), -5)$$, 'negative price refused');
-- used from the Use soon shelf: rescued
select public.set_pantry_expiry((select v from ids where k='beef'), 'label', current_date + 1);
reset role;
update public.pantry_items set created_at = now() - interval '2 days' where id = (select v from ids where k='beef');
set local role authenticated;
select public.use_pantry_item((select v from ids where k='beef'), null, 'used');
select pg_temp.check(pg_temp.s('used_cents') = 829 and pg_temp.s('paid_cents') = 599, 'beef at what was paid');
select pg_temp.check(pg_temp.s('rescued_cents') = 599 and pg_temp.s('rescued_items') = 1, 'beef was due tomorrow: rescued');
insert into ids select 'beef2', public.add_to_pantry((select v from ids where k='a'), 'ground beef', '1 lb');
select pg_temp.check((select cents from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='beef2')) = 599
  and (select basis from public.pantry_values((select v from ids where k='a')) where item_id = (select v from ids where k='beef2')) = 'last_paid',
  'next beef is valued at what was paid last time');

-- bought today and due tomorrow: used, but not a rescue
insert into ids select 'fish', public.add_to_pantry((select v from ids where k='a'), 'salmon', '1 lb');
select public.set_pantry_expiry((select v from ids where k='fish'), 'label', current_date + 1);
select public.use_pantry_item((select v from ids where k='fish'), null, 'used');
select pg_temp.check(pg_temp.s('rescued_items') = 1, 'cooked the day it came home: not a rescue');
reset role;
delete from public.pantry_uses where ingredient_id = (select id from public.ingredients where name = 'salmon' and household_id is null);
set local role authenticated;

-- tossed food is counted apart, never as used or rescued
select public.set_pantry_expiry((select v from ids where k='beef2'), 'label', current_date - 1);
select public.use_pantry_item((select v from ids where k='beef2'), null, 'tossed');
select pg_temp.check(pg_temp.s('tossed_cents') = 599 and pg_temp.s('tossed_items') = 1 and pg_temp.s('used_cents') = 829
  and pg_temp.s('rescued_cents') = 599, 'tossed beef: tossed only');

-- cooking a recipe uses things up through the same path
insert into ids select 'oil', public.add_to_pantry((select v from ids where k='a'), 'olive oil', '1 bottle');
select public.use_pantry_item((select v from ids where k='oil'), null);
select pg_temp.check(pg_temp.s('used_cents') = 1729, 'default how is used');

-- last month doesn't count this month
reset role;
update public.pantry_uses set used_at = now() - interval '40 days' where value_cents = 900;
set local role authenticated;
select pg_temp.check(pg_temp.s('used_cents') = 829 and pg_temp.s('all_used_cents') = 1729, 'older uses fall out of this month');

-- receipts carry prices
select public.add_receipt_items((select v from ids where k='a'), 'Aldi', '[{"name":"bananas","quantity":"1 bunch","price_cents":119},{"name":"carrots","quantity":"1 lb"}]'::jsonb);
select pg_temp.check((select p.value_cents from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
  where p.household_id = (select v from ids where k='a') and i.name = 'bananas') = 119, 'receipt price saved');
select pg_temp.check((select p.value_cents from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
  where p.household_id = (select v from ids where k='a') and i.name = 'carrots') is null, 'no price on the receipt: estimate');

-- the log is read-only and private to the household
select pg_temp.fails($$insert into public.pantry_uses(household_id, ingredient_id, how, value_cents) values ((select v from ids where k='a'), 1, 'used', 100000)$$, 'no writing the log directly');
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.pantry_uses) = 5, 'household member sees the log');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.pantry_uses) = 0, 'other household sees none of it');
select pg_temp.fails($$select public.food_savings((select v from ids where k='a'))$$, 'other household gets no totals');
select pg_temp.fails($$select public.set_pantry_price((select v from ids where k='oil'), 100)$$, 'other household cannot price');
select pg_temp.as_user('c', true);
select pg_temp.fails($$select public.food_savings((select v from ids where k='c'))$$, 'guest sessions refused');

rollback;
