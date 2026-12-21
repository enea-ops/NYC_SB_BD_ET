-- Public pages for recipes and events (…/?p=<token>).
--
-- Someone turns on a public link for a recipe or for an event they host. Anyone with the link
-- sees a read-only page without an account, ending with "Save to Tote and Table": after signing
-- in (or up), the recipe lands in their meal plan's To schedule tray (library recipes) or their
-- own recipes (a household's recipe), and the event lands in their Events as an invite.
--
-- Privacy rules kept:
--   * Nothing is public until its owner makes a link, and they can stop it at any time.
--   * Drinks with alcohol (21+) never get a public page.
--   * Imported recipes stay in the household (private.assert_shareable), unless marked as their own.
--   * Household photos (recipe_photos) are never on a public page; only credited library photos.
--   * Profiles stay private: the page shows the sharer's display name only if they set one,
--     never their handle, bio or anything else. Events show no guest names and no details text
--     (it often holds an address or door code); the host's own guests still see everything.
--   * A household recipe's link dies if the sharer leaves that household; an event's link dies
--     when the event is over or cancelled. Blocked people can't join from a link.
--   * The table is reached only through these functions.

create table public.public_links (
  token       text primary key check (token ~ '^[0-9a-f]{24}$'),
  kind        text not null check (kind in ('recipe','event')),
  recipe_id   bigint references public.recipes(id) on delete cascade,
  event_id    uuid references public.events(id) on delete cascade,
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  opens       int not null default 0,
  saves       int not null default 0,
  check ((kind = 'recipe') = (recipe_id is not null) and (kind = 'event') = (event_id is not null))
);
-- One live link per person per thing: turning it on again gives back the same link.
create unique index public_links_live_recipe on public.public_links(created_by, recipe_id) where revoked_at is null and recipe_id is not null;
create unique index public_links_live_event on public.public_links(event_id) where revoked_at is null and event_id is not null;
create index public_links_recipe_idx on public.public_links(recipe_id) where recipe_id is not null;
alter table public.public_links enable row level security;
revoke all on public.public_links from anon, authenticated;

-- Which recipes may have a public page, for whom:
-- library recipes (any signed-in person), or a recipe of a household the person belongs to
-- that wasn't imported from somewhere else (or that they marked as their own).
-- Drinks with alcohol are 21+ in the app, so they never get an open page.
create or replace function private.public_recipe_ok(rid bigint, who uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.recipes r
    where r.id = rid
      and coalesce(r.source_id, '') <> 'imported'
      and not exists (select 1 from public.drink_kinds k where k.slug = r.drink_kind and k.alcoholic)
      and (r.household_id is null
           or exists (select 1 from public.household_members m where m.household_id = r.household_id and m.user_id = who)));
$$;

-- The live link row behind a token, or null when it's unknown, stopped, or no longer allowed.
create or replace function private.live_link(p_token text)
returns public.public_links language plpgsql stable security definer set search_path = '' as $$
declare l public.public_links;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{24}$' then return null; end if;
  select * into l from public.public_links where token = p_token and revoked_at is null;
  if l.token is null then return null; end if;
  if l.kind = 'recipe' and not private.public_recipe_ok(l.recipe_id, l.created_by) then return null; end if;
  if l.kind = 'event' and not exists (select 1 from public.events e where e.id = l.event_id
                                       and e.host_id = l.created_by and e.starts_at > now() - interval '12 hours') then
    return null;
  end if;
  return l;
end $$;

-- Turn on (or get back) the public link for a recipe or an event you host.
create or replace function public.make_public_link(p_kind text, p_recipe bigint default null, p_event uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l public.public_links;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_kind = 'recipe' then
    if not private.can_see_recipe(p_recipe) then raise exception 'Recipe not found'; end if;
    perform private.assert_shareable(p_recipe);
    if exists (select 1 from public.recipes r join public.drink_kinds k on k.slug = r.drink_kind where r.id = p_recipe and k.alcoholic) then
      raise exception 'Drinks with alcohol are for 21 and over, so they don''t get a public page';
    end if;
    if not private.public_recipe_ok(p_recipe, me) then raise exception 'Recipe not found'; end if;
    select * into l from public.public_links where created_by = me and recipe_id = p_recipe and revoked_at is null;
    if l.token is null then
      insert into public.public_links(token, kind, recipe_id, created_by)
        values (encode(extensions.gen_random_bytes(12), 'hex'), 'recipe', p_recipe, me) returning * into l;
    end if;
  elsif p_kind = 'event' then
    if not private.is_host(p_event) then raise exception 'Only the host can make a public page for an event'; end if;
    if exists (select 1 from public.events where id = p_event and starts_at < now() - interval '12 hours') then
      raise exception 'This event is over';
    end if;
    select * into l from public.public_links where event_id = p_event and revoked_at is null;
    if l.token is null then
      insert into public.public_links(token, kind, event_id, created_by)
        values (encode(extensions.gen_random_bytes(12), 'hex'), 'event', p_event, me) returning * into l;
    end if;
  else
    raise exception 'Pick a recipe or an event';
  end if;
  return jsonb_build_object('token', l.token, 'opens', l.opens, 'saves', l.saves, 'created_at', l.created_at);
end $$;

-- Is there a live link already (for the share panel), without making one.
create or replace function public.my_public_link(p_kind text, p_recipe bigint default null, p_event uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('token', l.token, 'opens', l.opens, 'saves', l.saves, 'created_at', l.created_at)
  from public.public_links l
  where l.revoked_at is null and private.is_permanent_user()
    and ((p_kind = 'recipe' and l.recipe_id = p_recipe and l.created_by = auth.uid())
      or (p_kind = 'event' and l.event_id = p_event and private.is_host(p_event)));
$$;

-- Stop a public link: the page shows "no longer shared" from then on.
create or replace function public.stop_public_link(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.public_links l set revoked_at = now()
   where l.token = p_token and l.revoked_at is null
     and (l.created_by = auth.uid() or (l.event_id is not null and private.is_host(l.event_id)));
  if not found then raise exception 'Link not found'; end if;
end $$;

-- The public page itself. Works with no account. Counts an open each time it's read.
create or replace function public.public_page(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.public_links := private.live_link(p_token); r public.recipes; e public.events; who text; out jsonb;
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
    'going', (select count(*) from public.event_guests g where g.event_id = e.id and g.rsvp = 'going')
             + (select count(*) from public.event_invites x where x.event_id = e.id and x.joined_user is null and x.rsvp = 'going') + 1,
    -- what's still open on the sign-up board, without anyone's name
    'open_spots', coalesce((select jsonb_agg(jsonb_build_object('kind', d.kind, 'label', d.label, 'course', d.course)
                                             order by private.board_order(d), d.created_at)
                            from public.event_dishes d
                            where d.event_id = e.id and d.claimed_by is null and d.claimed_invite is null), '[]'::jsonb),
    'taken_spots', (select count(*) from public.event_dishes d
                    where d.event_id = e.id and (d.claimed_by is not null or d.claimed_invite is not null)));
end $$;

-- "Save to Tote and Table", once signed in. Returns where it went:
--   {"kind":"recipe","to":"plan"}           library recipe put in the meal plan's To schedule tray
--   {"kind":"recipe","to":"mine","id":123}  a household's recipe copied into your recipes, credited
--   {"kind":"event","event":"<uuid>"}       you're on the event's guest list (answer in the app)
create or replace function public.save_public_link(p_token text, p_household uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare l public.public_links := private.live_link(p_token); r public.recipes; e public.events;
        me uuid := auth.uid(); rid bigint; who text; added int;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if l.token is null then raise exception 'This page isn''t shared anymore'; end if;

  if l.kind = 'event' then
    me := private.assert_profile();
    select * into e from public.events where id = l.event_id;
    if private.blocked_between(e.host_id, me) then raise exception 'This page isn''t shared anymore'; end if;
    if e.host_id <> me then
      insert into public.event_guests(event_id, user_id) values (e.id, me) on conflict do nothing;
      get diagnostics added = row_count;
      if added > 0 then update public.public_links set saves = saves + 1 where token = l.token; end if;
    end if;
    return jsonb_build_object('kind', 'event', 'event', e.id);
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

revoke all on function public.make_public_link(text, bigint, uuid), public.my_public_link(text, bigint, uuid),
  public.stop_public_link(text), public.public_page(text), public.save_public_link(text, uuid) from public, anon;
grant execute on function public.make_public_link(text, bigint, uuid), public.my_public_link(text, bigint, uuid),
  public.stop_public_link(text), public.save_public_link(text, uuid) to authenticated;
grant execute on function public.public_page(text) to anon, authenticated;
revoke all on function private.public_recipe_ok(bigint, uuid), private.live_link(text) from public, anon, authenticated;
