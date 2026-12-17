-- Checks for barcode scanning (migration 20261231000001_pantry_barcodes).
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

-- the lookup cache is written by the Edge Function (service role) only
insert into public.barcode_products(barcode, found, name, brand, size, allergens, categories)
  values ('0076808280739', true, 'Spaghetti No. 5', 'Barilla', '16 oz', '{gluten}', '{pastas,spaghetti}');
select pg_temp.fails($$insert into public.barcode_products(barcode, found) values ('12ab', false)$$, 'cache rejects a bad barcode');

set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check((select count(*) from public.barcode_products) = 1, 'signed-in people can read the cache');
select pg_temp.fails($$insert into public.barcode_products(barcode, found) values ('4006381333931', false)$$, 'people cannot write the cache');
select pg_temp.fails($$update public.barcode_products set name = 'x'$$, 'people cannot change the cache');

-- scanning into the pantry
insert into ids select 'pasta', public.add_scanned_item((select v from ids where k='a'), '0076808280739', 'spaghetti', '16 oz',
  'Spaghetti No. 5', 'Barilla', '16 oz', 'Semolina (wheat), durum wheat flour', 'pantry');
select pg_temp.check((select barcode from public.pantry_items where id = (select v from ids where k='pasta')) = '0076808280739', 'pantry item keeps the barcode');
select pg_temp.check((select i.name from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id where p.id = (select v from ids where k='pasta')) = 'spaghetti', 'counts as spaghetti');
select pg_temp.check((select ingredients_text from public.household_barcodes where barcode = '0076808280739') like 'Semolina%', 'ingredients saved with the barcode');
select pg_temp.check((select p.brand from public.household_item_prefs p join public.ingredients i on i.id = p.ingredient_id where i.name = 'spaghetti') = 'Barilla', 'brand saved as the item''s brand');

-- a second scan of the same barcode updates the saved product and keeps what isn't given again
select public.set_item_pref((select v from ids where k='a'), (select id from public.ingredients where name = 'spaghetti' and household_id is null), 'De Cecco', null, '{}');
select public.add_scanned_item((select v from ids where k='a'), '0076808280739', 'spaghetti', null, null, 'Barilla', null, null, 'pantry');
select pg_temp.check((select count(*) from public.household_barcodes) = 1, 'one saved row per barcode');
select pg_temp.check((select ingredients_text from public.household_barcodes where barcode = '0076808280739') like 'Semolina%', 'ingredient list kept on rescan');
select pg_temp.check((select p.brand from public.household_item_prefs p join public.ingredients i on i.id = p.ingredient_id where i.name = 'spaghetti') = 'De Cecco', 'an existing brand choice is not overwritten');

-- scanning onto the market list
select public.add_scanned_item((select v from ids where k='a'), '4006381333931', 'olive oil', null, 'Extra Virgin Olive Oil', null, '500 ml', null, 'list');
select pg_temp.check((select s.for_recipe from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id where i.name = 'olive oil') = 'scanned', 'on the list as scanned');
select pg_temp.check((select product_name from public.household_barcodes where barcode = '4006381333931') = 'Extra Virgin Olive Oil', 'list scan remembered');

-- bad input
select pg_temp.fails($$select public.add_scanned_item((select v from ids where k='a'), '123', 'x')$$, 'too-short barcode refused');
select pg_temp.fails($$select public.add_scanned_item((select v from ids where k='a'), '0076808280739', '  ')$$, 'item name required');
select pg_temp.fails($$select public.add_scanned_item((select v from ids where k='a'), '0076808280739', 'x', null, null, null, null, null, 'fridge')$$, 'only pantry or list');
select pg_temp.fails($$insert into public.household_barcodes(household_id, barcode, ingredient_id) values ((select v from ids where k='a'), '0076808280739', 1)$$, 'no direct inserts');

-- a household member sees it, another household doesn't
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.household_barcodes) = 2, 'household member sees saved barcodes');
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.household_barcodes) = 0, 'other household sees none');
select pg_temp.fails($$select public.add_scanned_item((select v from ids where k='a'), '0076808280739', 'spaghetti')$$, 'cannot add to another household');
delete from public.household_barcodes;
select pg_temp.as_user('a');
select pg_temp.check((select count(*) from public.household_barcodes) = 2, 'other household cannot delete them');

-- guests are refused
select pg_temp.as_user('a', true);
select pg_temp.fails($$select public.add_scanned_item((select v from ids where k='a'), '0076808280739', 'spaghetti')$$, 'guest accounts refused');
select pg_temp.check((select count(*) from public.barcode_products) = 0, 'guests cannot read the cache');
rollback;
