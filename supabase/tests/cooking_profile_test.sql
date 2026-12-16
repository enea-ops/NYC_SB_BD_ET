-- Privacy checks for cooking profiles, household diners and group_needs().
-- Run against a scratch database after all migrations; every check raises on failure.
-- Users: a and b share a household; c is in another household and goes to a's event;
-- d is a stranger who was never invited.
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

-- Put b in a's household (as the signup trigger would after join_household)
delete from public.household_members where user_id = '00000000-0000-0000-0000-00000000000b';
insert into public.household_members(household_id, user_id)
  select pg_temp.hh('a'), '00000000-0000-0000-0000-00000000000b';

set local role authenticated;

-- Profiles
select pg_temp.as_user('a');
insert into public.cooking_profiles(skill_level, servings, avoid_allergens, diets) values ('easy', 3, '{peanut,peanut}', '{vegetarian}');
select pg_temp.check((select avoid_allergens from public.cooking_profiles) = '{peanut}', 'needs are de-duplicated');
select pg_temp.fails($$insert into public.household_diners(household_id, name, avoid_allergens) values (pg_temp.hh('a'), 'Kid', '{glitter}')$$, 'unknown allergen rejected');
select pg_temp.fails($$update public.cooking_profiles set diets = '{high_protein}'$$, 'goals are not needs');
insert into public.household_diners(household_id, name, avoid_allergens) values (pg_temp.hh('a'), 'Mia', '{sesame}');
insert into public.profiles(handle) values ('ann');
insert into public.events(title, starts_at) values ('Supper', now() + interval '2 days');
select set_config('t.event', (select id::text from public.events), true);

select pg_temp.as_user('b');
insert into public.cooking_profiles(avoid_allergens, share_needs) values ('{milk}', false);
select pg_temp.check((select count(*) from public.cooking_profiles) = 1, 'b sees only their own cooking profile');
select pg_temp.check((select count(*) from public.household_diners) = 1, 'household member sees household diners');

select pg_temp.as_user('c');
insert into public.cooking_profiles(avoid_allergens, diets) values ('{gluten}', '{vegan}');
insert into public.profiles(handle) values ('cal');
select pg_temp.check((select count(*) from public.cooking_profiles) = 1, 'c sees only their own cooking profile');
select pg_temp.check((select count(*) from public.household_diners) = 0, 'other households cannot see diners');
select pg_temp.fails($$insert into public.household_diners(household_id, name) values (pg_temp.hh('a'), 'Sneaky')$$, 'cannot add diners to another household');
update public.cooking_profiles set servings = 9 where user_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.fails($$select * from public.group_needs(pg_temp.hh('a'))$$, 'group_needs needs household membership');

-- Household table
select pg_temp.as_user('a');
select pg_temp.check((select servings from public.cooking_profiles) = 3, 'others cannot change your profile');
select pg_temp.check((select people = 2 and unknown = 1 and allergens = '{peanut}' and diets = '{vegetarian}'
  from public.group_needs(pg_temp.hh('a'))), 'household needs: b not sharing is counted but hidden');
select pg_temp.check((select people = 3 and allergens = '{peanut,sesame}'
  from public.group_needs(pg_temp.hh('a'), true, array(select id from public.household_diners))), 'picked diners add their needs');
select pg_temp.check((select people = 1 and allergens = '{peanut}' from public.group_needs(pg_temp.hh('a'), false)), 'just me');

-- Event table: c follows a, a invites c, c says going
select pg_temp.as_user('c');
select public.follow('ann');
select pg_temp.as_user('a');
select public.respond_follow('cal', true);
select public.invite_to_event((select id from public.events), 'cal');
select pg_temp.as_user('c');
update public.event_guests set rsvp = 'going';
select pg_temp.check((select people = 2 and allergens = '{gluten,peanut}' and diets = '{vegan,vegetarian}'
  from public.group_needs(pg_temp.hh('c'), false, '{}', (select id from public.events))), 'guest sees combined event needs');
select pg_temp.as_user('a');
select pg_temp.check((select people = 2 and allergens = '{gluten,peanut}'
  from public.group_needs(pg_temp.hh('a'), true, '{}', (select id from public.events))), 'host sees combined event needs, not household members');
select pg_temp.as_user('c');
update public.cooking_profiles set share_needs = false;
select pg_temp.as_user('a');
select pg_temp.check((select unknown = 1 and allergens = '{peanut}'
  from public.group_needs(pg_temp.hh('a'), false, '{}', (select id from public.events))), 'guest who stops sharing drops out of the event list');

select pg_temp.as_user('d');
select pg_temp.fails($$select * from public.group_needs(pg_temp.hh('d'), false, '{}', current_setting('t.event')::uuid)$$, 'stranger cannot read event needs');

-- Guest (anonymous) sessions
select pg_temp.as_user('a', true);
select pg_temp.check((select count(*) from public.cooking_profiles) = 0, 'anonymous session cannot read profiles');
select pg_temp.check((select count(*) from public.household_diners) = 0, 'anonymous session cannot read diners');

rollback;
