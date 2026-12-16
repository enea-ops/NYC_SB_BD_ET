-- Checks for household roles, remove/leave, several households and "added by".
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: a = owner, b = joins a's household, c = outsider, d = joins then is removed.
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','ann@x'), ('00000000-0000-0000-0000-00000000000b','ben@x'),
  ('00000000-0000-0000-0000-00000000000c','cal@x'), ('00000000-0000-0000-0000-00000000000d','dee@x');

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
create temp table ids(k text primary key, v text);
grant all on ids to authenticated;

set local role authenticated;

-- ---------------------------------------------------------------- new accounts own their kitchen
select pg_temp.as_user('a');
insert into ids values ('ann', public.my_household()::text);
select pg_temp.check((select role = 'owner' and members = 1 and is_current from public.my_households()), 'new account owns its first kitchen');
insert into ids select 'code', invite_code from public.households where id = (select v::uuid from ids where k = 'ann');

-- ---------------------------------------------------------------- joining keeps your own kitchen too
select pg_temp.as_user('b');
insert into ids values ('ben', public.my_household()::text);
select public.join_household((select v from ids where k = 'code'));
select pg_temp.check(public.my_household() = (select v::uuid from ids where k = 'ann'), 'joining switches you to the new household');
select pg_temp.check((select count(*) = 2 from public.my_households()), 'joiner is now in two households');
select pg_temp.check((select role = 'member' from public.my_households() where id = (select v::uuid from ids where k = 'ann')), 'joiner is a member, not an owner');
select public.switch_household((select v::uuid from ids where k = 'ben'));
select pg_temp.check(public.my_household() = (select v::uuid from ids where k = 'ben'), 'switch back to your own kitchen');
select public.switch_household((select v::uuid from ids where k = 'ann'));

-- ---------------------------------------------------------------- shared data + added by
select public.add_to_list((select v::uuid from ids where k = 'ann'), 'lemons');
insert into public.meal_plan(household_id, day, meal_type, recipe_id)
  values ((select v::uuid from ids where k = 'ann'), current_date, 'dinner', (select min(id) from public.recipes where household_id is null));
select public.save_recipe((select v::uuid from ids where k = 'ann'), '{"title":"Ben stew","meal_type":"dinner","ingredients":[{"name":"onions"}],"steps":["Cook."]}');
select pg_temp.as_user('a');
select pg_temp.check((select added_by = '00000000-0000-0000-0000-00000000000b' from public.shopping_items where household_id = (select v::uuid from ids where k = 'ann')),
  'owner sees the list item and who added it');
select pg_temp.check((select added_by = '00000000-0000-0000-0000-00000000000b' from public.meal_plan where household_id = (select v::uuid from ids where k = 'ann')),
  'owner sees the meal plan entry and who added it');
select pg_temp.check((select added_by = '00000000-0000-0000-0000-00000000000b' from public.my_recipes((select v::uuid from ids where k = 'ann')) where title = 'Ben stew'),
  'owner sees the recipe in My recipes and who added it');
select pg_temp.check((select count(*) = 2 and bool_or(is_me) from public.household_people((select v::uuid from ids where k = 'ann'))),
  'household_people lists both people');

-- ---------------------------------------------------------------- outsiders
select pg_temp.as_user('c');
select pg_temp.check(pg_temp.fails($q$select * from public.household_people((select v::uuid from ids where k = 'ann'))$q$), 'outsider cannot list people');
select pg_temp.check(pg_temp.fails($q$select public.switch_household((select v::uuid from ids where k = 'ann'))$q$), 'outsider cannot switch into a household');
select pg_temp.check(pg_temp.fails($q$update public.household_members set household_id = (select v::uuid from ids where k = 'ann') where user_id = auth.uid()$q$),
  'cannot move your membership row into another household');
select pg_temp.check(pg_temp.fails($q$insert into public.household_members(household_id, user_id) values ((select v::uuid from ids where k = 'ann'), auth.uid())$q$),
  'cannot insert yourself into a household');
select pg_temp.check((select count(*) = 0 from public.shopping_items where household_id = (select v::uuid from ids where k = 'ann')), 'outsider sees no list');

-- ---------------------------------------------------------------- members can't manage
select pg_temp.as_user('b');
select pg_temp.check(pg_temp.fails($q$update public.household_members set role = 'owner' where user_id = auth.uid()$q$), 'member cannot make themselves owner');
select pg_temp.check(pg_temp.fails($q$select public.set_member_role((select v::uuid from ids where k = 'ann'), auth.uid(), 'owner')$q$), 'member cannot promote themselves');
select pg_temp.check(pg_temp.fails($q$select public.remove_member((select v::uuid from ids where k = 'ann'), '00000000-0000-0000-0000-00000000000a')$q$), 'member cannot remove the owner');
select pg_temp.check(pg_temp.fails($q$update public.households set invite_code = 'AAAAAA' where id = (select v::uuid from ids where k = 'ann')$q$), 'member cannot set the invite code');
update public.households set name = 'Ann and Ben' where id = (select v::uuid from ids where k = 'ann');
select pg_temp.check((select name = 'Ann and Ben' from public.households where id = (select v::uuid from ids where k = 'ann')), 'member can still rename');
update public.household_members set display_name = 'Benny' where user_id = auth.uid() and household_id = (select v::uuid from ids where k = 'ann');

-- ---------------------------------------------------------------- owner removes someone
select pg_temp.as_user('d');
insert into ids values ('dee', public.my_household()::text);
select public.join_household((select v from ids where k = 'code'));
select pg_temp.as_user('a');
select public.remove_member((select v::uuid from ids where k = 'ann'), '00000000-0000-0000-0000-00000000000d');
select pg_temp.check((select invite_code <> (select v from ids where k = 'code') from public.households where id = (select v::uuid from ids where k = 'ann')),
  'removing someone makes a new invite code');
select pg_temp.check(pg_temp.fails($q$select public.remove_member((select v::uuid from ids where k = 'ann'), auth.uid())$q$), 'owner cannot remove themselves (use leave)');
select pg_temp.as_user('d');
select pg_temp.check(public.my_household() = (select v::uuid from ids where k = 'dee'), 'removed person lands back in their own kitchen');
select pg_temp.check(pg_temp.fails($q$select public.join_household((select v from ids where k = 'code'))$q$), 'removed person cannot rejoin with the old code');
select pg_temp.check((select count(*) = 0 from public.shopping_items where household_id = (select v::uuid from ids where k = 'ann')), 'removed person no longer sees the list');

-- ---------------------------------------------------------------- roles
select pg_temp.as_user('a');
select pg_temp.check(pg_temp.fails($q$select public.set_member_role((select v::uuid from ids where k = 'ann'), auth.uid(), 'member')$q$), 'last owner cannot step down');
select public.set_member_role((select v::uuid from ids where k = 'ann'), '00000000-0000-0000-0000-00000000000b', 'owner');
select public.set_member_role((select v::uuid from ids where k = 'ann'), '00000000-0000-0000-0000-00000000000b', 'member');

-- ---------------------------------------------------------------- last owner leaves: ownership passes on
select pg_temp.check(public.leave_household((select v::uuid from ids where k = 'ann')) <> (select v::uuid from ids where k = 'ann'), 'owner lands elsewhere after leaving');
select pg_temp.check((select count(*) = 1 from public.my_households()), 'owner now has one household');
-- ann had only that one, so a fresh kitchen was made
select pg_temp.as_user('b');
select pg_temp.check((select role = 'owner' and members = 1 from public.my_households() where id = (select v::uuid from ids where k = 'ann')),
  'last owner leaving hands ownership to the next member');
select pg_temp.check((select count(*) = 1 from public.shopping_items where household_id = (select v::uuid from ids where k = 'ann')), 'shared list stays for the people still there');

-- ---------------------------------------------------------------- last person leaves: household goes
select public.leave_household((select v::uuid from ids where k = 'ann'));
reset role;
select pg_temp.check((select count(*) = 0 from public.households where id = (select v::uuid from ids where k = 'ann')), 'last person leaving deletes the household');
set local role authenticated;
select pg_temp.as_user('b');
select pg_temp.check(pg_temp.fails($q$select public.leave_household(public.my_household())$q$), 'cannot leave your only household when you are alone in it');

-- ---------------------------------------------------------------- create + limit
select public.create_household('Beach house');
select pg_temp.check((select name = 'Beach house' and is_current and role = 'owner' from public.my_households() where name = 'Beach house'), 'create a second household');
select public.create_household() from generate_series(1, 6);
select pg_temp.check(pg_temp.fails($q$select public.create_household()$q$), 'up to 8 households');

rollback;
