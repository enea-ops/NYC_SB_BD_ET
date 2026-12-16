-- Invite people to an event by email, all at once with the app.
--
-- Each email invite gets its own secret link (…/?invite=<token>). The link opens a guest
-- page that works without an account: event details, an RSVP, and the potluck sign-up by
-- name. Nothing about the event is public: only someone holding the token can see it, and
-- guests never see each other's email addresses. If the guest signs up (or is already
-- signed in) the invite turns into a normal in-app guest spot, keeping their RSVP and dishes.
--
-- Not anonymous sign-in (that was removed on purpose): guests here have no session at all,
-- and every guest action goes through a security definer function that checks the token.

create table public.event_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  email text check (email is null or (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')),
  name text check (name is null or char_length(btrim(name)) between 1 and 60),
  -- two random uuids, 244 random bits: not guessable
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  rsvp text not null default 'invited' check (rsvp in ('invited','going','maybe','declined')),
  joined_user uuid references auth.users(id) on delete set null,
  joined_at timestamptz,
  emailed_at timestamptz,
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  unique (event_id, email)
);
create index event_invites_joined_idx on public.event_invites(joined_user);

-- No direct access for anyone: hosts and guests go through the functions below.
alter table public.event_invites enable row level security;
revoke all on public.event_invites from anon, authenticated;

-- A guest without an account can claim a dish by name.
alter table public.event_dishes add column claimed_invite uuid references public.event_invites(id) on delete set null;
alter table public.event_dishes add constraint event_dishes_one_claimer check (claimed_by is null or claimed_invite is null);
create index event_dishes_invite_idx on public.event_dishes(claimed_invite);

-- In-app dish adds can't pretend to be an email guest's claim.
drop policy if exists "host and guests add dishes" on public.event_dishes;
create policy "host and guests add dishes" on public.event_dishes for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.can_see_event(event_id))
              and (claimed_by is null or claimed_by = (select auth.uid())) and claimed_invite is null);

-- Notifications from guests without an account have no actor, so carry the name they gave.
alter table public.notifications add column guest_name text check (char_length(guest_name) <= 60);

-- ---------------------------------------------------------------------
-- Dish claims now have two kinds of claimer
-- ---------------------------------------------------------------------
create or replace function public.claim_dish(p_dish uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare eid uuid; n int;
begin
  select event_id into eid from public.event_dishes where id = p_dish;
  if eid is null or not private.can_see_event(eid) then raise exception 'Dish not found'; end if;
  update public.event_dishes set claimed_by = auth.uid(), claimed_at = now()
   where id = p_dish and claimed_by is null and claimed_invite is null;
  get diagnostics n = row_count;
  return n = 1;
end $$;

create or replace function public.unclaim_dish(p_dish uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare eid uuid;
begin
  select event_id into eid from public.event_dishes where id = p_dish;
  if eid is null or not private.can_see_event(eid) then raise exception 'Dish not found'; end if;
  update public.event_dishes set claimed_by = null, claimed_invite = null, claimed_at = null
   where id = p_dish and (claimed_by = auth.uid() or private.is_host(eid));
end $$;

create or replace function public.my_events()
returns table (id uuid, kind text, title text, starts_at timestamptz, neighborhood_label text,
               host_handle text, is_host boolean, my_rsvp text, dishes int, open_dishes int, going int)
language sql stable security definer set search_path = ''
as $$
  select e.id, e.kind, e.title, e.starts_at, n.label, h.handle, e.host_id = auth.uid(),
         (select g.rsvp from public.event_guests g where g.event_id = e.id and g.user_id = auth.uid()),
         (select count(*)::int from public.event_dishes d where d.event_id = e.id),
         (select count(*)::int from public.event_dishes d where d.event_id = e.id and d.claimed_by is null and d.claimed_invite is null),
         (select count(*)::int from public.event_guests g where g.event_id = e.id and g.rsvp = 'going')
           + (select count(*)::int from public.event_invites i where i.event_id = e.id and i.joined_user is null and i.rsvp = 'going')
  from public.events e
  join public.profiles h on h.user_id = e.host_id
  left join public.neighborhoods n on n.slug = e.neighborhood
  where private.can_see_event(e.id)
  order by e.starts_at;
$$;

-- The guest's name for the sign-up sheet: the name they gave, else the part of the email
-- before the @ (host only ever sees the full address).
create or replace function private.invite_label(i public.event_invites)
returns text language sql immutable set search_path = ''
as $$ select coalesce(nullif(btrim(i.name), ''), split_part(i.email, '@', 1), 'Guest'); $$;

create or replace function public.event_detail(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid(); e public.events; host boolean;
begin
  if not private.can_see_event(p_event) then raise exception 'Event not found'; end if;
  select * into e from public.events where id = p_event;
  host := e.host_id = me;
  return jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at, 'details', e.details,
    'neighborhood', e.neighborhood,
    'neighborhood_label', (select label from public.neighborhoods where slug = e.neighborhood),
    'is_host', host,
    'host', (select jsonb_build_object('handle', handle, 'display_name', display_name) from public.profiles where user_id = e.host_id),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'display_name', p.display_name, 'rsvp', g.rsvp, 'is_me', g.user_id = me) order by p.handle)
                        from public.event_guests g join public.profiles p on p.user_id = g.user_id where g.event_id = e.id), '[]'::jsonb),
    -- People invited by email who haven't joined the app. Only the host sees addresses and links.
    'email_guests', coalesce((select jsonb_agg(
                        case when host then jsonb_build_object('id', i.id, 'name', private.invite_label(i), 'email', i.email, 'rsvp', i.rsvp,
                                                               'token', i.token, 'emailed_at', i.emailed_at)
                             else jsonb_build_object('id', i.id, 'name', private.invite_label(i), 'rsvp', i.rsvp) end
                        order by i.created_at)
                        from public.event_invites i where i.event_id = e.id and i.joined_user is null), '[]'::jsonb),
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', d.id, 'label', d.label, 'course', d.course, 'recipe_id', d.recipe_id, 'recipe_title', d.recipe_title,
                          'note', d.note, 'claimed_by', coalesce(cp.handle, case when ci.id is not null then private.invite_label(ci) end),
                          'claimed_by_guest', ci.id is not null, 'mine', d.claimed_by = me,
                          'can_remove', host or (d.created_by = me and (d.claimed_by is null or d.claimed_by = me) and d.claimed_invite is null))
                          order by array_position(array['main','side','salad','dessert','drink','snack','supplies'], d.course), d.created_at)
                        from public.event_dishes d
                        left join public.profiles cp on cp.user_id = d.claimed_by
                        left join public.event_invites ci on ci.id = d.claimed_invite
                        where d.event_id = e.id), '[]'::jsonb));
end $$;

create or replace function public.event_to_list(p_event uuid, p_household uuid, p_scope text default 'mine')
returns int language plpgsql security definer set search_path = ''
as $$
declare d record; n int := 0; added int;
begin
  perform private.assert_member(p_household);
  if not private.can_see_event(p_event) then raise exception 'Event not found'; end if;
  if p_scope = 'open' and not private.is_host(p_event) then raise exception 'Only the host can take on open dishes'; end if;
  for d in
    select x.label, x.recipe_id, r.household_id as rh, r.id as rid
    from public.event_dishes x left join public.recipes r on r.id = x.recipe_id
    where x.event_id = p_event
      and case when p_scope = 'open' then x.claimed_by is null and x.claimed_invite is null else x.claimed_by = auth.uid() end
  loop
    if d.rid is not null and (d.rh is null or private.is_member(d.rh)) then
      added := public.add_missing_to_list(p_household, d.rid);
      n := n + coalesce(added, 0);
    else
      perform public.add_to_list(p_household, d.label, null, (select title from public.events where id = p_event));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- Host side
-- ---------------------------------------------------------------------
-- Add email invites: p_invites = [{"email": "...", "name": "..."}]. Returns every invite on
-- the event (new and old) so the app can email the new ones and show the links.
create or replace function public.invite_by_email(p_event uuid, p_invites jsonb)
returns table (id uuid, email text, name text, token text, is_new boolean)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare me uuid := private.assert_profile(); x jsonb; em text; nm text; today int; total int; iid uuid; ids uuid[] := '{}';
begin
  if not private.is_host(p_event) then raise exception 'Only the host can invite'; end if;
  if jsonb_typeof(p_invites) <> 'array' or jsonb_array_length(p_invites) = 0 then raise exception 'Add at least one email'; end if;
  if jsonb_array_length(p_invites) > 50 then raise exception 'Invite up to 50 people at a time'; end if;
  for x in select * from jsonb_array_elements(p_invites) loop
    em := lower(btrim(x->>'email'));
    nm := nullif(left(btrim(coalesce(x->>'name', '')), 60), '');
    if em is null or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(em) > 254 then
      raise exception '"%" doesn''t look like an email address', coalesce(x->>'email', '');
    end if;
    insert into public.event_invites as i (event_id, email, name) values (p_event, em, nm)
      on conflict (event_id, email) do update set name = coalesce(excluded.name, i.name)
      returning i.id into iid;
    ids := ids || iid;
  end loop;
  select count(*) into total from public.event_invites where event_id = p_event;
  if total > 150 then raise exception 'An event can have up to 150 email invites'; end if;
  -- Keep the app from being used to blast email: 300 new invites a day per host.
  select count(*) into today from public.event_invites i join public.events e on e.id = i.event_id
   where e.host_id = me and i.created_at > now() - interval '1 day';
  if today > 300 then raise exception 'That''s a lot of invites for one day. Try again tomorrow'; end if;
  return query
    select i.id, i.email, i.name, i.token, i.created_at = now()
    from public.event_invites i where i.id = any(ids) order by i.created_at, i.email;
end $$;

-- What the email needs, for the host's own invites. Used by the event-invite Edge Function
-- with the host's session, so it can't be used to email anyone else's guests.
create or replace function public.invite_email_payload(p_ids uuid[])
returns table (id uuid, email text, name text, token text, event_id uuid, event_title text, kind text,
               starts_at timestamptz, neighborhood_label text, host_name text, emailed_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.email, i.name, i.token, e.id, e.title, e.kind, e.starts_at, n.label,
         coalesce(nullif(btrim(p.display_name), ''), '@' || p.handle), i.emailed_at
  from public.event_invites i
  join public.events e on e.id = i.event_id
  join public.profiles p on p.user_id = e.host_id
  left join public.neighborhoods n on n.slug = e.neighborhood
  where i.id = any(p_ids) and i.email is not null and i.joined_user is null
    and e.host_id = auth.uid() and private.is_permanent_user()
  limit 50;
$$;

create or replace function public.mark_invites_emailed(p_ids uuid[])
returns int language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  update public.event_invites i set emailed_at = now()
    from public.events e
   where e.id = i.event_id and i.id = any(p_ids) and e.host_id = auth.uid() and private.is_permanent_user();
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.remove_email_invite(p_invite uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare eid uuid;
begin
  select event_id into eid from public.event_invites where id = p_invite;
  if eid is null or not private.is_host(eid) then raise exception 'Invite not found'; end if;
  delete from public.event_invites where id = p_invite;  -- their dish claims open up again
end $$;

-- ---------------------------------------------------------------------
-- Guest side: anyone holding the link, signed in or not
-- ---------------------------------------------------------------------
create or replace function private.invite_by_token(p_token text)
returns public.event_invites language sql stable security definer set search_path = ''
as $$ select * from public.event_invites where token = p_token and char_length(p_token) = 64; $$;

create or replace function public.guest_event(p_token text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare i public.event_invites := private.invite_by_token(p_token); e public.events;
begin
  if i.id is null then return null; end if;
  select * into e from public.events where id = i.event_id;
  return jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at, 'details', e.details,
    'neighborhood_label', (select label from public.neighborhoods where slug = e.neighborhood),
    'host', (select jsonb_build_object('handle', handle, 'display_name', display_name) from public.profiles where user_id = e.host_id),
    'is_past', e.starts_at < now() - interval '12 hours',
    'me', jsonb_build_object('name', i.name, 'suggested_name', private.invite_label(i), 'rsvp', i.rsvp, 'joined', i.joined_user is not null,
                             'joined_me', i.joined_user is not null and i.joined_user = auth.uid()),
    'going', (select count(*) from public.event_guests g where g.event_id = e.id and g.rsvp = 'going')
             + (select count(*) from public.event_invites x where x.event_id = e.id and x.joined_user is null and x.rsvp = 'going')
             + 1,
    -- First names only on the sheet: no handles, no emails
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', d.id, 'label', d.label, 'course', d.course, 'recipe_title', d.recipe_title,
                          'taken', d.claimed_by is not null or d.claimed_invite is not null,
                          'by', case when d.claimed_invite = i.id then 'you'
                                     when d.claimed_invite is not null then split_part(private.invite_label(ci), ' ', 1)
                                     when d.claimed_by is not null then split_part(coalesce(nullif(btrim(cp.display_name), ''), cp.handle), ' ', 1) end,
                          'mine', d.claimed_invite = i.id)
                          order by array_position(array['main','side','salad','dessert','drink','snack','supplies'], d.course), d.created_at)
                        from public.event_dishes d
                        left join public.profiles cp on cp.user_id = d.claimed_by
                        left join public.event_invites ci on ci.id = d.claimed_invite
                        where d.event_id = e.id), '[]'::jsonb));
end $$;

-- Guard for guest actions: the link must be valid, not yet turned into an account, and the
-- event not over.
create or replace function private.guest_invite(p_token text)
returns public.event_invites language plpgsql stable security definer set search_path = ''
as $$
declare i public.event_invites := private.invite_by_token(p_token);
begin
  if i.id is null then raise exception 'This invite link isn''t valid anymore'; end if;
  if i.joined_user is not null then raise exception 'This invite is linked to an account now. Open the event in the app'; end if;
  if (select starts_at from public.events where id = i.event_id) < now() - interval '12 hours' then
    raise exception 'This event is over';
  end if;
  return i;
end $$;

create or replace function public.guest_rsvp(p_token text, p_rsvp text, p_name text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); nm text := nullif(left(btrim(coalesce(p_name, '')), 60), '');
begin
  if p_rsvp not in ('going','maybe','declined') then raise exception 'Pick going, maybe or can''t make it'; end if;
  update public.event_invites set rsvp = p_rsvp, name = coalesce(nm, name), answered_at = now() where id = i.id;
  if p_rsvp is distinct from i.rsvp then
    insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
    select e.host_id, null, 'rsvp', e.id, p_rsvp, coalesce(nm, private.invite_label(i)) from public.events e where e.id = i.event_id;
  end if;
end $$;

create or replace function public.guest_claim_dish(p_token text, p_dish uuid, p_name text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); n int; lbl text; nm text := nullif(left(btrim(coalesce(p_name, '')), 60), '');
begin
  if nm is not null then update public.event_invites set name = nm where id = i.id; i.name := nm; end if;
  if (select count(*) from public.event_dishes where claimed_invite = i.id) >= 5 then raise exception 'That''s plenty! Up to 5 dishes each'; end if;
  update public.event_dishes set claimed_invite = i.id, claimed_at = now()
   where id = p_dish and event_id = i.event_id and claimed_by is null and claimed_invite is null
   returning label into lbl;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
    select e.host_id, null, 'dish_claimed', e.id, lbl, private.invite_label(i) from public.events e where e.id = i.event_id;
  end if;
  return n = 1;
end $$;

create or replace function public.guest_unclaim_dish(p_token text, p_dish uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token);
begin
  update public.event_dishes set claimed_invite = null, claimed_at = null where id = p_dish and claimed_invite = i.id;
end $$;

-- "I'll bring something else": a new dish, already claimed by the guest. It's created in the
-- host's name since the guest has no account; the host can remove it like any other dish.
create or replace function public.guest_add_dish(p_token text, p_label text, p_course text default 'side', p_name text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); l text := left(btrim(coalesce(p_label, '')), 60);
        nm text := nullif(left(btrim(coalesce(p_name, '')), 60), '');
begin
  if l = '' then raise exception 'Name the dish'; end if;
  if p_course not in ('main','side','salad','dessert','drink','snack','supplies') then p_course := 'side'; end if;
  if nm is not null then update public.event_invites set name = nm where id = i.id; i.name := nm; end if;
  if (select count(*) from public.event_dishes where claimed_invite = i.id) >= 5 then raise exception 'That''s plenty! Up to 5 dishes each'; end if;
  if (select count(*) from public.event_dishes where event_id = i.event_id) >= 80 then raise exception 'The sign-up sheet is full'; end if;
  insert into public.event_dishes(event_id, label, course, created_by, claimed_invite, claimed_at)
  select i.event_id, l, p_course, e.host_id, i.id, now() from public.events e where e.id = i.event_id;
  insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
  select e.host_id, null, 'dish_claimed', e.id, l, private.invite_label(i) from public.events e where e.id = i.event_id;
end $$;

-- Signed in (or just signed up) with the link: become a normal guest, keeping the RSVP and
-- the dishes. The link is the invitation, so it works with whichever email they use.
create or replace function public.accept_event_invite(p_token text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); i public.event_invites := private.invite_by_token(p_token); hid uuid;
begin
  if i.id is null then raise exception 'This invite link isn''t valid anymore'; end if;
  if i.joined_user is not null and i.joined_user <> me then raise exception 'This invite was already used by another account'; end if;
  select host_id into hid from public.events where id = i.event_id;
  if hid = me then return i.event_id; end if;
  if private.blocked_between(hid, me) then raise exception 'This invite link isn''t valid anymore'; end if;
  if i.joined_user is null then
    insert into public.event_guests(event_id, user_id, rsvp) values (i.event_id, me, i.rsvp)
      on conflict (event_id, user_id) do nothing;
    update public.event_dishes set claimed_by = me, claimed_invite = null where claimed_invite = i.id;
    update public.event_invites set joined_user = me, joined_at = now() where id = i.id;
  end if;
  return i.event_id;
end $$;

-- ---------------------------------------------------------------------
-- Notifications carry the guest's name when there's no account behind it
-- ---------------------------------------------------------------------
drop function public.my_notifications(int);
create function public.my_notifications(p_limit int default 40)
returns table (id bigint, type text, created_at timestamptz, read boolean, actor_handle text, actor_name text,
               post_id uuid, post_title text, event_id uuid, event_title text, detail text, guest_name text)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.type, n.created_at, n.read_at is not null, a.handle, a.display_name,
         n.post_id, p.title, n.event_id, e.title, n.detail, n.guest_name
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
-- Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.claim_dish(uuid)', 'public.unclaim_dish(uuid)', 'public.my_events()', 'public.event_detail(uuid)',
    'public.event_to_list(uuid,uuid,text)', 'public.my_notifications(int)',
    'public.invite_by_email(uuid,jsonb)', 'public.invite_email_payload(uuid[])', 'public.mark_invites_emailed(uuid[])',
    'public.remove_email_invite(uuid)', 'public.accept_event_invite(text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- The guest page: open to the link holder with or without an account
  foreach f in array array[
    'public.guest_event(text)', 'public.guest_rsvp(text,text,text)', 'public.guest_claim_dish(text,uuid,text)',
    'public.guest_unclaim_dish(text,uuid)', 'public.guest_add_dish(text,text,text,text)'] loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  foreach f in array array[
    'private.invite_label(public.event_invites)', 'private.invite_by_token(text)', 'private.guest_invite(text)'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
