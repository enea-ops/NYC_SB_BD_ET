-- Privacy and integrity checks for spots, meals_out, eating-out plan blocks and spot sharing.
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: a and b share a household; c is in another household and follows a; d is a stranger.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x'), ('00000000-0000-0000-0000-00000000000b','b@x'),
  ('00000000-0000-0000-0000-00000000000c','c@x'), ('00000000-0000-0000-0000-00000000000d','d@x');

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
insert into public.household_members(household_id, user_id)
  select pg_temp.hh('a'), '00000000-0000-0000-0000-00000000000b';
-- c follows a (accepted) so a's followers-only posts reach c
insert into public.profiles(user_id, handle) values
  ('00000000-0000-0000-0000-00000000000a', 'ann'), ('00000000-0000-0000-0000-00000000000c', 'cat'),
  ('00000000-0000-0000-0000-00000000000d', 'dee');
insert into public.follows(follower, followee, status) values
  ('00000000-0000-0000-0000-00000000000c', '00000000-0000-0000-0000-00000000000a', 'accepted');

set local role authenticated;

-- Spots
select pg_temp.as_user('a');
insert into public.spots(household_id, name, neighborhood, cuisine, price, favorite, rating, dishes, good_for, notes)
values (pg_temp.hh('a'), 'Joe''s Dumplings', (select slug from public.neighborhoods limit 1), 'Chinese', 1, true, 5,
        '{pork soup dumplings,scallion pancake}', '{quick_bite,budget}', 'ask for the chili oil');
select pg_temp.check((select added_by from public.spots) = '00000000-0000-0000-0000-00000000000a', 'added_by defaults to me');
select pg_temp.fails($$insert into public.spots(household_id, name, good_for) values (pg_temp.hh('a'), 'X', '{rooftop_pool}')$$, 'unknown good_for rejected');
select pg_temp.fails($$insert into public.spots(household_id, name, price) values (pg_temp.hh('a'), 'X', 5)$$, 'price is 1 to 4');
select pg_temp.fails($$update public.spots set added_by = '00000000-0000-0000-0000-00000000000b'$$, 'added_by cannot be changed');

select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.spots) = 1, 'household member sees the spot');
update public.spots set rating = 4;
select pg_temp.check((select rating from public.spots) = 4, 'household member can edit the spot');

select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.spots) = 0, 'other household cannot see spots');
select pg_temp.fails($$insert into public.spots(household_id, name) values (pg_temp.hh('a'), 'Sneaky')$$, 'cannot add to another household');
insert into public.spots(household_id, name) values (pg_temp.hh('c'), 'Cat''s Cafe');

select pg_temp.as_user('a', true);
select pg_temp.check((select count(*) from public.spots) = 0, 'guest sessions see nothing');
select pg_temp.as_user('a');

-- Meal plan blocks
insert into public.meal_plan(household_id, day, meal_type, out_kind, spot_id, note)
  select pg_temp.hh('a'), current_date, 'dinner', 'takeout', id, 'Friday dumplings' from public.spots;
select pg_temp.fails($$insert into public.meal_plan(household_id, day, meal_type) values (pg_temp.hh('a'), current_date, 'lunch')$$, 'a slot needs a recipe or an eating-out block');
select pg_temp.fails($$insert into public.meal_plan(household_id, day, meal_type, out_kind, recipe_id) values (pg_temp.hh('a'), current_date, 'lunch', 'dine_out', (select min(id) from public.recipes))$$, 'not both a recipe and eating out');
reset role;
create temp table cspot as select id from public.spots where name = 'Cat''s Cafe';
grant select on cspot to authenticated;
set local role authenticated;
select pg_temp.fails($$insert into public.meal_plan(household_id, day, meal_type, out_kind, spot_id) values (pg_temp.hh('a'), current_date, 'lunch', 'dine_out', (select id from cspot))$$, 'plan cannot point at another household''s spot');

-- Log
insert into public.meals_out(household_id, spot_id, place, kind, people, items, total, plan_id, receipt_path)
  select pg_temp.hh('a'), s.id, s.name, 'takeout', 2, '[{"name":"soup dumplings","quantity":2,"price":9.5}]', 24.10, p.id,
         pg_temp.hh('a')::text || '/r.jpg'
  from public.spots s, public.meal_plan p where s.household_id = pg_temp.hh('a');
select pg_temp.check((select logged_by from public.meals_out) = '00000000-0000-0000-0000-00000000000a', 'logged_by defaults to me');
select pg_temp.fails($$insert into public.meals_out(household_id, place, receipt_path) values (pg_temp.hh('a'), 'X', 'someone-else/r.jpg')$$, 'receipt must be in my household folder');
select pg_temp.fails($$insert into public.meals_out(household_id, place, spot_id) values (pg_temp.hh('a'), 'X', (select id from cspot))$$, 'log cannot point at another household''s spot');
select pg_temp.fails($$insert into public.meals_out(household_id, place, items) values (pg_temp.hh('a'), 'X', '{"a":1}')$$, 'items must be a list');

reset role;
create temp table aplan as select id from public.meal_plan;
grant select on aplan to authenticated;
set local role authenticated;
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.meals_out) = 0, 'other household cannot see the log');
select pg_temp.check((select count(*) from public.meal_plan) = 0, 'other household cannot see the plan');
select pg_temp.fails($$insert into public.meals_out(household_id, place, plan_id) values (pg_temp.hh('c'), 'X', (select id from aplan))$$, 'cannot link another household''s plan slot');

-- Deleting a spot keeps the log entry and the plan block
select pg_temp.as_user('a');
delete from public.spots where household_id = pg_temp.hh('a');
select pg_temp.check((select spot_id is null and place = 'Joe''s Dumplings' from public.meals_out), 'log keeps the place name after the spot is deleted');
select pg_temp.check((select spot_id is null and out_kind = 'takeout' from public.meal_plan), 'plan block stays after the spot is deleted');

-- Spending opt-in
insert into public.cooking_profiles(track_spending) values (true);
select pg_temp.check((select track_spending from public.cooking_profiles), 'spending tracking can be switched on');

-- Sharing
insert into public.spots(household_id, name, cuisine, rating, notes, dishes)
  values (pg_temp.hh('a'), 'Taqueria Uno', 'Mexican', 2, 'private: rude staff', '{al pastor}');
select pg_temp.check(public.publish_spot((select id from public.spots where name = 'Taqueria Uno'), 'Great tacos', '{tacos}') is not null, 'publish a spot');
select pg_temp.check((select payload->>'name' = 'Taqueria Uno' and payload->'notes' is null and payload->'rating' is null
                      from public.posts where kind = 'spot'), 'shared snapshot leaves out notes and rating');

select pg_temp.as_user('d');
select pg_temp.fails($$select public.publish_spot((select id from cspot))$$, 'cannot share another household''s spot');
select pg_temp.check((select count(*) from public.posts where kind = 'spot') = 0, 'stranger cannot see followers-only spot post');
select pg_temp.fails($$select public.save_shared_spot((select id from public.posts limit 1), pg_temp.hh('d'))$$, 'stranger cannot save it');

select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.posts where kind = 'spot') = 1, 'follower sees the spot post');
select pg_temp.check(public.save_shared_spot((select id from public.posts where kind = 'spot'), pg_temp.hh('c')) is not null, 'follower saves it to their guide');
select pg_temp.check((select status = 'want_to_try' and rating is null and notes is null and dishes = '{al pastor}'
                      from public.spots where name = 'Taqueria Uno'), 'saved copy is a want-to-try with no private notes');
select pg_temp.fails($$select public.save_shared_spot((select id from public.posts where kind = 'spot'), pg_temp.hh('a'))$$, 'cannot save into someone else''s household');

rollback;
