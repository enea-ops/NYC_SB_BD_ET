-- Event sign-up board.
--
-- The potluck dish sheet becomes a board of ways to pitch in: dishes (optionally a recipe
-- from the library or your own), things to bring, jobs like setup or cleanup, and anything
-- else. Hosts can hand a spot to a specific guest (app guests or people invited by email);
-- everyone on the guest list, including people on the no-account guest page, can pick open
-- spots up themselves or drop their own.
--
-- It stays the same table (event_dishes) so claims, the guest page, accept_event_invite,
-- realtime and the market-list hookup keep working. New columns:
--   kind         dish | item | task | other
--   assigned_by  set when the host handed the spot to someone (cleared when it's dropped)
-- course still matters for dishes; other kinds use 'supplies' so an older app that only
-- knows courses still shows them, under Supplies.

alter table public.event_dishes add column kind text not null default 'dish'
  check (kind in ('dish','item','task','other'));
alter table public.event_dishes add column assigned_by uuid references auth.users(id) on delete set null;
alter table public.event_dishes add column assigned_at timestamptz;
create index event_dishes_assigned_by_idx on public.event_dishes(assigned_by);

-- Room for "Help set up tables and chairs at 5:30"
alter table public.event_dishes drop constraint event_dishes_label_check;
alter table public.event_dishes add constraint event_dishes_label_check check (char_length(btrim(label)) between 1 and 80);

-- Supplies were always "things to bring". Keep kind and course in step for every insert,
-- including ones from an older app that only knows courses.
update public.event_dishes set kind = 'item' where course = 'supplies';
create or replace function private.board_kind()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.kind = 'dish' and new.course = 'supplies' then new.kind := 'item'; end if;
  if new.kind <> 'dish' then new.course := 'supplies'; end if;
  return new;
end $$;
create trigger event_dishes_kind before insert or update of kind, course on public.event_dishes
  for each row execute function private.board_kind();

-- In-app inserts can't fake a host assignment; that goes through assign_board_item.
drop policy if exists "host and guests add dishes" on public.event_dishes;
create policy "host and guests add dishes" on public.event_dishes for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.can_see_event(event_id))
              and (claimed_by is null or claimed_by = (select auth.uid())) and claimed_invite is null
              and assigned_by is null);

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated',
  'recipe_submitted','recipe_approved','recipe_rejected',
  'group_invite','group_request','group_accepted',
  'task_claimed','task_assigned','task_dropped'));

-- ---------------------------------------------------------------------
-- Notifications: claims, host assignments, and assigned spots being dropped
-- ---------------------------------------------------------------------
create or replace function private.on_dish()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare hid uuid := (select host_id from public.events where id = new.event_id);
begin
  if new.assigned_by is not null and new.claimed_by is not null
     and (new.assigned_by is distinct from old.assigned_by or new.claimed_by is distinct from old.claimed_by) then
    perform private.notify(new.claimed_by, new.assigned_by, 'task_assigned', null, new.event_id, new.label);
  elsif new.claimed_by is not null and old.claimed_by is null then
    perform private.notify(hid, new.claimed_by, case when new.kind in ('dish','item') then 'dish_claimed' else 'task_claimed' end,
                           null, new.event_id, new.label);
  elsif old.claimed_by is not null and new.claimed_by is null and old.assigned_by is not null
        and old.claimed_by = (select auth.uid()) then
    -- The person the host counted on can't do it after all
    perform private.notify(hid, old.claimed_by, 'task_dropped', null, new.event_id, new.label);
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- Claims
-- ---------------------------------------------------------------------
create or replace function public.unclaim_dish(p_dish uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare eid uuid;
begin
  select event_id into eid from public.event_dishes where id = p_dish;
  if eid is null or not private.can_see_event(eid) then raise exception 'Dish not found'; end if;
  update public.event_dishes set claimed_by = null, claimed_invite = null, claimed_at = null, assigned_by = null, assigned_at = null
   where id = p_dish and (claimed_by = auth.uid() or private.is_host(eid));
end $$;

-- Host hands a spot to someone on the guest list: an app guest by handle, or an email guest
-- by invite id. Both null opens it back up. The host can reassign a spot someone already took.
create or replace function public.assign_board_item(p_item uuid, p_handle text default null, p_invite uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); eid uuid; who uuid; inv uuid;
begin
  select event_id into eid from public.event_dishes where id = p_item;
  if eid is null or not private.is_host(eid) then raise exception 'Only the host can assign'; end if;
  if p_handle is not null and p_invite is not null then raise exception 'Pick one person'; end if;
  if p_handle is not null then
    select p.user_id into who from public.profiles p where p.handle = lower(btrim(p_handle, ' @'));
    if who is null or not (who = me or exists (select 1 from public.event_guests g where g.event_id = eid and g.user_id = who)) then
      raise exception 'Invite them to the event first';
    end if;
  elsif p_invite is not null then
    select i.id into inv from public.event_invites i where i.id = p_invite and i.event_id = eid and i.joined_user is null;
    if inv is null then raise exception 'Invite them to the event first'; end if;
  end if;
  if who is null and inv is null then
    update public.event_dishes set claimed_by = null, claimed_invite = null, claimed_at = null, assigned_by = null, assigned_at = null
     where id = p_item;
  else
    update public.event_dishes set claimed_by = who, claimed_invite = inv, claimed_at = now(),
           assigned_by = case when who = me then null else me end, assigned_at = case when who = me then null else now() end
     where id = p_item;
  end if;
end $$;

-- Add one or more spots to the board in one go (e.g. "Clean up" x 3), optionally assigned or
-- taken by yourself. Guests can add spots too (they can only take them for themselves).
create or replace function public.add_board_item(
  p_event uuid, p_kind text, p_label text, p_course text default null, p_note text default null,
  p_recipe_id bigint default null, p_count int default 1, p_claim boolean default false,
  p_assign_handle text default null, p_assign_invite uuid default null)
returns setof uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); l text := left(btrim(coalesce(p_label, '')), 80); c text; rt text; rid bigint;
        n int := least(greatest(coalesce(p_count, 1), 1), 10); host boolean; new_id uuid; ids uuid[] := '{}';
begin
  if not private.can_see_event(p_event) then raise exception 'Event not found'; end if;
  host := private.is_host(p_event);
  if p_kind not in ('dish','item','task','other') then raise exception 'Pick what kind of help this is'; end if;
  if (p_assign_handle is not null or p_assign_invite is not null) and not host then raise exception 'Only the host can assign'; end if;
  if p_recipe_id is not null and p_kind = 'dish' then
    select r.id, r.title into rid, rt from public.recipes r
     where r.id = p_recipe_id and (r.household_id is null or private.is_member(r.household_id));
  end if;
  if l = '' then l := coalesce(left(rt, 80), ''); end if;
  if l = '' then raise exception 'Name it'; end if;
  c := coalesce(p_course, 'main');
  if c not in ('main','side','salad','dessert','drink','snack','supplies') then c := 'main'; end if;
  if (select count(*) from public.event_dishes where event_id = p_event) + n > 120 then raise exception 'The board is full (120 spots)'; end if;
  if (p_claim or p_assign_handle is not null or p_assign_invite is not null) and n > 1 then
    raise exception 'Give one spot to one person. Add the rest as open spots';
  end if;
  for k in 1..n loop
    insert into public.event_dishes(event_id, kind, label, course, recipe_id, recipe_title, note, created_by)
    values (p_event, p_kind, l, c, rid, rt, nullif(left(btrim(coalesce(p_note, '')), 140), ''), me)
    returning id into new_id;
    ids := ids || new_id;
  end loop;
  if p_assign_handle is not null or p_assign_invite is not null then
    perform public.assign_board_item(new_id, p_assign_handle, p_assign_invite);
  elsif p_claim then
    update public.event_dishes set claimed_by = me, claimed_at = now() where id = new_id;
  end if;
  return query select unnest(ids);
end $$;

-- Removing a guest opens their spots back up
create or replace function public.remove_guest(p_event uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare who uuid;
begin
  if not private.is_host(p_event) then raise exception 'Only the host can remove guests'; end if;
  select user_id into who from public.profiles where handle = lower(btrim(p_handle));
  delete from public.event_guests where event_id = p_event and user_id = who;
  update public.event_dishes set claimed_by = null, claimed_at = null, assigned_by = null, assigned_at = null
   where event_id = p_event and claimed_by = who;
end $$;

-- ---------------------------------------------------------------------
-- Reading the board
-- ---------------------------------------------------------------------
create or replace function private.board_order(d public.event_dishes)
returns int language sql immutable set search_path = ''
as $$ select array_position(array['dish','item','task','other'], d.kind) * 10
             + coalesce(array_position(array['main','side','salad','dessert','drink','snack','supplies'], d.course), 9); $$;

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
    'email_guests', coalesce((select jsonb_agg(
                        case when host then jsonb_build_object('id', i.id, 'name', private.invite_label(i), 'email', i.email, 'rsvp', i.rsvp,
                                                               'token', i.token, 'emailed_at', i.emailed_at)
                             else jsonb_build_object('id', i.id, 'name', private.invite_label(i), 'rsvp', i.rsvp) end
                        order by i.created_at)
                        from public.event_invites i where i.event_id = e.id and i.joined_user is null), '[]'::jsonb),
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', d.id, 'kind', d.kind, 'label', d.label, 'course', d.course, 'recipe_id', d.recipe_id, 'recipe_title', d.recipe_title,
                          'note', d.note, 'claimed_by', coalesce(cp.handle, case when ci.id is not null then private.invite_label(ci) end),
                          'claimed_name', coalesce(nullif(btrim(cp.display_name), ''), case when ci.id is not null then private.invite_label(ci) end),
                          'claimed_by_guest', ci.id is not null, 'claimed_invite', case when host then ci.id end,
                          'mine', d.claimed_by = me, 'assigned', d.assigned_by is not null,
                          'can_remove', host or (d.created_by = me and (d.claimed_by is null or d.claimed_by = me) and d.claimed_invite is null))
                          order by private.board_order(d), d.created_at)
                        from public.event_dishes d
                        left join public.profiles cp on cp.user_id = d.claimed_by
                        left join public.event_invites ci on ci.id = d.claimed_invite
                        where d.event_id = e.id), '[]'::jsonb));
end $$;

-- Only food and things to bring go on a market list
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
    where x.event_id = p_event and x.kind in ('dish','item')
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
-- Guest page (no account)
-- ---------------------------------------------------------------------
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
    -- First names only on the board: no handles, no emails
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', d.id, 'kind', d.kind, 'label', d.label, 'course', d.course, 'recipe_title', d.recipe_title, 'note', d.note,
                          'taken', d.claimed_by is not null or d.claimed_invite is not null,
                          'by', case when d.claimed_invite = i.id then 'you'
                                     when d.claimed_invite is not null then split_part(private.invite_label(ci), ' ', 1)
                                     when d.claimed_by is not null then split_part(coalesce(nullif(btrim(cp.display_name), ''), cp.handle), ' ', 1) end,
                          'mine', d.claimed_invite = i.id,
                          'assigned', d.assigned_by is not null and d.claimed_invite = i.id)
                          order by private.board_order(d), d.created_at)
                        from public.event_dishes d
                        left join public.profiles cp on cp.user_id = d.claimed_by
                        left join public.event_invites ci on ci.id = d.claimed_invite
                        where d.event_id = e.id), '[]'::jsonb));
end $$;

create or replace function public.guest_claim_dish(p_token text, p_dish uuid, p_name text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); n int; lbl text; k text;
        nm text := nullif(left(btrim(coalesce(p_name, '')), 60), '');
begin
  if nm is not null then update public.event_invites set name = nm where id = i.id; i.name := nm; end if;
  if (select count(*) from public.event_dishes where claimed_invite = i.id) >= 8 then raise exception 'That''s plenty! Up to 8 spots each'; end if;
  update public.event_dishes set claimed_invite = i.id, claimed_at = now()
   where id = p_dish and event_id = i.event_id and claimed_by is null and claimed_invite is null
   returning label, kind into lbl, k;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
    select e.host_id, null, case when k in ('dish','item') then 'dish_claimed' else 'task_claimed' end, e.id, lbl, private.invite_label(i)
      from public.events e where e.id = i.event_id;
  end if;
  return n = 1;
end $$;

create or replace function public.guest_unclaim_dish(p_token text, p_dish uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); lbl text; was_assigned boolean;
begin
  select label, assigned_by is not null into lbl, was_assigned from public.event_dishes where id = p_dish and claimed_invite = i.id;
  update public.event_dishes set claimed_invite = null, claimed_at = null, assigned_by = null, assigned_at = null
   where id = p_dish and claimed_invite = i.id;
  if was_assigned then
    insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
    select e.host_id, null, 'task_dropped', e.id, lbl, private.invite_label(i) from public.events e where e.id = i.event_id;
  end if;
end $$;

-- "I'll bring / do something else": a new spot, already taken by the guest. Created in the
-- host's name since the guest has no account; the host can remove it like any other.
drop function public.guest_add_dish(text, text, text, text);
create function public.guest_add_dish(p_token text, p_label text, p_course text default 'side', p_name text default null, p_kind text default 'dish')
returns void language plpgsql security definer set search_path = ''
as $$
declare i public.event_invites := private.guest_invite(p_token); l text := left(btrim(coalesce(p_label, '')), 80);
        nm text := nullif(left(btrim(coalesce(p_name, '')), 60), ''); k text := coalesce(p_kind, 'dish'); c text;
begin
  if l = '' then raise exception 'Name it'; end if;
  if k not in ('dish','item','task','other') then k := 'dish'; end if;
  c := coalesce(p_course, 'side');   -- the board_kind trigger files supplies and non-dishes
  if c not in ('main','side','salad','dessert','drink','snack','supplies') then c := 'side'; end if;
  if nm is not null then update public.event_invites set name = nm where id = i.id; i.name := nm; end if;
  if (select count(*) from public.event_dishes where claimed_invite = i.id) >= 8 then raise exception 'That''s plenty! Up to 8 spots each'; end if;
  if (select count(*) from public.event_dishes where event_id = i.event_id) >= 120 then raise exception 'The board is full'; end if;
  insert into public.event_dishes(event_id, kind, label, course, created_by, claimed_invite, claimed_at)
  select i.event_id, k, l, c, e.host_id, i.id, now() from public.events e where e.id = i.event_id;
  insert into public.notifications(user_id, actor_id, type, event_id, detail, guest_name)
  select e.host_id, null, case when k in ('dish','item') then 'dish_claimed' else 'task_claimed' end, e.id, l, private.invite_label(i)
    from public.events e where e.id = i.event_id;
end $$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.unclaim_dish(uuid)', 'public.assign_board_item(uuid,text,uuid)',
    'public.add_board_item(uuid,text,text,text,text,bigint,int,boolean,text,uuid)',
    'public.remove_guest(uuid,text)', 'public.event_detail(uuid)', 'public.event_to_list(uuid,uuid,text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'public.guest_event(text)', 'public.guest_claim_dish(text,uuid,text)', 'public.guest_unclaim_dish(text,uuid)',
    'public.guest_add_dish(text,text,text,text,text)'] loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
  execute 'revoke execute on function private.board_order(public.event_dishes) from public, anon, authenticated';
  execute 'revoke execute on function private.on_dish() from public, anon, authenticated';
  execute 'revoke execute on function private.board_kind() from public, anon, authenticated';
end $$;
