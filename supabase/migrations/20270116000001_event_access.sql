-- Who can join an event from its public page (…/?p=<token>).
--
-- The host picks one of three ways in:
--   open      anyone with the link can say they're coming and is on the guest list right away
--   approval  anyone with the link can ask to join; the host lets each person in or not
--   invite    the page is only an announcement; the host adds people (the default)
-- plus an optional guest limit with a waitlist, one optional question for guests ("Any
-- allergies?"), and whether the page says how many are coming.
--
-- People the host invites (by handle, group or email) never need approval and are never turned
-- away by the limit. Joining from the page doesn't need an account: a name and an email are enough.
--
-- Someone who asked and isn't in yet lives in event_requests, not on the guest list. So nothing
-- that reads the guest list (details, board, chat, alerts, the calendar feed, group needs) can
-- show them anything until the host says yes.

-- ---------------------------------------------------------------------
-- Settings
-- ---------------------------------------------------------------------
alter table public.events
  add column access text not null default 'invite' check (access in ('open','approval','invite')),
  add column capacity int check (capacity between 1 and 500),            -- guests, not counting the host
  add column join_question text check (char_length(btrim(join_question)) between 1 and 140),
  add column show_going boolean not null default true;

-- Links that are already out there let anyone who signs up join, so they stay that way.
update public.events e set access = 'open'
 where exists (select 1 from public.public_links l where l.event_id = e.id and l.revoked_at is null);

create table public.event_requests (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  name text check (char_length(btrim(name)) between 1 and 60),
  email text check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  answer text check (char_length(answer) <= 300),
  status text not null check (status in ('requested','waitlist','approved','declined')),
  -- For people without an account: opens their page now, and becomes their invite link once they're in
  token text unique check (token ~ '^[0-9a-f]{64}$'),
  invite_id uuid references public.event_invites(id) on delete set null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((user_id is null) = (token is not null)),
  check (user_id is not null or (name is not null and email is not null)),
  unique (event_id, user_id),
  unique (event_id, email)
);
create index event_requests_user_idx on public.event_requests(user_id) where user_id is not null;
create index event_requests_invite_idx on public.event_requests(invite_id) where invite_id is not null;
-- Reached only through the functions below
alter table public.event_requests enable row level security;
revoke all on public.event_requests from anon, authenticated;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated',
  'recipe_submitted','recipe_approved','recipe_rejected',
  'group_invite','group_request','group_accepted',
  'task_claimed','task_assigned','task_dropped',
  'use_soon','event_soon','meal_today','list_added','ran_out','receipt_ready',
  'join_request','join_waitlist','join_approved','join_declined'));

create or replace function private.alert_category(t text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when t = 'use_soon' then 'use_soon'
    when t = 'meal_today' then 'meal_plan'
    when t in ('list_added', 'ran_out', 'receipt_ready') then 'household'
    when t in ('event_soon', 'invite', 'rsvp', 'dish_claimed', 'event_message', 'event_updated',
               'task_claimed', 'task_assigned', 'task_dropped',
               'join_request', 'join_waitlist', 'join_approved', 'join_declined') then 'events'
    else 'social' end;
$$;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
-- Guests who said they're coming, with or without an account, not counting the host.
create or replace function private.going_count(eid uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.event_guests g where g.event_id = eid and g.rsvp = 'going')::int
       + (select count(*) from public.event_invites i where i.event_id = eid and i.joined_user is null and i.rsvp = 'going')::int;
$$;
create or replace function private.event_full(e public.events)
returns boolean language sql stable security definer set search_path = '' as $$
  select e.capacity is not null and private.going_count(e.id) >= e.capacity;
$$;

-- Someone added to the guest list as "invited" hears about it. People who joined from the public
-- page already said they're coming, so they get "you're in" (or nothing) instead.
create or replace function private.on_guest()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare e public.events;
begin
  select * into e from public.events where id = new.event_id;
  if tg_op = 'INSERT' then
    -- However they got on the list, an open or declined request is settled now.
    update public.event_requests set status = 'approved', decided_at = now()
     where event_id = new.event_id and user_id = new.user_id and status <> 'approved';
    if new.rsvp = 'invited' then perform private.notify(new.user_id, e.host_id, 'invite', null, e.id, e.title); end if;
  elsif new.rsvp is distinct from old.rsvp then
    perform private.notify(e.host_id, new.user_id, 'rsvp', null, e.id, new.rsvp);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Host: the settings
-- ---------------------------------------------------------------------
create or replace function public.set_event_access(p_event uuid, p_access text, p_capacity int default null,
                                                   p_question text default null, p_show_going boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_host(p_event) then raise exception 'Only the host can change who can join'; end if;
  if p_access is null or p_access not in ('open','approval','invite') then raise exception 'Pick who can join'; end if;
  if p_capacity is not null and p_capacity not between 1 and 500 then raise exception 'The guest limit goes from 1 to 500'; end if;
  update public.events set access = p_access, capacity = p_capacity, show_going = coalesce(p_show_going, true),
         join_question = nullif(left(btrim(coalesce(p_question, '')), 140), '')
   where id = p_event;
end $$;

-- ---------------------------------------------------------------------
-- Joining from the public page
-- ---------------------------------------------------------------------
-- Signed in with a profile. Returns 'in', 'requested', 'waitlist' or 'declined'.
create or replace function private.join_with_account(eid uuid, me uuid, p_answer text)
returns text language plpgsql security definer set search_path = '' as $$
declare e public.events; q public.event_requests; st text; ans text := nullif(left(btrim(coalesce(p_answer, '')), 300), '');
begin
  -- One at a time per event, so two people can't both take the last place
  select * into e from public.events where id = eid for update;
  if e.host_id = me or exists (select 1 from public.event_guests where event_id = eid and user_id = me) then return 'in'; end if;
  select * into q from public.event_requests where event_id = eid and user_id = me;
  if q.status = 'declined' then return 'declined'; end if;
  if e.access = 'invite' then
    if q.status in ('requested','waitlist') then return q.status; end if;
    raise exception 'This event is invite only. Ask the host to add you';
  end if;
  -- Already waiting: keep their place, take a new answer if they gave one
  if q.status in ('requested','waitlist') and (e.access = 'approval' or private.event_full(e)) then
    if ans is not null then update public.event_requests set answer = ans where id = q.id; end if;
    return q.status;
  end if;
  st := case when private.event_full(e) then 'waitlist' when e.access = 'approval' then 'requested' else 'approved' end;
  insert into public.event_requests as r (event_id, user_id, answer, status, decided_at)
    values (eid, me, ans, st, case when st = 'approved' then now() end)
    on conflict (event_id, user_id) do update
      set answer = coalesce(excluded.answer, r.answer), status = excluded.status, created_at = now(), decided_at = excluded.decided_at;
  if st = 'approved' then
    insert into public.event_guests(event_id, user_id, rsvp) values (eid, me, 'going');
    perform private.notify(e.host_id, me, 'rsvp', null, eid, 'going');
    return 'in';
  end if;
  perform private.notify(e.host_id, me, case st when 'waitlist' then 'join_waitlist' else 'join_request' end, null, eid, ans);
  return st;
end $$;

-- Without an account: a name and an email. Returns {status, token}; …/?invite=<token> is their
-- page from then on. It never hands out the link of someone who is already on the list.
create or replace function public.join_public_event(p_token text, p_name text, p_email text, p_answer text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.public_links := private.live_link(p_token); e public.events; st text; tok text; inv uuid;
        nm text := nullif(left(btrim(coalesce(p_name, '')), 60), ''); em text := lower(btrim(coalesce(p_email, '')));
        ans text := nullif(left(btrim(coalesce(p_answer, '')), 300), '');
begin
  if l.token is null or l.kind <> 'event' then raise exception 'This page isn''t shared anymore'; end if;
  if nm is null then raise exception 'Add your name, so the host knows who''s coming'; end if;
  if char_length(em) > 254 or em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Check your email address'; end if;
  select * into e from public.events where id = l.event_id for update;
  if e.access = 'invite' then raise exception 'This event is invite only. Ask the host to add you'; end if;
  if exists (select 1 from public.event_invites where event_id = e.id and email = em)
     or exists (select 1 from public.event_requests where event_id = e.id and email = em) then
    raise exception 'That email is already on this event''s list. Open the link you got before, or ask the host to send it again';
  end if;
  -- Anyone can call this, so keep a script from filling the list
  if (select count(*) from public.event_requests where event_id = e.id and token is not null and created_at > now() - interval '1 hour') >= 60
     or (select count(*) from public.event_requests where event_id = e.id and token is not null) >= 500 then
    raise exception 'A lot of people are signing up right now. Try again in a while';
  end if;
  st := case when private.event_full(e) then 'waitlist' when e.access = 'approval' then 'requested' else 'approved' end;
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  if st = 'approved' then
    insert into public.event_invites(event_id, email, name, token, rsvp, answered_at) values (e.id, em, nm, tok, 'going', now()) returning id into inv;
  end if;
  insert into public.event_requests(event_id, name, email, answer, status, token, invite_id, decided_at)
    values (e.id, nm, em, ans, st, tok, inv, case when st = 'approved' then now() end);
  update public.public_links set saves = saves + 1 where token = l.token;
  insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
    values (e.host_id, null, case st when 'approved' then 'rsvp' when 'waitlist' then 'join_waitlist' else 'join_request' end,
            e.id, case st when 'approved' then 'going' else left(ans, 140) end, nm);
  return jsonb_build_object('status', case st when 'approved' then 'in' else st end, 'token', tok);
end $$;

-- What someone without an account sees at their link until they're in. No details, board or names.
create or replace function public.join_request_status(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('status', q.status, 'name', q.name, 'answer', q.answer,
    'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at,
    'neighborhood_label', (select label from public.neighborhoods where slug = e.neighborhood),
    'host', coalesce((select nullif(btrim(display_name), '') from public.profiles where user_id = e.host_id), 'The host'),
    'is_past', e.starts_at < now() - interval '12 hours')
  from public.event_requests q join public.events e on e.id = q.event_id
  where q.token = p_token and char_length(p_token) = 64;
$$;

-- Changed their mind before the host answered: by link, or signed in by event. The host's
-- "asked to join" alert goes too, so there's nothing left to answer.
create or replace function public.cancel_join_request(p_token text default null, p_event uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare q public.event_requests;
begin
  delete from public.event_requests r
   where r.status in ('requested','waitlist')
     and ((p_token is not null and char_length(p_token) = 64 and r.token = p_token)
       or (p_token is null and private.is_permanent_user() and r.user_id = auth.uid() and r.event_id = p_event))
   returning * into q;
  if q.id is null then raise exception 'There''s no open request to take back'; end if;
  delete from public.notifications n
   where n.event_id = q.event_id and n.type in ('join_request','join_waitlist')
     and case when q.user_id is not null then n.actor_id = q.user_id else n.actor_id is null and n.guest_name = q.name end;
end $$;

-- Events you asked to join and aren't in yet. The host may have said no: that shows too, for
-- upcoming events, so nobody is left waiting.
create or replace function public.my_join_requests()
returns table (event_id uuid, kind text, title text, starts_at timestamptz, neighborhood_label text, host text, status text)
language sql stable security definer set search_path = '' as $$
  select e.id, e.kind, e.title, e.starts_at, n.label, coalesce(nullif(btrim(p.display_name), ''), 'The host'), q.status
  from public.event_requests q
  join public.events e on e.id = q.event_id
  join public.profiles p on p.user_id = e.host_id
  left join public.neighborhoods n on n.slug = e.neighborhood
  where q.user_id = auth.uid() and private.is_permanent_user() and q.status <> 'approved'
    and e.starts_at > now() - interval '12 hours' and not private.blocked_between(e.host_id, q.user_id)
  order by e.starts_at;
$$;

-- ---------------------------------------------------------------------
-- Host: answer requests, one or many
-- ---------------------------------------------------------------------
-- Letting someone in works past the guest limit: it's the host's table. Returns the email
-- invites that were created, so the app can email those people their link.
create or replace function public.answer_join_requests(p_requests uuid[], p_approve boolean)
returns setof uuid language plpgsql security definer set search_path = '' as $$
declare q public.event_requests; inv uuid; me uuid := auth.uid();
begin
  if p_approve is null then raise exception 'Say yes or no'; end if;
  if coalesce(cardinality(p_requests), 0) = 0 or cardinality(p_requests) > 200 then raise exception 'Pick up to 200 people'; end if;
  if exists (select 1 from unnest(p_requests) x(id) left join public.event_requests r on r.id = x.id
             where r.id is null or not private.is_host(r.event_id)) then
    raise exception 'Request not found';
  end if;
  for q in select * from public.event_requests where id = any(p_requests) and status <> 'approved' order by created_at for update loop
    if not p_approve then
      continue when q.status = 'declined';
      update public.event_requests set status = 'declined', decided_at = now() where id = q.id;
      perform private.notify(q.user_id, me, 'join_declined', null, q.event_id);
    elsif q.user_id is not null then
      if private.blocked_between(q.user_id, me) then raise exception 'You can''t add someone you blocked'; end if;
      update public.event_requests set status = 'approved', decided_at = now() where id = q.id;
      insert into public.event_guests(event_id, user_id, rsvp) values (q.event_id, q.user_id, 'going') on conflict do nothing;
      perform private.notify(q.user_id, me, 'join_approved', null, q.event_id);
    else
      -- Their link turns into a normal guest link. If the host also invited that address, that
      -- invite keeps the address (and its own link) and this one goes by name.
      insert into public.event_invites(event_id, email, name, token, rsvp, answered_at)
        values (q.event_id, case when exists (select 1 from public.event_invites i where i.event_id = q.event_id and i.email = q.email) then null else q.email end,
                q.name, q.token, 'going', now())
        returning id into inv;
      update public.event_requests set status = 'approved', decided_at = now(), invite_id = inv where id = q.id;
      return next inv;
    end if;
  end loop;
end $$;

-- Taking someone off the list keeps them off: an open event would otherwise let them straight back
-- in. Inviting them again (or letting them in from the declined list) undoes it.
create or replace function public.remove_guest(p_event uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare who uuid;
begin
  if not private.is_host(p_event) then raise exception 'Only the host can remove guests'; end if;
  select user_id into who from public.profiles where handle = lower(btrim(p_handle));
  delete from public.event_guests where event_id = p_event and user_id = who;
  if found then
    insert into public.event_requests(event_id, user_id, status, decided_at) values (p_event, who, 'declined', now())
      on conflict (event_id, user_id) do update set status = 'declined', decided_at = now();
  end if;
  update public.event_dishes set claimed_by = null, claimed_at = null, assigned_by = null, assigned_at = null
   where event_id = p_event and claimed_by = who;
end $$;

create or replace function public.remove_email_invite(p_invite uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites;
begin
  select * into i from public.event_invites where id = p_invite;
  if i.id is null or not private.is_host(i.event_id) then raise exception 'Invite not found'; end if;
  update public.event_requests set status = 'declined', decided_at = now(), invite_id = null where invite_id = i.id;
  delete from public.event_invites where id = p_invite;  -- their dish claims open up again
end $$;

-- ---------------------------------------------------------------------
-- The public page and saving from it (as in 20270109000301, with the event part changed)
-- ---------------------------------------------------------------------
create or replace function public.public_page(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.public_links := private.live_link(p_token); r public.recipes; e public.events; who text; out jsonb; me uuid := auth.uid();
begin
  if l.token is null then return null; end if;
  update public.public_links set opens = opens + 1 where token = l.token;
  -- Display name only, and only if they chose one; never the handle.
  select nullif(btrim(display_name), '') into who from public.profiles where user_id = l.created_by;

  if l.kind = 'recipe' then
    select * into r from public.recipes where id = l.recipe_id;
    out := private.recipe_payload_core(r.id) || jsonb_build_object(
      'kind', 'recipe', 'token', l.token, 'shared_by', who,
      'library', r.household_id is null,
      'emoji', r.emoji, 'minutes', r.minutes,
      -- library photos are free-licensed and credited; household photos never appear here
      'photo', case when r.household_id is null and r.photo_url is not null then jsonb_build_object(
                 'url', r.photo_url, 'credit', r.photo_credit, 'license', r.photo_license, 'source_url', r.photo_source_url) end,
      'source', case when r.household_id is null then (
                   select jsonb_build_object('name', s.name, 'publisher', s.publisher, 'license', s.license,
                                             'url', coalesce(r.source_url, s.homepage_url), 'attribution', r.attribution)
                   from public.recipe_sources s where s.id = r.source_id) end);
    return out;
  end if;

  select * into e from public.events where id = l.event_id;
  return jsonb_build_object(
    'kind', 'event', 'token', l.token, 'event_kind', e.kind, 'title', e.title, 'starts_at', e.starts_at,
    'neighborhood_label', (select label from public.neighborhoods where slug = e.neighborhood),
    'host', coalesce(who, 'The host'),
    'access', e.access, 'question', e.join_question, 'full', private.event_full(e),
    -- The numbers only when the host shows them ("full" always shows, or nobody would know to wait)
    'show_going', e.show_going,
    'going', case when e.show_going then private.going_count(e.id) + 1 end,
    'spots_left', case when e.show_going and e.capacity is not null then greatest(e.capacity - private.going_count(e.id), 0) end,
    -- Signed in: where you stand with this event
    'mine', case when me is null then null when me = e.host_id then 'host'
                 when exists (select 1 from public.event_guests g where g.event_id = e.id and g.user_id = me) then 'in'
                 else (select q.status from public.event_requests q where q.event_id = e.id and q.user_id = me and q.status <> 'approved') end,
    -- what's still open on the sign-up board, without anyone's name
    'open_spots', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'label', d.label, 'course', d.course)
                                             order by private.board_order(d), d.created_at)
                            from public.event_dishes d
                            where d.event_id = e.id and d.claimed_by is null and d.claimed_invite is null), '[]'::jsonb),
    'taken_spots', (select count(*) from public.event_dishes d
                    where d.event_id = e.id and (d.claimed_by is not null or d.claimed_invite is not null)));
end $$;

-- "Save to Tote and Table", once signed in. For events it joins, asks, or gets on the waitlist:
--   {"kind":"event","event":"<uuid>","status":"in"|"requested"|"waitlist"|"declined"}
drop function public.save_public_link(text, uuid);
create function public.save_public_link(p_token text, p_household uuid default null, p_answer text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.public_links := private.live_link(p_token); r public.recipes; e public.events;
        me uuid := auth.uid(); rid bigint; who text; added int; st text; known boolean;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if l.token is null then raise exception 'This page isn''t shared anymore'; end if;

  if l.kind = 'event' then
    me := private.assert_profile();
    select * into e from public.events where id = l.event_id;
    if private.blocked_between(e.host_id, me) then raise exception 'This page isn''t shared anymore'; end if;
    known := e.host_id = me or exists (select 1 from public.event_guests where event_id = e.id and user_id = me)
             or exists (select 1 from public.event_requests where event_id = e.id and user_id = me);
    st := private.join_with_account(e.id, me, p_answer);
    if not known then update public.public_links set saves = saves + 1 where token = l.token; end if;
    return jsonb_build_object('kind', 'event', 'event', e.id, 'status', st);
  end if;

  perform private.assert_member(p_household);
  select * into r from public.recipes where id = l.recipe_id;
  if r.household_id is null then
    insert into public.meal_plan(household_id, recipe_id)
      select p_household, r.id
      where not exists (select 1 from public.meal_plan t where t.household_id = p_household and t.day is null and t.recipe_id = r.id);
    get diagnostics added = row_count;
    if added > 0 then update public.public_links set saves = saves + 1 where token = l.token; end if;
    return jsonb_build_object('kind', 'recipe', 'to', 'plan', 'title', r.title, 'added', added > 0);
  end if;

  if r.household_id = p_household then
    return jsonb_build_object('kind', 'recipe', 'to', 'mine', 'id', r.id, 'title', r.title, 'added', false);
  end if;
  -- A household's recipe: copy it into yours, credited to whoever shared it.
  select nullif(btrim(display_name), '') into who from public.profiles where user_id = l.created_by;
  rid := public.save_recipe(p_household, jsonb_build_object(
    'title', r.title, 'description', r.description, 'meal_type', r.meal_type, 'minutes', r.minutes,
    'prep_minutes', r.prep_minutes, 'cook_minutes', r.cook_minutes, 'servings', r.servings, 'emoji', r.emoji,
    'skill_level', r.skill_level, 'cuisine', r.cuisine,
    'ingredients', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', ri.quantity) order by ri.position nulls last, i.name)
                             from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
                             where ri.recipe_id = r.id), '[]'::jsonb),
    'steps', coalesce((select jsonb_agg(s.instruction order by s.position) from public.recipe_steps s where s.recipe_id = r.id),
                      to_jsonb(r.steps))), 'user');
  update public.recipes set attribution = 'Shared by ' || coalesce(who, 'another cook') || ' on Tote & Table' where id = rid;
  update public.public_links set saves = saves + 1 where token = l.token;
  return jsonb_build_object('kind', 'recipe', 'to', 'mine', 'id', rid, 'title', r.title, 'added', true);
end $$;

-- ---------------------------------------------------------------------
-- The event page in the app: settings for everyone on the list, requests for the host only.
-- Wraps the version from 20261228000101 instead of repeating it.
-- ---------------------------------------------------------------------
alter function public.event_detail(uuid) rename to event_detail_core;
alter function public.event_detail_core(uuid) set schema private;
revoke all on function private.event_detail_core(uuid) from public, anon, authenticated;
create function public.event_detail(p_event uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.event_detail_core(p_event) || jsonb_build_object('access', e.access, 'capacity', e.capacity)
    || case when e.host_id = auth.uid() then jsonb_build_object(
         'join_question', e.join_question, 'show_going', e.show_going,
         'requests', coalesce((select jsonb_agg(jsonb_build_object(
             'id', q.id, 'status', q.status, 'handle', p.handle, 'name', coalesce(nullif(btrim(p.display_name), ''), p.handle, q.name),
             'email', q.email, 'answer', q.answer, 'invite_id', q.invite_id, 'created_at', q.created_at) order by q.created_at)
           from public.event_requests q left join public.profiles p on p.user_id = q.user_id where q.event_id = e.id), '[]'::jsonb))
       else '{}'::jsonb end
  from public.events e where e.id = p_event;
$$;

-- The invite email says "you're in" to someone who asked to join.
drop function public.invite_email_payload(uuid[]);
create function public.invite_email_payload(p_ids uuid[])
returns table (id uuid, email text, name text, token text, event_id uuid, event_title text, kind text,
               starts_at timestamptz, neighborhood_label text, host_name text, emailed_at timestamptz, asked boolean)
language sql stable security definer set search_path = ''
as $$
  select i.id, i.email, i.name, i.token, e.id, e.title, e.kind, e.starts_at, n.label,
         coalesce(nullif(btrim(p.display_name), ''), '@' || p.handle), i.emailed_at,
         exists (select 1 from public.event_requests q where q.invite_id = i.id)
  from public.event_invites i
  join public.events e on e.id = i.event_id
  join public.profiles p on p.user_id = e.host_id
  left join public.neighborhoods n on n.slug = e.neighborhood
  where i.id = any(p_ids) and i.email is not null and i.joined_user is null
    and e.host_id = auth.uid() and private.is_permanent_user()
  limit 50;
$$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.set_event_access(uuid,text,int,text,boolean)', 'public.my_join_requests()',
    'public.answer_join_requests(uuid[],boolean)', 'public.remove_guest(uuid,text)', 'public.remove_email_invite(uuid)',
    'public.save_public_link(text,uuid,text)', 'public.event_detail(uuid)', 'public.invite_email_payload(uuid[])'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'public.join_public_event(text,text,text,text)', 'public.join_request_status(text)',
    'public.cancel_join_request(text,uuid)', 'public.public_page(text)'] loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  foreach f in array array[
    'private.going_count(uuid)', 'private.event_full(public.events)', 'private.join_with_account(uuid,uuid,text)', 'private.on_guest()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
