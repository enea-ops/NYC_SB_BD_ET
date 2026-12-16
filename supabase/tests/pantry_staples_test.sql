-- Checks for household staples, partial use and pantry edits (migration 20261217000002).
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

-- staples by catalog name and alias
select pg_temp.check(public.set_staples((select v from ids where k='a'), array['salt', 'flour', 'canned chili']) = 3, 'a marks 3 staples');
select pg_temp.check((select count(*) from public.household_staples) = 3, 'a sees 3 staples');
select pg_temp.check(exists (select 1 from public.household_staples s join public.ingredients i on i.id = s.ingredient_id where i.name = 'chili, canned'), 'alias resolves to the catalog item');

-- restock adds the 3 missing staples to the list, and only once
select pg_temp.check(public.restock_staples((select v from ids where k='a')) = 3, 'restock adds 3');
select pg_temp.check(public.restock_staples((select v from ids where k='a')) = 0, 'restock again adds nothing');
delete from public.shopping_items where household_id = (select v from ids where k='a');

-- partial use keeps the item with the new amount
insert into ids select 'flour', public.add_to_pantry((select v from ids where k='a'), 'flour', '5 lb');
select pg_temp.check(public.use_pantry_item((select v from ids where k='flour'), '2 lb') = 'kept', 'partial use keeps the item');
select pg_temp.check((select quantity from public.pantry_items where id = (select v from ids where k='flour')) = '2 lb', 'amount left is saved');

-- using up a staple puts it back on the list
select pg_temp.check(public.use_pantry_item((select v from ids where k='flour'), null) = 'restocked', 'used-up staple is restocked');
select pg_temp.check(exists (select 1 from public.shopping_items l join public.ingredients i on i.id = l.ingredient_id where i.name = 'flour' and l.for_recipe = 'staple'), 'flour is on the list');

-- a non-staple is just used
insert into ids select 'milk', public.add_to_pantry((select v from ids where k='a'), 'milk', '1 gallon');
select pg_temp.check(public.use_pantry_item((select v from ids where k='milk'), '') = 'used', 'non-staple is used up');

-- editing
insert into ids select 'beans', public.add_to_pantry((select v from ids where k='a'), 'black beans', '2 cans');
select public.update_pantry_item((select v from ids where k='beans'), 'canned black beans', '3 cans');
select pg_temp.check((select i.name || '|' || p.quantity from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id where p.id = (select v from ids where k='beans')) = 'canned black beans|3 cans', 'edit renames and changes amount');

-- b (same household) can see and use them; c cannot
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.household_staples) = 3, 'b sees the household staples');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.household_staples) = 0, 'c sees no staples');
select pg_temp.fails($$select public.use_pantry_item((select v from ids where k='beans'), null)$$, 'c cannot use a''s item');
select pg_temp.fails($$select public.update_pantry_item((select v from ids where k='beans'), 'x', null)$$, 'c cannot edit a''s item');
select pg_temp.fails($$select public.restock_staples((select v from ids where k='a'))$$, 'c cannot restock a''s staples');
select pg_temp.fails($$select public.set_staples((select v from ids where k='a'), array['salt'])$$, 'c cannot set a''s staples');
select pg_temp.fails($$insert into public.household_staples(household_id, ingredient_id) select (select v from ids where k='a'), 1$$, 'c cannot insert a''s staples');

-- guests are refused
select pg_temp.as_user('a', true);
select pg_temp.fails($$select public.use_pantry_item((select v from ids where k='beans'), null)$$, 'guest cannot use items');
select pg_temp.fails($$select public.restock_staples((select v from ids where k='a'))$$, 'guest cannot restock');
select pg_temp.check((select count(*) from public.household_staples) = 0, 'guest sees no staples');

-- freezer guidance is readable
select pg_temp.as_user('a');
select pg_temp.check((select count(*) from public.storage_guides where freezer_keeps is null) = 0, 'every guide has freezer guidance');
select pg_temp.check((select count(*) from public.keep_longer_tips) >= 6, 'keep-longer tips readable');
rollback;
