-- Community groups: small circles of people who cook together (a building, a CSA pickup,
-- a parents' group, a supper club). Members get a group feed, can share posts into it,
-- and a host can invite the whole group to an event at once.
--
-- Privacy rules, enforced here and not in the app:
--  * A group is private by default: it can't be found, and people join only by invite.
--    An owner can list it, so it shows in Find groups and people can ask to join; an owner
--    approves each request. Listing shows only the name, about line, neighborhood and size.
--  * Posts in a group are readable only by its current members (and the author), whatever
--    the author's profile settings. They never show in the main feed or on a profile.
--  * A member can invite only people they're already connected to: people they follow,
--    people who follow them, their household, or people in another group with them.
--  * Sharing someone else's post into a group is allowed only for public posts from public
--    profiles, so a followers-only post can't be passed on to people the author didn't pick.
--  * Blocks still win: a blocked person's posts are hidden from you in every group, and
--    neither of you can invite the other.
--  * Everything goes through security definer RPCs; members can't write membership rows directly.

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  about text check (char_length(about) <= 280),
  is_listed boolean not null default false,
  neighborhood text references public.neighborhoods(slug),
  created_by uuid references public.profiles(user_id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index groups_created_by_idx on public.groups(created_by);
create index groups_neighborhood_idx on public.groups(neighborhood);
create index groups_listed_idx on public.groups(is_listed) where is_listed;
create trigger groups_touch before update on public.groups
  for each row execute function private.touch_updated_at();

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  status text not null default 'member' check (status in ('invited','requested','member')),
  invited_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  joined_at timestamptz,
  primary key (group_id, user_id),
  check (role = 'member' or status = 'member')
);
create index group_members_user_idx on public.group_members(user_id, status);
create index group_members_group_idx on public.group_members(group_id, status);
create index group_members_invited_by_idx on public.group_members(invited_by);

-- Group posts: audience 'group' with a group_id, and nothing else.
alter table public.posts add column group_id uuid references public.groups(id) on delete cascade;
create index posts_group_idx on public.posts(group_id, created_at desc) where group_id is not null;
alter table public.posts drop constraint if exists posts_audience_check;
alter table public.posts add constraint posts_audience_check check (audience in ('followers','public','group'));
alter table public.posts add constraint posts_group_audience_check check ((group_id is null) = (audience <> 'group'));

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function private.is_group_member(gid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.group_members where group_id = gid and user_id = (select auth.uid()) and status = 'member');
$$;

create or replace function private.is_group_owner(gid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.group_members where group_id = gid and user_id = (select auth.uid()) and role = 'owner');
$$;

-- Already connected: a follow either way, the same household, or a group in common.
create or replace function private.connected(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not private.blocked_between(a, b) and (
    private.is_follower(a, b) or private.is_follower(b, a)
    or exists (select 1 from public.household_members x join public.household_members y using (household_id)
               where x.user_id = a and y.user_id = b)
    or exists (select 1 from public.group_members x join public.group_members y using (group_id)
               where x.user_id = a and y.user_id = b and x.status = 'member' and y.status = 'member'));
$$;

-- Group posts stay out of every non-group path: only the author sees them through this check.
create or replace function private.can_view_post(author uuid, audience text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and (
    author = (select auth.uid())
    or (audience <> 'group'
        and not private.blocked_between(author, (select auth.uid()))
        and (private.is_follower((select auth.uid()), author)
             or (audience = 'public' and exists (select 1 from public.profiles p
                                                 where p.user_id = author and p.is_public))))
  );
$$;

-- A group post: current members, unless a block stands between them and the author.
create or replace function private.can_view_group_post(gid uuid, author uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select author = (select auth.uid())
      or (private.is_group_member(gid) and not private.blocked_between(author, (select auth.uid())));
$$;

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.groups enable row level security;
alter table public.group_members enable row level security;

-- Members, plus people invited or asking to join (so they can see what they're joining).
create policy "members see group" on public.groups for select to authenticated
  using ((select private.is_permanent_user()) and exists (
    select 1 from public.group_members m where m.group_id = groups.id and m.user_id = (select auth.uid())));
create policy "owners edit group" on public.groups for update to authenticated
  using ((select private.is_group_owner(id))) with check ((select private.is_group_owner(id)));
create policy "owners delete group" on public.groups for delete to authenticated
  using ((select private.is_group_owner(id)));
revoke insert, update on public.groups from authenticated;
grant update (name, about, is_listed, neighborhood) on public.groups to authenticated;

-- Your own rows; members see who's in; owners also see invites and requests.
create policy "see group members" on public.group_members for select to authenticated
  using ((select private.is_permanent_user()) and (
    user_id = (select auth.uid())
    or (status = 'member' and (select private.is_group_member(group_id)))
    or (select private.is_group_owner(group_id))));
revoke insert, update, delete on public.group_members from authenticated;

drop policy if exists "visible posts" on public.posts;
create policy "visible posts" on public.posts for select to authenticated
  using (case when group_id is null then (select private.can_view_post(author_id, audience))
              else (select private.can_view_group_post(group_id, author_id)) end);

revoke all on public.groups, public.group_members from anon;

-- ---------------------------------------------------------------------
-- Notifications for invites and requests
-- ---------------------------------------------------------------------
alter table public.notifications add column group_id uuid references public.groups(id) on delete cascade;
create index notifications_group_idx on public.notifications(group_id);
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated',
  'recipe_submitted','recipe_approved','recipe_rejected',
  'group_invite','group_request','group_accepted'));

create or replace function private.notify_group(recipient uuid, actor uuid, t text, gid uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications(user_id, actor_id, type, group_id, detail)
  select recipient, actor, t, gid, (select left(name, 140) from public.groups where id = gid)
  where recipient is not null and recipient is distinct from actor
    and not private.blocked_between(recipient, actor);
$$;

drop function if exists public.my_notifications(int);
create function public.my_notifications(p_limit int default 40)
returns table (id bigint, type text, created_at timestamptz, read boolean, actor_handle text, actor_name text,
               post_id uuid, post_title text, event_id uuid, event_title text, detail text, guest_name text, group_id uuid)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.type, n.created_at, n.read_at is not null, a.handle, a.display_name,
         n.post_id, p.title, n.event_id, e.title, n.detail, n.guest_name, n.group_id
  from public.notifications n
  left join public.profiles a on a.user_id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.events e on e.id = n.event_id
  where n.user_id = auth.uid() and private.is_permanent_user()
    and (n.actor_id is null or not private.blocked_between(n.actor_id, auth.uid()))
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;

-- ---------------------------------------------------------------------
-- Making, joining and leaving groups
-- ---------------------------------------------------------------------
create or replace function public.create_group(p_name text, p_about text default null,
  p_listed boolean default false, p_neighborhood text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); gid uuid;
begin
  if (select count(*) from public.group_members where user_id = me) >= 30 then
    raise exception 'You can be in up to 30 groups';
  end if;
  insert into public.groups(name, about, is_listed, neighborhood, created_by)
  values (btrim(p_name), nullif(btrim(p_about), ''), coalesce(p_listed, false), nullif(p_neighborhood, ''), me)
  returning id into gid;
  insert into public.group_members(group_id, user_id, role, status, joined_at) values (gid, me, 'owner', 'member', now());
  return gid;
end $$;

-- Any member can invite someone they're connected to. Inviting someone who asked to join
-- lets them in when an owner does it.
create or replace function public.invite_to_group(p_group uuid, p_handle text)
returns text language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid := private.user_by_handle(p_handle); st text;
begin
  if not private.is_group_member(p_group) then raise exception 'Only members can invite'; end if;
  if them is null or them = me then raise exception 'No one with that handle'; end if;
  select status into st from public.group_members where group_id = p_group and user_id = them;
  if st = 'member' or st = 'invited' then return st; end if;
  if st = 'requested' then
    if not private.is_group_owner(p_group) then return st; end if;
    update public.group_members set status = 'member', joined_at = now(), invited_by = me
     where group_id = p_group and user_id = them;
    perform private.notify_group(them, me, 'group_accepted', p_group);
    return 'member';
  end if;
  if not private.connected(me, them) then
    raise exception 'You can invite people you follow, people who follow you, your household, or people in your other groups';
  end if;
  if (select count(*) from public.group_members where group_id = p_group) >= 200 then
    raise exception 'Groups can have up to 200 people';
  end if;
  insert into public.group_members(group_id, user_id, status, invited_by) values (p_group, them, 'invited', me);
  perform private.notify_group(them, me, 'group_invite', p_group);
  return 'invited';
end $$;

create or replace function public.respond_group_invite(p_group uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile();
begin
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = me and status = 'invited') then
    raise exception 'No invite to answer';
  end if;
  if p_accept then
    if (select count(*) from public.group_members where user_id = me and status = 'member') >= 30 then
      raise exception 'You can be in up to 30 groups';
    end if;
    update public.group_members set status = 'member', joined_at = now() where group_id = p_group and user_id = me;
  else
    delete from public.group_members where group_id = p_group and user_id = me;
  end if;
end $$;

-- Ask to join a listed group. If you were already invited, you're in.
create or replace function public.request_to_join(p_group uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); st text; o uuid;
begin
  select status into st from public.group_members where group_id = p_group and user_id = me;
  if st = 'invited' then perform public.respond_group_invite(p_group, true); return 'member'; end if;
  if st is not null then return st; end if;
  if not exists (select 1 from public.groups where id = p_group and is_listed) then raise exception 'Group not found'; end if;
  if exists (select 1 from public.group_members m where m.group_id = p_group and m.role = 'owner'
             and private.blocked_between(m.user_id, me)) then
    raise exception 'Group not found';
  end if;
  if (select count(*) from public.group_members where user_id = me) >= 30 then raise exception 'You can be in up to 30 groups'; end if;
  insert into public.group_members(group_id, user_id, status) values (p_group, me, 'requested');
  for o in select user_id from public.group_members where group_id = p_group and role = 'owner' loop
    perform private.notify_group(o, me, 'group_request', p_group);
  end loop;
  return 'requested';
end $$;

create or replace function public.respond_join_request(p_group uuid, p_handle text, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid;
begin
  if not private.is_group_owner(p_group) then raise exception 'Only an owner can answer requests'; end if;
  select user_id into them from public.profiles where handle = lower(btrim(p_handle));
  if not exists (select 1 from public.group_members where group_id = p_group and user_id = them and status = 'requested') then
    raise exception 'No request from that person';
  end if;
  if p_accept then
    update public.group_members set status = 'member', joined_at = now() where group_id = p_group and user_id = them;
    perform private.notify_group(them, me, 'group_accepted', p_group);
  else
    delete from public.group_members where group_id = p_group and user_id = them;
  end if;
end $$;

-- Leave (or cancel your request). The last owner out hands the group to the longest-standing
-- member; the last member out deletes the group and its posts.
create or replace function public.leave_group(p_group uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); next_owner uuid;
begin
  delete from public.group_members where group_id = p_group and user_id = me;
  if not exists (select 1 from public.group_members where group_id = p_group and status = 'member') then
    delete from public.groups where id = p_group;
    return;
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group and role = 'owner') then
    select user_id into next_owner from public.group_members
     where group_id = p_group and status = 'member' order by joined_at nulls last, created_at limit 1;
    update public.group_members set role = 'owner' where group_id = p_group and user_id = next_owner;
  end if;
end $$;

-- Owners remove members or cancel invites. Other owners stay (they can leave themselves).
create or replace function public.remove_from_group(p_group uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid;
begin
  if not private.is_group_owner(p_group) then raise exception 'Only an owner can remove people'; end if;
  select user_id into them from public.profiles where handle = lower(btrim(p_handle));
  if them is null or them = me then raise exception 'No one with that handle'; end if;
  if exists (select 1 from public.group_members where group_id = p_group and user_id = them and role = 'owner') then
    raise exception 'Owners can leave on their own, but can''t be removed';
  end if;
  delete from public.group_members where group_id = p_group and user_id = them;
end $$;

create or replace function public.make_group_owner(p_group uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare them uuid;
begin
  perform private.assert_profile();
  if not private.is_group_owner(p_group) then raise exception 'Only an owner can do that'; end if;
  select user_id into them from public.profiles where handle = lower(btrim(p_handle));
  update public.group_members set role = 'owner' where group_id = p_group and user_id = them and status = 'member';
  if not found then raise exception 'They need to join first'; end if;
end $$;

-- ---------------------------------------------------------------------
-- Reading groups
-- ---------------------------------------------------------------------
-- Your groups, invites and requests.
create or replace function public.my_groups()
returns table (id uuid, name text, about text, is_listed boolean, neighborhood_label text,
               role text, status text, members int, requests int, last_post_at timestamptz, invited_by_handle text)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.about, g.is_listed, n.label, m.role, m.status,
         (select count(*)::int from public.group_members x where x.group_id = g.id and x.status = 'member'),
         case when m.role = 'owner' then (select count(*)::int from public.group_members x where x.group_id = g.id and x.status = 'requested') else 0 end,
         case when m.status = 'member' then (select max(p.created_at) from public.posts p where p.group_id = g.id) end,
         (select i.handle from public.profiles i where i.user_id = m.invited_by and m.status = 'invited')
  from public.group_members m
  join public.groups g on g.id = m.group_id
  left join public.neighborhoods n on n.slug = g.neighborhood
  where m.user_id = auth.uid() and private.is_permanent_user()
  order by (m.status = 'invited') desc, (m.status = 'member') desc, g.name;
$$;

-- Listed groups you're not in, by name or about line (or the biggest ones with no query).
create or replace function public.find_groups(p_query text default null, p_neighborhood text default null)
returns table (id uuid, name text, about text, neighborhood_label text, members int, my_status text)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.about, n.label,
         (select count(*)::int from public.group_members x where x.group_id = g.id and x.status = 'member') as members,
         (select m.status from public.group_members m where m.group_id = g.id and m.user_id = auth.uid())
  from public.groups g
  left join public.neighborhoods n on n.slug = g.neighborhood
  where private.is_permanent_user() and g.is_listed
    and not exists (select 1 from public.group_members m where m.group_id = g.id and m.user_id = auth.uid() and m.status = 'member')
    and not exists (select 1 from public.group_members o where o.group_id = g.id and o.role = 'owner'
                    and private.blocked_between(o.user_id, auth.uid()))
    and (coalesce(btrim(p_query), '') = '' or g.name ilike '%' || btrim(p_query) || '%' or g.about ilike '%' || btrim(p_query) || '%')
    and (p_neighborhood is null or g.neighborhood = p_neighborhood)
  order by members desc, g.name
  limit 30;
$$;

-- One group. Members get the member list (owners also see invites and requests);
-- people invited, asking, or browsing a listed group get the outside view only.
create or replace function public.group_detail(p_group uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid(); g public.groups; mine public.group_members; owner boolean;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into g from public.groups where id = p_group;
  select * into mine from public.group_members where group_id = p_group and user_id = me;
  if g.id is null or (mine.user_id is null and not g.is_listed) then raise exception 'Group not found'; end if;
  owner := mine.role = 'owner';
  return jsonb_build_object(
    'id', g.id, 'name', g.name, 'about', g.about, 'is_listed', g.is_listed, 'neighborhood', g.neighborhood,
    'neighborhood_label', (select label from public.neighborhoods where slug = g.neighborhood),
    'my_role', mine.role, 'my_status', mine.status,
    'members_count', (select count(*) from public.group_members where group_id = g.id and status = 'member'),
    'invited_by', (select jsonb_build_object('handle', p.handle, 'display_name', p.display_name)
                   from public.profiles p where p.user_id = mine.invited_by and mine.status = 'invited'),
    'members', case when mine.status = 'member' then coalesce((
      select jsonb_agg(jsonb_build_object('handle', p.handle, 'display_name', p.display_name, 'role', m.role,
                                          'status', m.status, 'is_me', m.user_id = me)
                       order by (m.status = 'member') desc, (m.role = 'owner') desc, p.display_name nulls last, p.handle)
      from public.group_members m join public.profiles p on p.user_id = m.user_id
      where m.group_id = g.id and (m.status = 'member' or owner or m.invited_by = me)), '[]'::jsonb) end);
end $$;

-- Posts in one group, newest first. Same columns as get_feed so the app reuses its post cards.
create or replace function public.group_feed(p_group uuid, p_before timestamptz default null, p_limit int default 30)
returns table (
  id uuid, kind text, title text, body text, payload jsonb, tags text[],
  neighborhood text, neighborhood_label text, market text, audience text, created_at timestamptz,
  author_handle text, author_name text, like_count bigint, liked_by_me boolean, is_mine boolean)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.kind, p.title, p.body, p.payload, p.tags,
         p.neighborhood, n.label, p.market, p.audience, p.created_at,
         a.handle, a.display_name,
         (select count(*) from public.post_likes l where l.post_id = p.id),
         exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = auth.uid()),
         p.author_id = auth.uid()
  from public.posts p
  join public.profiles a on a.user_id = p.author_id
  left join public.neighborhoods n on n.slug = p.neighborhood
  where p.group_id = p_group and private.is_group_member(p_group)
    and not private.blocked_between(p.author_id, auth.uid())
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

-- The main feed leaves group posts out: they live in their group.
create or replace function public.get_feed(
  p_scope text default 'following', p_handle text default null, p_tag text default null,
  p_neighborhood text default null, p_market text default null,
  p_before timestamptz default null, p_limit int default 30)
returns table (
  id uuid, kind text, title text, body text, payload jsonb, tags text[],
  neighborhood text, neighborhood_label text, market text, audience text, created_at timestamptz,
  author_handle text, author_name text, like_count bigint, liked_by_me boolean, is_mine boolean)
language sql stable security definer set search_path = ''
as $$
  with me as (select auth.uid() as uid),
  target as (select private.user_by_handle(p_handle) as uid)
  select p.id, p.kind, p.title, p.body, p.payload, p.tags,
         p.neighborhood, n.label, p.market, p.audience, p.created_at,
         a.handle, a.display_name,
         (select count(*) from public.post_likes l where l.post_id = p.id),
         exists (select 1 from public.post_likes l where l.post_id = p.id and l.user_id = me.uid),
         p.author_id = me.uid
  from public.posts p
  cross join me
  join public.profiles a on a.user_id = p.author_id
  left join public.neighborhoods n on n.slug = p.neighborhood
  where p.group_id is null
    and private.can_view_post(p.author_id, p.audience)
    and case coalesce(p_scope, 'following')
          when 'following' then p.author_id = me.uid or private.is_follower(me.uid, p.author_id)
          when 'discover' then p.audience = 'public' and a.is_public
          when 'mine' then p.author_id = me.uid
          when 'person' then p.author_id = (select uid from target)
          else false end
    and (p_tag is null or p.tags @> array[lower(p_tag)])
    and (p_neighborhood is null or p.neighborhood = p_neighborhood)
    and (p_market is null or p.market ilike p_market)
    and (p_before is null or p.created_at < p_before)
  order by p.created_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50);
$$;

-- ---------------------------------------------------------------------
-- Posting into a group
-- ---------------------------------------------------------------------
-- publish_post gains p_group: the same snapshot, posted into a group you're in.
drop function if exists public.publish_post(text, text, text, text[], text, text, text, uuid, bigint, jsonb);
create function public.publish_post(
  p_kind text, p_title text, p_body text default null, p_tags text[] default '{}',
  p_neighborhood text default null, p_market text default null, p_audience text default 'followers',
  p_household uuid default null, p_recipe bigint default null, p_pick jsonb default null, p_group uuid default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); snap jsonb := '{}'::jsonb; r public.recipes; pid uuid; n int;
begin
  if p_group is not null and not private.is_group_member(p_group) then raise exception 'Join the group first'; end if;
  if p_group is null and p_audience = 'group' then raise exception 'Pick a group'; end if;
  if p_kind = 'recipe' then
    select * into r from public.recipes where id = p_recipe;
    if r.id is null or r.household_id is null or not private.is_member(r.household_id) then
      raise exception 'Pick one of your own recipes to publish';
    end if;
    perform private.assert_shareable(r.id);
    snap := jsonb_build_object(
      'title', r.title, 'description', r.description, 'meal_type', r.meal_type,
      'minutes', r.minutes, 'servings', r.servings, 'cuisine', r.cuisine,
      'ingredients', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', ri.quantity) order by ri.position nulls last, i.name)
                      from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
                      where ri.recipe_id = r.id), '[]'::jsonb),
      'steps', to_jsonb(r.steps));
  elsif p_kind = 'list' then
    perform private.assert_member(p_household);
    snap := jsonb_build_object('items', coalesce((
      select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', s.quantity, 'category', i.category) order by i.category, i.name)
      from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id
      where s.household_id = p_household), '[]'::jsonb));
    if jsonb_array_length(snap->'items') = 0 then raise exception 'Your market list is empty'; end if;
  elsif p_kind = 'haul' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'pantry') is distinct from 'array' or jsonb_array_length(p_pick->'pantry') > 80 then
      raise exception 'Pick up to 80 things you bought';
    end if;
    snap := jsonb_build_object('items', coalesce((
      select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', p.quantity, 'category', i.category) order by i.category, i.name)
      from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
      where p.household_id = p_household
        and p.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'pantry') x)), '[]'::jsonb));
    if jsonb_array_length(snap->'items') = 0 then raise exception 'Pick at least one thing you bought'; end if;
  elsif p_kind = 'cooked' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'recipes') is distinct from 'array' or jsonb_array_length(p_pick->'recipes') > 10 then
      raise exception 'Pick up to 10 dishes';
    end if;
    snap := jsonb_build_object('dishes', coalesce((
      select jsonb_agg(private.post_dish(x, true) order by x.title)
      from public.recipes x
      where x.id in (select (e #>> '{}')::bigint from jsonb_array_elements(p_pick->'recipes') e)
        and (x.household_id is null or x.household_id = p_household)), '[]'::jsonb));
    if jsonb_array_length(snap->'dishes') = 0 then raise exception 'Pick at least one dish you cooked'; end if;
  elsif p_kind = 'plan' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'meals') is distinct from 'array' or jsonb_array_length(p_pick->'meals') > 60 then
      raise exception 'Pick up to 60 meals';
    end if;
    select count(*) into n from public.meal_plan m
      where m.household_id = p_household and m.day is not null
        and m.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'meals') x);
    if n = 0 then raise exception 'Pick at least one meal from your plan'; end if;
    snap := jsonb_build_object('meals', (
      select jsonb_agg(
               jsonb_build_object('day', m.day, 'meal', m.meal_type)
               || case when m.out_kind is not null then jsonb_build_object('out', m.out_kind)
                       else private.post_dish(rx, false) end
               order by m.day, array_position(array['breakfast','lunch','dinner','snack'], m.meal_type), m.created_at)
      from public.meal_plan m
      left join public.recipes rx on rx.id = m.recipe_id
      where m.household_id = p_household and m.day is not null
        and m.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'meals') x)));
  elsif p_kind <> 'note' then
    raise exception 'Unknown post type';
  end if;

  insert into public.posts(author_id, kind, title, body, payload, tags, neighborhood, market, audience, group_id)
  values (me, p_kind, btrim(p_title), nullif(btrim(p_body), ''), snap,
          coalesce(array(select distinct lower(btrim(t)) from unnest(p_tags) t where btrim(t) <> ''), '{}'),
          nullif(p_neighborhood, ''), nullif(btrim(p_market), ''),
          case when p_group is not null then 'group' else coalesce(nullif(p_audience, 'group'), 'followers') end, p_group)
  returning id into pid;
  return pid;
end $$;

-- Share a post you can see into one of your groups, as a copy credited to its author.
-- Yours: any of them. Someone else's: only a public post from a public profile.
create or replace function public.share_to_group(p_post uuid, p_group uuid, p_body text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); p public.posts; a public.profiles; pid uuid;
begin
  if not private.is_group_member(p_group) then raise exception 'Join the group first'; end if;
  select * into p from public.posts where id = p_post;
  if p.id is null then raise exception 'Post not found'; end if;
  select * into a from public.profiles where user_id = p.author_id;
  if p.author_id <> me and not (p.group_id is null and p.audience = 'public' and a.is_public
                                and not private.blocked_between(p.author_id, me)) then
    raise exception 'Only public posts from public profiles can be shared into a group';
  end if;
  if p.group_id = p_group then raise exception 'That post is already in this group'; end if;
  insert into public.posts(author_id, kind, title, body, payload, tags, neighborhood, market, audience, group_id)
  values (me, p.kind, p.title, coalesce(nullif(btrim(p_body), ''), p.body),
          p.payload - 'shared_from'
            || case when p.author_id <> me then jsonb_build_object('shared_from',
                 jsonb_build_object('handle', a.handle, 'display_name', a.display_name)) else '{}'::jsonb end,
          p.tags, p.neighborhood, p.market, 'group', p_group)
  returning id into pid;
  return pid;
end $$;

-- Plan-from-post works for group posts too.
create or replace function public.plan_from_post(p_post uuid, p_household uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare p public.posts; n int;
begin
  perform private.assert_member(p_household);
  select * into p from public.posts where id = p_post and kind in ('plan','cooked');
  if p.id is null or not (case when p.group_id is null then private.can_view_post(p.author_id, p.audience)
                               else private.can_view_group_post(p.group_id, p.author_id) end) then
    raise exception 'Post not found';
  end if;
  insert into public.meal_plan(household_id, recipe_id)
  select distinct p_household, r.id
  from jsonb_array_elements(coalesce(p.payload->'meals', p.payload->'dishes', '[]'::jsonb)) d
  join public.recipes r on r.id = (d->>'recipe_id')::bigint and r.household_id is null
  where not exists (select 1 from public.meal_plan t where t.household_id = p_household and t.day is null and t.recipe_id = r.id);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Events: invite a whole group, and group-mates count as connections
-- ---------------------------------------------------------------------
create or replace function public.invite_to_event(p_event uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid := private.user_by_handle(p_handle);
begin
  if not private.is_host(p_event) then raise exception 'Only the host can invite'; end if;
  if them is null or them = me then raise exception 'No one with that handle'; end if;
  if not private.connected(me, them) then
    raise exception 'You can invite people who follow you, people you follow, your household, or people in your groups';
  end if;
  insert into public.event_guests(event_id, user_id) values (p_event, them) on conflict do nothing;
end $$;

-- Invite every member of a group you're in. Returns how many new guests were added.
create or replace function public.invite_group_to_event(p_event uuid, p_group uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); n int;
begin
  if not private.is_host(p_event) then raise exception 'Only the host can invite'; end if;
  if not private.is_group_member(p_group) then raise exception 'You can only invite groups you''re in'; end if;
  insert into public.event_guests(event_id, user_id)
  select p_event, m.user_id from public.group_members m
  where m.group_id = p_group and m.status = 'member' and m.user_id <> me
    and not private.blocked_between(m.user_id, me)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.create_group(text,text,boolean,text)', 'public.invite_to_group(uuid,text)',
    'public.respond_group_invite(uuid,boolean)', 'public.request_to_join(uuid)',
    'public.respond_join_request(uuid,text,boolean)', 'public.leave_group(uuid)',
    'public.remove_from_group(uuid,text)', 'public.make_group_owner(uuid,text)',
    'public.my_groups()', 'public.find_groups(text,text)', 'public.group_detail(uuid)',
    'public.group_feed(uuid,timestamptz,int)', 'public.share_to_group(uuid,uuid,text)',
    'public.invite_group_to_event(uuid,uuid)', 'public.my_notifications(int)',
    'public.publish_post(text,text,text,text[],text,text,text,uuid,bigint,jsonb,uuid)',
    'public.get_feed(text,text,text,text,text,timestamptz,int)', 'public.plan_from_post(uuid,uuid)',
    'public.invite_to_event(uuid,text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'private.is_group_member(uuid)', 'private.is_group_owner(uuid)', 'private.connected(uuid,uuid)',
    'private.can_view_post(uuid,text)', 'private.can_view_group_post(uuid,uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  execute 'revoke execute on function private.notify_group(uuid,uuid,text,uuid) from public, anon, authenticated';
end $$;
