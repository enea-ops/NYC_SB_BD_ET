-- Privacy checks for the social layer. Run against a scratch database after all
-- migrations; every check raises on failure. Users:
--   a = public profile, b = private profile, c = stranger, d = gets blocked by a
begin;
insert into auth.users(id, email) values
  ('00000000-0000-0000-0000-00000000000a','a@x'), ('00000000-0000-0000-0000-00000000000b','b@x'),
  ('00000000-0000-0000-0000-00000000000c','c@x'), ('00000000-0000-0000-0000-00000000000d','d@x');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000' || u, true);
  perform set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-0000-0000-00000000000' || u, 'is_anonymous', false)::text, true);
end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FAILED: %', what; end if; raise notice 'ok: %', what; end $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;

select pg_temp.as_user('a');
insert into public.profiles(handle, display_name, is_public, neighborhood, diets, cuisines, cooks_for, show_cooks_for, markets)
  values ('alice', 'Alice', true, 'astoria', '{vegetarian}', '{greek}', '{adults,toddlers}', true, '{Astoria Greenmarket}');
select public.publish_post('note', 'Public note from alice', null, '{weeknight}', 'astoria', null, 'public');
select public.publish_post('note', 'Followers note from alice', null, '{}', null, null, 'followers');

select pg_temp.as_user('b');
insert into public.profiles(handle, display_name, bio, cooks_for, diets, neighborhood) values ('bea', 'Bea', 'secret bio', '{infants}', '{vegetarian}', 'astoria');
select public.publish_post('note', 'Bea public-audience note', null, '{}', null, null, 'public');

select pg_temp.as_user('c');
insert into public.profiles(handle, diets, cuisines, cooks_for, neighborhood) values ('cal', '{vegetarian}', '{greek}', '{toddlers}', 'astoria');
select pg_temp.as_user('d');
insert into public.profiles(handle, diets) values ('dan', '{vegetarian}');

-- Stranger c
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.profiles) = 1, 'profiles table shows only your own row');
select pg_temp.check((select count(*) from public.posts where title like 'Bea%') = 0, 'private profile post hidden from stranger even with public audience');
select pg_temp.check((select count(*) from public.posts where title = 'Public note from alice') = 1, 'public post from public profile visible');
select pg_temp.check((select count(*) from public.posts where title = 'Followers note from alice') = 0, 'followers-only post hidden from non-follower');
select pg_temp.check((select public.get_profile('bea')->>'bio') is null, 'private bio hidden');
select pg_temp.check((select public.get_profile('bea')->'cooks_for') = 'null'::jsonb, 'private household makeup hidden');
select pg_temp.check(not exists (select 1 from public.search_people('be')), 'private profile not in fuzzy search');
select pg_temp.check(exists (select 1 from public.search_people('bea')), 'private profile found by exact handle');
select pg_temp.check(not exists (select 1 from public.suggest_people() where handle = 'bea'), 'private profile never suggested');
select pg_temp.check(exists (select 1 from public.suggest_people() s where s.handle = 'alice' and 'Also cooks for toddlers' = any(s.reasons)), 'public profile suggested with shared reasons');
select pg_temp.check(public.follow('bea') = 'pending', 'following a private profile makes a request');
select pg_temp.check((select count(*) from public.posts where title like 'Bea%') = 0, 'pending request does not reveal posts');
select pg_temp.check(public.follow('alice') = 'accepted', 'following a public profile is immediate');
select pg_temp.check((select count(*) from public.posts where title = 'Followers note from alice') = 1, 'follower sees followers-only post');
select pg_temp.check((select count(*) from public.get_feed('following')) = 2, 'following feed has alice posts');

-- c cannot accept their own request: follows has no update policy for anyone
update public.follows set status = 'accepted';
select pg_temp.check((select count(*) from public.follows where status = 'pending') = 1, 'cannot self-accept a follow request');
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.my_connections() where relation = 'request') = 1, 'b sees the request');
select public.respond_follow('cal', true);
select pg_temp.as_user('c');
select pg_temp.check((select count(*) from public.posts where title like 'Bea%') = 1, 'approved follower sees private profile posts');
select pg_temp.check((select public.get_profile('bea')->>'bio') = 'secret bio', 'approved follower sees bio');
select pg_temp.check((select public.get_profile('bea')->'cooks_for') = 'null'::jsonb, 'cooks_for stays hidden without show_cooks_for');

-- Likes
insert into public.post_likes(post_id) select id from public.posts where title = 'Public note from alice';
select pg_temp.check((select like_count from public.get_feed('discover') where title = 'Public note from alice') = 1, 'like counted');
select pg_temp.as_user('d');
do $$ begin
  insert into public.post_likes(post_id) select id from public.posts where title = 'Bea public-audience note';
  if (select count(*) from public.post_likes) <> 0 then raise exception 'FAILED: liked invisible post'; end if;
exception when insufficient_privilege then null; end $$;
select pg_temp.check(not exists (select 1 from public.post_likes where user_id <> auth.uid()), 'likes of others not readable');

-- Blocks
select public.follow('alice');
select pg_temp.as_user('a');
select public.block_user('dan');
select pg_temp.as_user('d');
select pg_temp.check((select count(*) from public.posts where title like '%alice%') = 0, 'blocked user sees no posts');
select pg_temp.check(public.get_profile('alice') is null, 'blocked user cannot load profile');
select pg_temp.check(not exists (select 1 from public.follows), 'block removed follow');
do $$ begin perform public.follow('alice'); raise exception 'FAILED: blocked user followed'; exception when raise_exception then
  if sqlerrm like 'FAILED%' then raise; end if; end $$;

-- Events
select pg_temp.as_user('a');
insert into public.events(kind, title, starts_at, neighborhood, details)
  values ('potluck', 'Winter potluck', now() + interval '3 days', 'astoria', 'Buzz 4R');
-- the app inserts and reads the new id back in one statement (insert ... returning)
do $$ declare i uuid; begin
  insert into public.events(kind, title, starts_at) values ('party', 'Returning check', now() + interval '4 days') returning id into i;
  delete from public.events where id = i;
end $$;
select public.invite_to_event((select id from public.events), 'cal');
do $$ begin perform public.invite_to_event((select id from public.events), 'bea'); raise exception 'FAILED: invited stranger';
exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; end $$;
insert into public.event_dishes(event_id, label, course) select id, 'Big salad', 'salad' from public.events;
select pg_temp.as_user('b');
select pg_temp.check((select count(*) from public.events) = 0, 'non-guest cannot see event');
select pg_temp.check((select count(*) from public.event_dishes) = 0, 'non-guest cannot see dishes');
select pg_temp.as_user('c');
select pg_temp.check((select details from public.events) = 'Buzz 4R', 'guest sees details');
update public.event_guests set rsvp = 'going';
select pg_temp.check(public.claim_dish((select id from public.event_dishes)), 'guest claims dish');
insert into public.event_messages(event_id, body) select id, 'I will bring dressing too' from public.events;
select pg_temp.as_user('a');
select pg_temp.check(not public.claim_dish((select id from public.event_dishes)), 'second claim refused');
select pg_temp.check((select count(*) from public.my_notifications() where type in ('rsvp','dish_claimed','event_message')) = 3, 'host notified of rsvp, claim, message');
select pg_temp.as_user('c');
select pg_temp.check(exists (select 1 from public.my_notifications() where type = 'invite'), 'guest notified of invite');
select pg_temp.check((select count(*) from public.notifications) = (select count(*) from public.notifications where user_id = auth.uid()), 'notifications are private');

-- Publishing snapshots from a household, and putting potluck dishes on the list
reset role;
insert into public.households(id, name) values ('00000000-0000-0000-0000-0000000000a1', 'A home');
insert into public.household_members(household_id, user_id) values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select pg_temp.as_user('a');
select public.add_to_list('00000000-0000-0000-0000-0000000000a1', 'leeks', '2');
select public.publish_post('list', 'Saturday haul', null, '{}', 'astoria', 'Astoria Greenmarket', 'public', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.check((select payload->'items'->0->>'name' from public.posts where kind = 'list') = 'leeks', 'list snapshot published');
select pg_temp.check((select payload->'items'->0 ? 'added_by' from public.posts where kind = 'list') = false, 'snapshot has no member ids');
select pg_temp.as_user('c');
do $$ begin perform public.publish_post('list', 'steal', null, '{}', null, null, 'public', '00000000-0000-0000-0000-0000000000a1');
  raise exception 'FAILED: published another household list';
exception when raise_exception or insufficient_privilege then if sqlerrm like 'FAILED%' then raise; end if; end $$;
select pg_temp.check(true, 'cannot publish another household list');
select pg_temp.as_user('a');
select pg_temp.check(public.event_to_list((select id from public.events), '00000000-0000-0000-0000-0000000000a1', 'open') = 0, 'no open dishes left after claim');

rollback;
