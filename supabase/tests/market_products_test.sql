-- Checks for the Trader Joe's product finder and batch 8 shortcut meals. Run against a scratch database after
-- all migrations; every check raises on failure. Users: b = a member, c = another household.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000b','b@x'), ('00000000-0000-0000-0000-00000000000c','c@x');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', false)::text, true);
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------------------------------------------------------------- seeded data
select pg_temp.check((select count(*) >= 100 from public.market_products where market = 'trader_joes'), 'Trader Joe''s products are seeded');
select pg_temp.check(not exists (select 1 from public.market_products mp join public.ingredients i on i.id = mp.ingredient_id where i.household_id is not null),
  'products point at catalog items only');
select pg_temp.check((select count(*) >= 55 from public.recipe_hacks), 'batch 8 adds shortcut meals');
select pg_temp.check(not exists (select 1 from private.library_issues()), 'no library data-quality issues');
select pg_temp.check((select 'trader_joes' = any(h.markets) and h.market_tips ? 'trader_joes' from public.recipe_hacks h
    join public.recipes r on r.id = h.recipe_id where r.household_id is null and r.title = 'Meatball Sub Bake'), 'existing meal gained a Trader Joe''s tip');
select pg_temp.check((select i.name from public.ingredient_aliases a join public.ingredients i on i.id = a.ingredient_id where a.alias = 'mandarin orange chicken') = 'frozen orange chicken',
  'typing a product name finds the generic item');

-- stores: a meal shows under a store only if that store carries its store-bought items
select pg_temp.check(not exists (select 1 from public.recipe_hacks where 'rotisserie chicken' = any(store_items)
    and (markets && array['trader_joes', 'aldi'])), 'no rotisserie chicken meals under Trader Joe''s or Aldi');
select pg_temp.check((select h.markets from public.recipe_hacks h join public.recipes r on r.id = h.recipe_id
    where r.household_id is null and r.title = 'Oven-Ready Chicken Parmesan with Garlic Spaghetti') = array['wegmans'],
  'Gold Pan style chicken parmesan is Wegmans only');
select pg_temp.check((select 'costco' = any(h.markets) from public.recipe_hacks h join public.recipes r on r.id = h.recipe_id
    where r.household_id is null and r.title = 'Rotisserie Chicken Street Tacos'), 'Costco has rotisserie chicken');
select pg_temp.check(not exists (select 1 from public.recipe_hacks h where exists (select 1 from jsonb_object_keys(h.market_tips) k where not k = any(h.markets))),
  'no where-to-look tips for stores a meal is not listed under');

set local role authenticated;
create temp table ids(k text primary key, v bigint);
create temp table hh(v uuid);
grant all on ids, hh to authenticated;

-- ---------------------------------------------------------------- reading and writing as a member
select pg_temp.as_user('b');
select pg_temp.check((select count(*) >= 100 from public.market_products), 'members can read the product finder');
select pg_temp.check(pg_temp.fails($q$insert into public.market_products(market, product_name, ingredient_id, section) select 'trader_joes', 'Fake', id, 'frozen' from public.ingredients limit 1$q$),
  'nobody writes products directly');
select pg_temp.check(pg_temp.fails($q$update public.market_products set note = 'x'$q$) or not exists (select 1 from public.market_products where note = 'x'),
  'nobody edits products');

insert into ids values ('dumplings', (select id from public.market_products where product_name = 'Steamed Pork & Ginger Soup Dumplings'));
select pg_temp.check(public.add_market_product_to_list(public.my_household(), (select v from ids where k = 'dumplings')) = 1, 'adds a product to the list');
select pg_temp.check((select s.for_recipe from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id
    where s.household_id = public.my_household() and i.name = 'frozen soup dumplings') = 'Trader Joe''s: Steamed Pork & Ginger Soup Dumplings',
  'list item is the generic item, noting the product');
select pg_temp.check(public.add_market_product_to_list(public.my_household(), (select id from public.market_products where product_name = 'Steamed Chicken Soup Dumplings')) = 0,
  'a second product for the same item is not a duplicate');
select pg_temp.check(pg_temp.fails($q$select public.add_market_product_to_list(public.my_household(), -1)$q$), 'unknown product refused');

insert into hh select public.my_household();
select pg_temp.check(public.add_hack_items_to_list(public.my_household(),
    (select id from public.recipes where household_id is null and title = 'Shawarma Chicken Platters')) = 3, 'new meals add their store items');

-- another household can't add to b's list
select pg_temp.as_user('c');
select pg_temp.check(pg_temp.fails($q$select public.add_market_product_to_list(
    (select v from hh), (select v from ids where k = 'dumplings'))$q$),
  'cannot add to another household''s list');
rollback;
