-- Checks for Community groups. Run against a scratch database after all migrations;
-- every check raises on failure and the whole run rolls back.
-- Users: a = Ann (private, makes the group), b = Bea (follows Ann), c = Cal (public stranger),
--        d = Dee (no connection to anyone).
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
create or replace function pg_temp.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then raise notice '  (refused: %)', sqlerrm; return true; end $$;
grant execute on all functions in schema pg_temp to authenticated, anon;
create temp table ids(k text primary key, v text);
grant all on ids to authenticated, anon;
create or replace function pg_temp.id(k text) returns uuid language sql as $$ select v::uuid from ids where ids.k = $1 $$;
grant execute on function pg_temp.id(text) to authenticated, anon;

set local role authenticated;

select pg_temp.as_user('a'); insert into public.profiles(handle, display_name, is_public) values ('ann', 'Ann', false);
select pg_temp.as_user('b'); insert into public.profiles(handle, display_name, is_public) values ('bea', 'Bea', false);
select pg_temp.as_user('c'); insert into public.profiles(handle, display_name, is_public) values ('cal', 'Cal', true);
select pg_temp.as_user('d'); insert into public.profiles(handle, display_name, is_public) values ('dee', 'Dee', false);
select pg_temp.as_user('b'); select public.follow('ann');
select pg_temp.as_user('a'); select public.respond_follow('bea', true);

-- ---------------------------------------------------------------- making a group
select pg_temp.as_user('a');
insert into ids values ('g', public.create_group('Building 4 cooks', 'Swaps and Sunday soup', false, null)::text);
select pg_temp.check((select role = 'owner' and status = 'member' from public.group_members where group_id = pg_temp.id('g')),
  'the maker is the owner');
select pg_temp.check((select not is_listed from public.groups where id = pg_temp.id('g')), 'groups start unlisted');
insert into ids values ('p1', public.publish_post('note', 'Soup swap Sunday', 'Bring a jar', '{}', null, null, 'followers', null, null, null, pg_temp.id('g'))::text);
select pg_temp.check((select audience = 'group' and group_id = pg_temp.id('g') from public.posts where id = pg_temp.id('p1')),
  'publish_post with a group makes a group post');

-- ---------------------------------------------------------------- outsiders see nothing
select pg_temp.as_user('c');
select pg_temp.check(not exists (select 1 from public.find_groups(null, null) where id = pg_temp.id('g')), 'an unlisted group is not findable');
select pg_temp.check(not exists (select 1 from public.groups where id = pg_temp.id('g')), 'outsider cannot read the group row');
select pg_temp.check(not exists (select 1 from public.group_members where group_id = pg_temp.id('g')), 'outsider cannot read members');
select pg_temp.check(pg_temp.fails($q$select public.group_detail(pg_temp.id('g'))$q$), 'outsider gets no group detail');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('p1')), 'outsider cannot read a group post');
select pg_temp.check(not exists (select 1 from public.group_feed(pg_temp.id('g'), null, 30)), 'outsider gets an empty group feed');
select pg_temp.check(pg_temp.fails($q$insert into public.group_members(group_id, user_id, status) values (pg_temp.id('g'), auth.uid(), 'member')$q$),
  'nobody can write themselves into a group');
select pg_temp.check(pg_temp.fails($q$insert into public.post_likes(post_id) values (pg_temp.id('p1'))$q$), 'outsider cannot like a group post');
select pg_temp.check(pg_temp.fails($q$select public.publish_post('note', 'x', null, '{}', null, null, 'followers', null, null, null, pg_temp.id('g'))$q$),
  'non-members cannot post into a group');
select pg_temp.check(pg_temp.fails($q$select public.request_to_join(pg_temp.id('g'))$q$), 'cannot ask to join an unlisted group');

-- ---------------------------------------------------------------- invites
select pg_temp.as_user('a');
select pg_temp.check(pg_temp.fails($q$select public.invite_to_group(pg_temp.id('g'), 'cal')$q$), 'cannot invite a stranger');
select pg_temp.check(public.invite_to_group(pg_temp.id('g'), 'bea') = 'invited', 'can invite a follower');

select pg_temp.as_user('b');
select pg_temp.check(exists (select 1 from public.notifications where type = 'group_invite' and group_id = pg_temp.id('g')), 'invitee is notified');
select pg_temp.check((select status = 'invited' and invited_by_handle = 'ann' from public.my_groups() where id = pg_temp.id('g')), 'invite shows in my groups');
select pg_temp.check((select d->'members' = 'null'::jsonb and d->>'my_status' = 'invited' from public.group_detail(pg_temp.id('g')) d),
  'an invitee sees the outside view, no member list');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('p1')), 'an invitee cannot read posts yet');
select pg_temp.check(pg_temp.fails($q$update public.group_members set status = 'member' where group_id = pg_temp.id('g') and user_id = auth.uid()$q$)
                     or not exists (select 1 from public.group_members where group_id = pg_temp.id('g') and user_id = auth.uid() and status = 'member'),
  'an invitee cannot flip their own row to member');
select public.respond_group_invite(pg_temp.id('g'), true);
select pg_temp.check(exists (select 1 from public.posts where id = pg_temp.id('p1')), 'a member reads group posts');
select pg_temp.check((select count(*) = 1 from public.group_feed(pg_temp.id('g'), null, 30)), 'a member gets the group feed');
select pg_temp.check(jsonb_array_length((select public.group_detail(pg_temp.id('g'))->'members')) = 2, 'a member sees the member list');
select pg_temp.check(not exists (select 1 from public.get_feed('following', null, null, null, null, null, 50) where id = pg_temp.id('p1')),
  'group posts stay out of the following feed, even for followers of the author');
select pg_temp.check(pg_temp.fails($q$update public.groups set name = 'Mine now' where id = pg_temp.id('g') returning 1$q$)
                     or (select name = 'Building 4 cooks' from public.groups where id = pg_temp.id('g')),
  'a member who is not an owner cannot rename the group');
insert into public.post_likes(post_id) values (pg_temp.id('p1'));
select pg_temp.check(true, 'a member can like a group post');

-- ---------------------------------------------------------------- listing and requests
select pg_temp.as_user('a');
update public.groups set is_listed = true, neighborhood = 'astoria' where id = pg_temp.id('g');
select pg_temp.as_user('c');
select pg_temp.check((select members = 2 from public.find_groups('soup', null) where id = pg_temp.id('g')), 'a listed group shows in Find groups with its size');
select pg_temp.check((select d->'members' = 'null'::jsonb from public.group_detail(pg_temp.id('g')) d), 'browsing a listed group shows no members');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('p1')), 'listing a group does not open its posts');
select pg_temp.check(public.request_to_join(pg_temp.id('g')) = 'requested', 'can ask to join a listed group');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('p1')), 'asking to join does not open posts');
select pg_temp.as_user('b');
select pg_temp.check(pg_temp.fails($q$select public.respond_join_request(pg_temp.id('g'), 'cal', true)$q$), 'only an owner answers requests');
select pg_temp.check(public.invite_to_group(pg_temp.id('g'), 'cal') = 'requested', 'a member inviting someone who asked does not let them in');
select pg_temp.as_user('a');
select pg_temp.check(exists (select 1 from public.notifications where type = 'group_request' and group_id = pg_temp.id('g')), 'owner is told about the request');
select pg_temp.check(exists (select 1 from jsonb_array_elements(public.group_detail(pg_temp.id('g'))->'members') m
                             where m->>'handle' = 'cal' and m->>'status' = 'requested'), 'owner sees pending requests');
select public.respond_join_request(pg_temp.id('g'), 'cal', true);
select pg_temp.as_user('c');
select pg_temp.check(exists (select 1 from public.notifications where type = 'group_accepted'), 'requester is told they are in');
select pg_temp.check(exists (select 1 from public.posts where id = pg_temp.id('p1')), 'approved member reads posts');

-- ---------------------------------------------------------------- sharing into a group
select pg_temp.as_user('c');
insert into ids values ('pub', public.publish_post('note', 'Ramps are in at Union Square', null, '{}', null, null, 'public')::text);
select pg_temp.as_user('a');
insert into ids values ('aff', public.publish_post('note', 'Followers only', null, '{}', null, null, 'followers')::text);
select pg_temp.as_user('b');
insert into ids values ('shared', public.share_to_group(pg_temp.id('pub'), pg_temp.id('g'), 'Worth the trip')::text);
select pg_temp.check((select payload->'shared_from'->>'handle' = 'cal' and body = 'Worth the trip' and audience = 'group'
                      from public.posts where id = pg_temp.id('shared')), 'sharing a public post credits its author');
select pg_temp.check(pg_temp.fails($q$select public.share_to_group(pg_temp.id('aff'), pg_temp.id('g'))$q$),
  'a followers-only post cannot be passed into a group');
select pg_temp.check(pg_temp.fails($q$select public.share_to_group(pg_temp.id('p1'), pg_temp.id('g'))$q$),
  'someone else''s group post cannot be reshared');
select pg_temp.as_user('a');
insert into ids values ('own', public.share_to_group(pg_temp.id('aff'), pg_temp.id('g'))::text);
select pg_temp.check((select not (payload ? 'shared_from') from public.posts where id = pg_temp.id('own')), 'you can share your own post into a group');
select pg_temp.as_user('d');
select pg_temp.check(not exists (select 1 from public.posts where id in (pg_temp.id('shared'), pg_temp.id('own'))), 'shared copies stay in the group');
select pg_temp.check(pg_temp.fails($q$select public.share_to_group(pg_temp.id('pub'), pg_temp.id('g'))$q$), 'non-members cannot share into a group');

-- ---------------------------------------------------------------- connections and invites
select pg_temp.as_user('b');
select pg_temp.check(pg_temp.fails($q$select public.invite_to_group(pg_temp.id('g'), 'dee')$q$), 'members also invite only people they know');

-- ---------------------------------------------------------------- households (several per person)
-- Ann starts a second kitchen and Dee joins it with the code: sharing any household counts,
-- not just the one Ann is looking at. Leaving the household ends that link.
select pg_temp.as_user('a');
insert into ids values ('h2', public.create_household('Ann''s weekend place')::text);
select pg_temp.check(pg_temp.fails($q$select public.invite_to_group(pg_temp.id('g'), 'dee')$q$), 'before sharing a household, Dee is a stranger');
insert into ids select 'h2code', invite_code from public.households where id = pg_temp.id('h2');
select public.switch_household((select id from public.my_households() where not is_current limit 1));
select pg_temp.as_user('d');
select public.join_household((select v from ids where k = 'h2code'));
select pg_temp.as_user('a');
select pg_temp.check(public.invite_to_group(pg_temp.id('g'), 'dee') = 'invited', 'someone in any of your households can be invited, even one you are not looking at');
select public.remove_from_group(pg_temp.id('g'), 'dee');
select pg_temp.as_user('d');
select public.leave_household(pg_temp.id('h2'));
select pg_temp.as_user('a');
select pg_temp.check(pg_temp.fails($q$select public.invite_to_group(pg_temp.id('g'), 'dee')$q$), 'after they leave the household, they are a stranger again');

-- ---------------------------------------------------------------- events
select pg_temp.as_user('a');
insert into public.events(title, starts_at) values ('Soup night', now() + interval '3 days');
insert into ids select 'ev', id::text from public.events where title = 'Soup night';
select pg_temp.check(public.invite_group_to_event(pg_temp.id('ev'), pg_temp.id('g')) = 2, 'inviting a group adds every other member');
select pg_temp.check(public.invite_group_to_event(pg_temp.id('ev'), pg_temp.id('g')) = 0, 'inviting a group twice adds nobody new');
select pg_temp.as_user('c');
select pg_temp.check(exists (select 1 from public.notifications where type = 'invite' and event_id = pg_temp.id('ev')), 'group members get the usual event invite');
select pg_temp.check(pg_temp.fails($q$select public.invite_group_to_event(pg_temp.id('ev'), pg_temp.id('g'))$q$), 'only the host invites a group');
insert into public.events(title, starts_at) values ('Cal''s party', now() + interval '4 days');
insert into ids select 'ev2', id::text from public.events where title = 'Cal''s party';
select public.invite_to_event(pg_temp.id('ev2'), 'ann');
select pg_temp.check(true, 'group-mates count as connections for one-by-one event invites');
select pg_temp.as_user('d');
insert into ids values ('g2', public.create_group('Dee''s club')::text);
insert into public.events(title, starts_at) values ('Dee''s dinner', now() + interval '5 days');
insert into ids select 'ev3', id::text from public.events where title = 'Dee''s dinner';
select pg_temp.check(pg_temp.fails($q$select public.invite_group_to_event(pg_temp.id('ev3'), pg_temp.id('g'))$q$), 'cannot invite a group you are not in');

-- ---------------------------------------------------------------- blocks
select pg_temp.as_user('a');
select public.block_user('cal');
select pg_temp.check(not exists (select 1 from public.group_feed(pg_temp.id('g'), null, 50) where author_handle = 'cal'), 'a blocked member''s posts are hidden in the group feed');
select pg_temp.as_user('c');
insert into ids values ('cp', public.publish_post('note', 'Cal in the group', null, '{}', null, null, 'followers', null, null, null, pg_temp.id('g'))::text);
select pg_temp.as_user('a');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('cp')), 'and in direct reads');
select pg_temp.as_user('b');
select pg_temp.check(exists (select 1 from public.posts where id = pg_temp.id('cp')), 'other members still see them');

-- ---------------------------------------------------------------- removing and leaving
select pg_temp.as_user('a');
select pg_temp.check(pg_temp.fails($q$select public.remove_from_group(pg_temp.id('g'), 'ann')$q$), 'cannot remove yourself (leave instead)');
select public.remove_from_group(pg_temp.id('g'), 'bea');
select pg_temp.as_user('b');
select pg_temp.check(not exists (select 1 from public.posts where id = pg_temp.id('p1')), 'a removed member loses the group posts');
select pg_temp.check(not exists (select 1 from public.group_feed(pg_temp.id('g'), null, 50)), 'and the group feed');
select pg_temp.check(exists (select 1 from public.posts where id = pg_temp.id('shared')), 'but still sees their own posts');
select pg_temp.as_user('a');
select public.leave_group(pg_temp.id('g'));
select pg_temp.as_user('c');
select pg_temp.check((select role = 'owner' from public.group_members where group_id = pg_temp.id('g') and user_id = auth.uid()),
  'when the last owner leaves, the longest-standing member becomes owner');
select public.leave_group(pg_temp.id('g'));
reset role;
select pg_temp.check(not exists (select 1 from public.groups where id = pg_temp.id('g')), 'the last member out deletes the group');
select pg_temp.check(not exists (select 1 from public.posts where group_id is not null and id = pg_temp.id('p1')), 'and its posts');

-- ---------------------------------------------------------------- anon
set local role anon;
select pg_temp.check(pg_temp.fails($q$select 1 from public.groups$q$), 'anon cannot read groups');
select pg_temp.check(pg_temp.fails($q$select public.my_groups()$q$), 'anon cannot call group functions');

rollback;
