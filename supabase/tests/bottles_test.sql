-- Checks for the bottle directory and tracker (migration 20270105000001_bottles).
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

-- directory rows come from seed migrations (as the owner)
insert into public.bottle_producers(name, family, country, region, wikidata_id, source_id)
  values ('Example Creek Distillery', 'spirit', 'United States', 'Kentucky', 'Q1', 'wikidata'),
         ('Example Hill Winery', 'wine', 'United States', 'Finger Lakes', 'Q2', 'wikidata');
insert into public.bottle_products(producer_id, name, kind, size_ml, proof, barcode, source_id, source_ref)
  values ((select id from public.bottle_producers where name = 'Example Creek Distillery'), 'Example Creek Small Batch Bourbon', 'bourbon', 750, 90, '0012345678905', 'iowa-abd', '10001'),
         ((select id from public.bottle_producers where name = 'Example Creek Distillery'), 'Example Creek Rye', 'rye', 750, 95, null, 'iowa-abd', '10002');
select pg_temp.fails($$insert into public.bottle_products(name, kind, source_id, source_ref) values ('x', 'not_a_kind', 'iowa-abd', '1')$$, 'products need a known kind');
select pg_temp.fails($$insert into public.bottle_products(name, kind, barcode, source_id, source_ref) values ('x', 'gin', '12ab', 'iowa-abd', '2')$$, 'products reject a bad barcode');

set local role authenticated;
select pg_temp.as_user('a');
select pg_temp.check((select count(*) from public.bottle_kinds) >= 20, 'kinds are readable');
select pg_temp.check((select count(*) from public.bottle_sources where license <> '') = 4, 'every source has a license');
select pg_temp.fails($$insert into public.bottle_producers(name, family, source_id) values ('Mine', 'wine', 'tote-and-table')$$, 'people cannot write the directory');
select pg_temp.fails($$update public.bottle_products set name = 'x'$$, 'people cannot change the directory');

-- search: starts-with first, by producer name too, family filter
select pg_temp.check((select name from public.search_bottle_directory('example creek') limit 1) = 'Example Creek Rye', 'search finds by producer name, shortest first');
select pg_temp.check((select count(*) from public.search_bottle_directory('example creek')) = 3, 'search returns bottles and the producer');
select pg_temp.check((select count(*) from public.search_bottle_directory('example', 'wine')) = 1, 'family filter');
select pg_temp.check((select count(*) from public.search_bottle_directory('e')) = 0, 'one letter is too short to search');

-- tracking bottles
with x as (insert into public.household_bottles(household_id, name, producer, kind, size_ml, abv, barcode, price_cents, bought_where, product_id)
  values ((select v from ids where k='a'), 'Example Creek Small Batch Bourbon', 'Example Creek Distillery', 'bourbon', 750, 45, '0012345678905', 3499, 'Corner liquor store',
          (select id from public.bottle_products where source_ref = '10001'))
  returning id)
insert into ids select 'bourbon', id from x;
insert into public.household_bottles(household_id, name, kind, vintage, style, status)
  values ((select v from ids where k='a'), 'Finger Lakes Dry Riesling', 'white_wine', 2022, 'Riesling', 'wishlist');
select pg_temp.check((select added_by from public.household_bottles where id = (select v from ids where k='bourbon')) = '00000000-0000-0000-0000-00000000000a', 'added_by is the person who added it');
select pg_temp.fails($$insert into public.household_bottles(household_id, name, kind) values ((select v from ids where k='c'), 'x', 'gin')$$, 'cannot add to another household');
select pg_temp.fails($$insert into public.household_bottles(household_id, name, kind, added_by) values ((select v from ids where k='a'), 'x', 'gin', '00000000-0000-0000-0000-00000000000b')$$, 'cannot add as someone else');
select pg_temp.fails($$insert into public.household_bottles(household_id, name, kind, vintage) values ((select v from ids where k='a'), 'x', 'red_wine', 1700)$$, 'vintage must be sensible');
select pg_temp.fails($$insert into public.household_bottles(household_id, name, kind, label_photo) values ((select v from ids where k='a'), 'x', 'gin', 'someone-else/label.jpg')$$, 'label photo must be in the household folder');
update public.household_bottles set status = 'open', opened_on = current_date where id = (select v from ids where k='bourbon');

-- tastings
insert into public.bottle_tastings(bottle_id, household_id, rating, notes, nose, palate, finish)
  values ((select v from ids where k='bourbon'), (select v from ids where k='c'), 4.5, 'Caramel and baking spice, easy neat.', 'vanilla', 'toffee', 'warm, medium');
select pg_temp.check((select household_id from public.bottle_tastings) = (select v from ids where k='a'), 'a tasting always takes the bottle''s household');
select pg_temp.fails($$insert into public.bottle_tastings(bottle_id, rating) values ((select v from ids where k='bourbon'), 4.3)$$, 'ratings are in half stars');
select pg_temp.fails($$insert into public.bottle_tastings(bottle_id, rating) values ((select v from ids where k='bourbon'), 6)$$, 'ratings go up to 5');
select pg_temp.fails($$insert into public.bottle_tastings(bottle_id) values ((select v from ids where k='bourbon'))$$, 'a tasting needs a rating or a note');

-- b shares the household: sees the bottle and a's tasting, can rate it too, cannot edit a's tasting
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.household_bottles) = 2, 'household members see the bottles');
select pg_temp.check((select count(*) from public.bottle_tastings) = 1, 'household members see each other''s tastings');
insert into public.bottle_tastings(bottle_id, rating) values ((select v from ids where k='bourbon'), 3);
update public.bottle_tastings set rating = 1 where user_id = '00000000-0000-0000-0000-00000000000a';
delete from public.bottle_tastings where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.check((select rating from public.bottle_tastings where user_id = '00000000-0000-0000-0000-00000000000a') = 4.5, 'cannot change or delete someone else''s tasting');
select pg_temp.check((select round(avg(rating), 2) from public.bottle_tastings) = 3.75, 'average of both ratings');

-- c is in another household
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.household_bottles) = 0, 'other households see no bottles');
select pg_temp.check((select count(*) from public.bottle_tastings) = 0, 'other households see no tastings');
update public.household_bottles set name = 'hacked';
select pg_temp.fails($$insert into public.bottle_tastings(bottle_id, rating) values ((select v from ids where k='bourbon'), 1)$$, 'cannot rate another household''s bottle');

-- guest accounts get nothing
select pg_temp.as_user('a', true);
select pg_temp.check((select count(*) from public.household_bottles) = 0, 'guest accounts see no bottles');
select pg_temp.check((select count(*) from public.bottle_kinds) = 0, 'guest accounts see no directory');

select pg_temp.as_user('a');
select pg_temp.check((select name from public.household_bottles where id = (select v from ids where k='bourbon')) = 'Example Creek Small Batch Bourbon', 'other households cannot change a bottle');
delete from public.household_bottles where id = (select v from ids where k='bourbon');
select pg_temp.check((select count(*) from public.bottle_tastings) = 0, 'deleting a bottle deletes its tastings');
rollback;
