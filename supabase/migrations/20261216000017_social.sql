-- Social layer: profiles (private by default), posts (recipes, market lists, notes),
-- follows with requests, likes, blocks, reports, "cooks like you" suggestions,
-- and parties / potlucks with a dish sign-up.
--
-- Privacy rules, enforced here and not in the app:
--  * Other people's profiles, posts, events and guest lists are only readable through
--    RLS that calls private.* checks, or through security definer RPCs that return safe
--    columns. A table select never returns another person's profile row.
--  * A private profile's posts reach only followers the owner approved, whatever the
--    post's audience says.
--  * A block hides both people from each other everywhere and removes follows.
--  * Location is a neighborhood from a fixed list. There is no address or GPS column.
--  * Who someone cooks for (kids, toddlers, infants) is never shown or used for matching
--    unless they switch show_cooks_for on.
--  * Posts are snapshots copied at publish time, so household tables keep their RLS.

-- ---------------------------------------------------------------------
-- Reference: NYC neighborhoods (coarse location only)
-- ---------------------------------------------------------------------
create table public.neighborhoods (
  slug text primary key,
  label text not null,
  borough text not null check (borough in ('Manhattan','Brooklyn','Queens','The Bronx','Staten Island'))
);
alter table public.neighborhoods enable row level security;
create policy "neighborhoods readable" on public.neighborhoods for select to authenticated using (true);

insert into public.neighborhoods(slug, label, borough) values
  ('financial-district','Financial District','Manhattan'),('tribeca','Tribeca','Manhattan'),
  ('lower-east-side','Lower East Side','Manhattan'),('chinatown','Chinatown','Manhattan'),
  ('soho','SoHo','Manhattan'),('greenwich-village','Greenwich Village','Manhattan'),
  ('east-village','East Village','Manhattan'),('west-village','West Village','Manhattan'),
  ('chelsea','Chelsea','Manhattan'),('flatiron','Flatiron & Gramercy','Manhattan'),
  ('midtown','Midtown','Manhattan'),('murray-hill','Murray Hill & Kips Bay','Manhattan'),
  ('hells-kitchen','Hell''s Kitchen','Manhattan'),('upper-west-side','Upper West Side','Manhattan'),
  ('upper-east-side','Upper East Side','Manhattan'),('harlem','Harlem','Manhattan'),
  ('east-harlem','East Harlem','Manhattan'),('washington-heights','Washington Heights & Inwood','Manhattan'),
  ('williamsburg','Williamsburg','Brooklyn'),('greenpoint','Greenpoint','Brooklyn'),
  ('bushwick','Bushwick','Brooklyn'),('bed-stuy','Bedford-Stuyvesant','Brooklyn'),
  ('crown-heights','Crown Heights','Brooklyn'),('park-slope','Park Slope','Brooklyn'),
  ('prospect-heights','Prospect Heights','Brooklyn'),('fort-greene','Fort Greene & Clinton Hill','Brooklyn'),
  ('downtown-brooklyn','Downtown Brooklyn & DUMBO','Brooklyn'),('brooklyn-heights','Brooklyn Heights & Cobble Hill','Brooklyn'),
  ('carroll-gardens','Carroll Gardens & Red Hook','Brooklyn'),('sunset-park','Sunset Park','Brooklyn'),
  ('bay-ridge','Bay Ridge','Brooklyn'),('flatbush','Flatbush','Brooklyn'),
  ('bensonhurst','Bensonhurst','Brooklyn'),('borough-park','Borough Park','Brooklyn'),
  ('brighton-beach','Brighton Beach & Coney Island','Brooklyn'),('east-new-york','East New York','Brooklyn'),
  ('astoria','Astoria','Queens'),('long-island-city','Long Island City','Queens'),
  ('sunnyside','Sunnyside & Woodside','Queens'),('jackson-heights','Jackson Heights','Queens'),
  ('elmhurst','Elmhurst & Corona','Queens'),('flushing','Flushing','Queens'),
  ('forest-hills','Forest Hills & Rego Park','Queens'),('ridgewood','Ridgewood','Queens'),
  ('jamaica','Jamaica','Queens'),('bayside','Bayside','Queens'),
  ('richmond-hill','Richmond Hill & Ozone Park','Queens'),('the-rockaways','The Rockaways','Queens'),
  ('mott-haven','Mott Haven','The Bronx'),('south-bronx','South Bronx','The Bronx'),
  ('fordham','Fordham & Belmont','The Bronx'),('riverdale','Riverdale','The Bronx'),
  ('pelham-bay','Pelham Bay','The Bronx'),('parkchester','Parkchester','The Bronx'),
  ('st-george','St. George','Staten Island'),('mid-island','Mid-Island','Staten Island'),
  ('south-shore','South Shore','Staten Island');

-- Short free-text labels (market names): 1-60 characters each
create or replace function private.valid_labels(t text[], max_n int)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(cardinality(t), 0) <= max_n
     and not exists (select 1 from unnest(t) x where char_length(btrim(x)) not between 1 and 60);
$$;

-- Short lowercase tags: diets, cuisines, post tags
create or replace function private.valid_tags(t text[], max_n int)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(cardinality(t), 0) <= max_n
     and not exists (select 1 from unnest(t) x where x !~ '^[a-z0-9][a-z0-9_-]{0,29}$');
$$;

-- ---------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) between 1 and 40),
  bio text check (char_length(bio) <= 280),
  is_public boolean not null default false,
  neighborhood text references public.neighborhoods(slug),
  markets text[] not null default '{}' check (private.valid_labels(markets, 8)),
  diets text[] not null default '{}',
  cuisines text[] not null default '{}',
  cooks_for text[] not null default '{}' check (cooks_for <@ array['adults','kids','toddlers','infants']),
  show_cooks_for boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (private.valid_tags(diets, 12) and private.valid_tags(cuisines, 12))
);
alter table public.profiles enable row level security;
create index profiles_neighborhood_idx on public.profiles(neighborhood);

-- Your own row only. Everyone else's profile comes through the RPCs below.
create policy "own profile read" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_permanent_user()));
create policy "own profile create" on public.profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_permanent_user()));
create policy "own profile update" on public.profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_permanent_user()))
  with check (user_id = (select auth.uid()));
create policy "own profile delete" on public.profiles for delete to authenticated
  using (user_id = (select auth.uid()));

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- Follows, blocks, reports
-- ---------------------------------------------------------------------
create table public.follows (
  follower uuid not null references public.profiles(user_id) on delete cascade,
  followee uuid not null references public.profiles(user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index follows_followee_idx on public.follows(followee, status);
alter table public.follows enable row level security;
-- Both sides can see the edge; it is created and accepted only through RPCs.
create policy "see own follows" on public.follows for select to authenticated
  using ((follower = (select auth.uid()) or followee = (select auth.uid())) and (select private.is_permanent_user()));
create policy "end own follows" on public.follows for delete to authenticated
  using (follower = (select auth.uid()) or followee = (select auth.uid()));

create table public.blocks (
  blocker uuid not null references auth.users(id) on delete cascade default auth.uid(),
  blocked uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index blocks_blocked_idx on public.blocks(blocked);
alter table public.blocks enable row level security;
create policy "see own blocks" on public.blocks for select to authenticated
  using (blocker = (select auth.uid()));
create policy "remove own blocks" on public.blocks for delete to authenticated
  using (blocker = (select auth.uid()));

create table public.reports (
  id bigint generated always as identity primary key,
  reporter uuid not null references auth.users(id) on delete cascade default auth.uid(),
  reported_user uuid references auth.users(id) on delete set null,
  post_id uuid,
  event_id uuid,
  reason text not null check (reason in ('spam','harassment','unsafe_food','privacy','other')),
  details text check (char_length(details) <= 500),
  status text not null default 'open' check (status in ('open','reviewed','actioned')),
  created_at timestamptz not null default now()
);
create index reports_reporter_idx on public.reports(reporter);
alter table public.reports enable row level security;
-- Written through report(); read in the Supabase dashboard (service role) only.
create policy "see own reports" on public.reports for select to authenticated
  using (reporter = (select auth.uid()));

-- ---------------------------------------------------------------------
-- Visibility helpers
-- ---------------------------------------------------------------------
create or replace function private.blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.blocks
                 where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function private.is_follower(f uuid, target uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.follows
                 where follower = f and followee = target and status = 'accepted');
$$;

-- Can the signed-in user see this person's profile details and followers-only posts?
create or replace function private.can_see_profile(owner uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and (
    owner = (select auth.uid())
    or (not private.blocked_between(owner, (select auth.uid()))
        and exists (select 1 from public.profiles p where p.user_id = owner
                    and (p.is_public or private.is_follower((select auth.uid()), owner))))
  );
$$;

-- A post is visible to its author; to approved followers; and to everyone signed in
-- only when the post is public AND the author's profile is public. Blocks win.
create or replace function private.can_view_post(author uuid, audience text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and (
    author = (select auth.uid())
    or (not private.blocked_between(author, (select auth.uid()))
        and (private.is_follower((select auth.uid()), author)
             or (audience = 'public' and exists (select 1 from public.profiles p
                                                 where p.user_id = author and p.is_public))))
  );
$$;

-- Resolve a handle to a user the caller may interact with (null if unknown or blocked).
create or replace function private.user_by_handle(h text)
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.user_id from public.profiles p
  where p.handle = lower(btrim(h))
    and not private.blocked_between(p.user_id, (select auth.uid()));
$$;

create or replace function private.assert_profile()
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where user_id = me) then
    raise exception 'Set up your profile first' using errcode = '42501';
  end if;
  return me;
end $$;

-- ---------------------------------------------------------------------
-- Posts and likes
-- ---------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(user_id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('recipe','list','note')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text check (char_length(body) <= 2000),
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) <= 32000),
  tags text[] not null default '{}' check (private.valid_tags(tags, 8)),
  neighborhood text references public.neighborhoods(slug),
  market text check (char_length(btrim(market)) between 1 and 60),
  audience text not null default 'followers' check (audience in ('followers','public')),
  created_at timestamptz not null default now()
);
create index posts_author_idx on public.posts(author_id, created_at desc);
create index posts_created_idx on public.posts(created_at desc);
create index posts_tags_idx on public.posts using gin(tags);
create index posts_neighborhood_idx on public.posts(neighborhood);
alter table public.posts enable row level security;
create policy "visible posts" on public.posts for select to authenticated
  using ((select private.can_view_post(author_id, audience)));
-- Created through publish_post() so snapshots come from data the author can read.
create policy "author updates post" on public.posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "author deletes post" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));
revoke update on public.posts from authenticated;
grant update (title, body, tags, neighborhood, market, audience) on public.posts to authenticated;

create table public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index post_likes_user_idx on public.post_likes(user_id);
alter table public.post_likes enable row level security;
create policy "see own likes" on public.post_likes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "like visible posts" on public.post_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id));
create policy "unlike" on public.post_likes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Publish a recipe from your household, your household's market list, or a note.
-- The snapshot copies only names, quantities and steps (never who added what).
create or replace function public.publish_post(
  p_kind text, p_title text, p_body text default null, p_tags text[] default '{}',
  p_neighborhood text default null, p_market text default null, p_audience text default 'followers',
  p_household uuid default null, p_recipe bigint default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); snap jsonb := '{}'::jsonb; r public.recipes; pid uuid;
begin
  if p_kind = 'recipe' then
    select * into r from public.recipes where id = p_recipe;
    if r.id is null or r.household_id is null or not private.is_member(r.household_id) then
      raise exception 'Pick one of your own recipes to publish';
    end if;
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
  elsif p_kind <> 'note' then
    raise exception 'Unknown post type';
  end if;

  insert into public.posts(author_id, kind, title, body, payload, tags, neighborhood, market, audience)
  values (me, p_kind, btrim(p_title), nullif(btrim(p_body), ''), snap,
          coalesce(array(select distinct lower(btrim(t)) from unnest(p_tags) t where btrim(t) <> ''), '{}'),
          nullif(p_neighborhood, ''), nullif(btrim(p_market), ''), coalesce(p_audience, 'followers'))
  returning id into pid;
  return pid;
end $$;

-- Feed. scope: following (you + people you follow), discover (public posts), mine, or a person's handle.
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
  where private.can_view_post(p.author_id, p.audience)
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
-- People: profiles, search, follows, blocks, suggestions
-- ---------------------------------------------------------------------
create or replace function public.get_profile(p_handle text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid(); p public.profiles; visible boolean; f text; nb record;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into p from public.profiles where user_id = private.user_by_handle(p_handle);
  if p.user_id is null then return null; end if;
  visible := private.can_see_profile(p.user_id);
  select status into f from public.follows where follower = me and followee = p.user_id;
  select label, borough into nb from public.neighborhoods where slug = p.neighborhood;
  return jsonb_build_object(
    'handle', p.handle, 'display_name', p.display_name, 'is_public', p.is_public,
    'is_me', p.user_id = me, 'can_view', visible,
    'follow_status', coalesce(f, 'none'),
    'follows_me', exists (select 1 from public.follows where follower = p.user_id and followee = me and status = 'accepted'),
    'followers', (select count(*) from public.follows where followee = p.user_id and status = 'accepted'),
    'following', (select count(*) from public.follows where follower = p.user_id and status = 'accepted'),
    'posts', case when visible then (select count(*) from public.posts x where x.author_id = p.user_id and private.can_view_post(x.author_id, x.audience)) end,
    'bio', case when visible then p.bio end,
    'neighborhood', case when visible then nb.label end,
    'borough', case when visible then nb.borough end,
    'markets', case when visible then to_jsonb(p.markets) end,
    'diets', case when visible then to_jsonb(p.diets) end,
    'cuisines', case when visible then to_jsonb(p.cuisines) end,
    'cooks_for', case when visible and (p.show_cooks_for or p.user_id = me) then to_jsonb(p.cooks_for) end);
end $$;

-- Public profiles by handle or name; a private profile only on an exact handle match.
create or replace function public.search_people(p_query text)
returns table (handle text, display_name text, is_public boolean, neighborhood_label text, follow_status text)
language sql stable security definer set search_path = ''
as $$
  select p.handle, p.display_name, p.is_public,
         case when p.is_public then n.label end,
         coalesce((select f.status from public.follows f where f.follower = auth.uid() and f.followee = p.user_id), 'none')
  from public.profiles p
  left join public.neighborhoods n on n.slug = p.neighborhood
  where private.is_permanent_user()
    and char_length(btrim(p_query)) >= 2
    and p.user_id <> auth.uid()
    and not private.blocked_between(p.user_id, auth.uid())
    and ((p.is_public and (p.handle ilike '%' || btrim(p_query) || '%' or p.display_name ilike '%' || btrim(p_query) || '%'))
         or p.handle = lower(btrim(p_query)))
  order by (p.handle = lower(btrim(p_query))) desc, p.handle
  limit 20;
$$;

-- People who cook like you: public profiles only, scored on what they chose to share.
create or replace function public.suggest_people(p_limit int default 12)
returns table (handle text, display_name text, neighborhood_label text, score int, reasons text[])
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare me public.profiles;
begin
  select * into me from public.profiles where user_id = private.assert_profile();
  return query
  with c as (
    select p.*, n.label as nlabel, n.borough,
      array(select unnest(p.diets) intersect select unnest(me.diets)) as d,
      array(select unnest(p.cuisines) intersect select unnest(me.cuisines)) as cu,
      case when p.show_cooks_for then array(select unnest(p.cooks_for) intersect select unnest(me.cooks_for) except select 'adults') else '{}' end as cf,
      array(select m from unnest(p.markets) m where lower(m) in (select lower(x) from unnest(me.markets) x)) as mk,
      (select borough from public.neighborhoods where slug = me.neighborhood) as my_borough
    from public.profiles p
    left join public.neighborhoods n on n.slug = p.neighborhood
    where p.is_public and p.user_id <> me.user_id
      and not private.blocked_between(p.user_id, me.user_id)
      and not exists (select 1 from public.follows f where f.follower = me.user_id and f.followee = p.user_id)
  ), s as (
    select c.*,
      3 * cardinality(c.d) + 2 * cardinality(c.cu) + 3 * cardinality(c.cf) + 2 * cardinality(c.mk)
      + case when c.neighborhood is not null and c.neighborhood = me.neighborhood then 3
             when c.borough is not null and c.borough = c.my_borough then 1 else 0 end as sc
    from c
  )
  select s.handle, s.display_name, s.nlabel, s.sc::int,
    array_remove(array[
      case when s.neighborhood = me.neighborhood then 'Also in ' || s.nlabel
           when s.borough = s.my_borough then 'Also in ' || s.borough end,
      case when cardinality(s.cf) > 0 then 'Also cooks for ' || array_to_string(s.cf, ', ') end,
      case when cardinality(s.d) > 0 then 'Eats ' || replace(array_to_string(s.d, ', '), '_', ' ') end,
      case when cardinality(s.cu) > 0 then 'Loves ' || replace(array_to_string(s.cu, ', '), '_', ' ') || ' food' end,
      case when cardinality(s.mk) > 0 then 'Shops at ' || array_to_string(s.mk, ', ') end
    ], null)
  from s where s.sc > 0
  order by s.sc desc, s.created_at desc
  limit least(greatest(coalesce(p_limit, 12), 1), 30);
end $$;

create or replace function public.follow(p_handle text)
returns text language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid := private.user_by_handle(p_handle); st text;
begin
  if them is null then raise exception 'No one with that handle'; end if;
  if them = me then raise exception 'That is you'; end if;
  select case when is_public then 'accepted' else 'pending' end into st from public.profiles where user_id = them;
  insert into public.follows(follower, followee, status) values (me, them, st)
  on conflict (follower, followee) do nothing;
  return (select status from public.follows where follower = me and followee = them);
end $$;

create or replace function public.unfollow(p_handle text)
returns void language sql security definer set search_path = ''
as $$
  delete from public.follows f using public.profiles p
  where p.handle = lower(btrim(p_handle)) and f.followee = p.user_id and f.follower = auth.uid();
$$;

-- Accept or decline a request; declining also removes an existing follower.
create or replace function public.respond_follow(p_handle text, p_accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid;
begin
  select user_id into them from public.profiles where handle = lower(btrim(p_handle));
  if p_accept then
    update public.follows set status = 'accepted' where follower = them and followee = me;
  else
    delete from public.follows where follower = them and followee = me;
  end if;
end $$;

create or replace function public.my_connections()
returns table (handle text, display_name text, relation text)
language sql stable security definer set search_path = ''
as $$
  select p.handle, p.display_name,
         case when f.followee = auth.uid() and f.status = 'pending' then 'request'
              when f.followee = auth.uid() then 'follower'
              when f.status = 'pending' then 'requested'
              else 'following' end
  from public.follows f
  join public.profiles p on p.user_id = case when f.followee = auth.uid() then f.follower else f.followee end
  where private.is_permanent_user() and (f.follower = auth.uid() or f.followee = auth.uid())
  union all
  select p.handle, p.display_name, 'blocked'
  from public.blocks b join public.profiles p on p.user_id = b.blocked
  where b.blocker = auth.uid()
  order by 3, 1;
$$;

create or replace function public.block_user(p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid;
begin
  select user_id into them from public.profiles where handle = lower(btrim(p_handle));
  if them is null or them = me then raise exception 'No one with that handle'; end if;
  insert into public.blocks(blocker, blocked) values (me, them) on conflict do nothing;
  delete from public.follows where (follower = me and followee = them) or (follower = them and followee = me);
  -- Leave each other's events
  delete from public.event_guests g using public.events e
   where g.event_id = e.id and ((e.host_id = me and g.user_id = them) or (e.host_id = them and g.user_id = me));
end $$;

create or replace function public.unblock_user(p_handle text)
returns void language sql security definer set search_path = ''
as $$
  delete from public.blocks b using public.profiles p
  where p.handle = lower(btrim(p_handle)) and b.blocked = p.user_id and b.blocker = auth.uid();
$$;

create or replace function public.report(p_reason text, p_details text default null,
  p_post uuid default null, p_handle text default null, p_event uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); who uuid;
begin
  select user_id into who from public.profiles where handle = lower(btrim(p_handle));
  if who is null and p_post is not null then select author_id into who from public.posts where id = p_post; end if;
  insert into public.reports(reporter, reported_user, post_id, event_id, reason, details)
  values (me, who, p_post, p_event, p_reason, nullif(btrim(p_details), ''));
end $$;

-- ---------------------------------------------------------------------
-- Parties and potlucks
-- ---------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(user_id) on delete cascade default auth.uid(),
  kind text not null default 'potluck' check (kind in ('potluck','party')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  starts_at timestamptz not null,
  neighborhood text references public.neighborhoods(slug),
  details text check (char_length(details) <= 1000),   -- only host and guests can read it
  created_at timestamptz not null default now()
);
create index events_host_idx on public.events(host_id, starts_at);

create table public.event_guests (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  rsvp text not null default 'invited' check (rsvp in ('invited','going','maybe','declined')),
  invited_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_guests_user_idx on public.event_guests(user_id);

create table public.event_dishes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 60),
  course text not null default 'main' check (course in ('main','side','salad','dessert','drink','snack','supplies')),
  recipe_id bigint references public.recipes(id) on delete set null,
  recipe_title text,
  note text check (char_length(note) <= 140),
  created_by uuid not null references auth.users(id) on delete cascade default auth.uid(),
  claimed_by uuid references auth.users(id) on delete set null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index event_dishes_event_idx on public.event_dishes(event_id);
create index event_dishes_claimed_idx on public.event_dishes(claimed_by);
create index event_dishes_created_idx on public.event_dishes(created_by);
create index event_dishes_recipe_idx on public.event_dishes(recipe_id);

create or replace function private.can_see_event(eid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.events e where e.id = eid and (
      e.host_id = (select auth.uid())
      or exists (select 1 from public.event_guests g where g.event_id = e.id and g.user_id = (select auth.uid()))));
$$;
create or replace function private.is_host(eid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (select 1 from public.events where id = eid and host_id = (select auth.uid()));
$$;

alter table public.events enable row level security;
alter table public.event_guests enable row level security;
alter table public.event_dishes enable row level security;

create policy "host and guests see event" on public.events for select to authenticated
  using ((select private.can_see_event(id)));
create policy "host creates event" on public.events for insert to authenticated
  with check (host_id = (select auth.uid()) and (select private.is_permanent_user()) and exists (select 1 from public.profiles where user_id = (select auth.uid())));
create policy "host edits event" on public.events for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy "host deletes event" on public.events for delete to authenticated
  using (host_id = (select auth.uid()));

create policy "host and guests see guests" on public.event_guests for select to authenticated
  using ((select private.can_see_event(event_id)));
create policy "guest answers" on public.event_guests for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "guest leaves or host removes" on public.event_guests for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_host(event_id)));
revoke update on public.event_guests from authenticated;
grant update (rsvp) on public.event_guests to authenticated;

create policy "host and guests see dishes" on public.event_dishes for select to authenticated
  using ((select private.can_see_event(event_id)));
create policy "host and guests add dishes" on public.event_dishes for insert to authenticated
  with check (created_by = (select auth.uid()) and (select private.can_see_event(event_id))
              and (claimed_by is null or claimed_by = (select auth.uid())));
create policy "host or adder removes dish" on public.event_dishes for delete to authenticated
  using ((select private.is_host(event_id)) or (created_by = (select auth.uid()) and (claimed_by is null or claimed_by = (select auth.uid()))));
-- claims go through claim_dish / unclaim_dish so two guests can't take the same dish
revoke update on public.event_dishes from authenticated;

-- Invite people who follow you, people you follow, or people in your household.
create or replace function public.invite_to_event(p_event uuid, p_handle text)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); them uuid := private.user_by_handle(p_handle);
begin
  if not private.is_host(p_event) then raise exception 'Only the host can invite'; end if;
  if them is null or them = me then raise exception 'No one with that handle'; end if;
  if not (private.is_follower(them, me) or private.is_follower(me, them)
          or exists (select 1 from public.household_members a join public.household_members b using (household_id)
                     where a.user_id = me and b.user_id = them)) then
    raise exception 'You can invite people who follow you, people you follow, or your household';
  end if;
  insert into public.event_guests(event_id, user_id) values (p_event, them) on conflict do nothing;
end $$;

-- Atomically claim an open dish; returns false if someone got there first.
create or replace function public.claim_dish(p_dish uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare eid uuid; n int;
begin
  select event_id into eid from public.event_dishes where id = p_dish;
  if eid is null or not private.can_see_event(eid) then raise exception 'Dish not found'; end if;
  update public.event_dishes set claimed_by = auth.uid(), claimed_at = now()
   where id = p_dish and claimed_by is null;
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
  update public.event_dishes set claimed_by = null, claimed_at = null
   where id = p_dish and (claimed_by = auth.uid() or private.is_host(eid));
end $$;

-- Events you host or are invited to, with dish counts.
create or replace function public.my_events()
returns table (id uuid, kind text, title text, starts_at timestamptz, neighborhood_label text,
               host_handle text, is_host boolean, my_rsvp text, dishes int, open_dishes int, going int)
language sql stable security definer set search_path = ''
as $$
  select e.id, e.kind, e.title, e.starts_at, n.label, h.handle, e.host_id = auth.uid(),
         (select g.rsvp from public.event_guests g where g.event_id = e.id and g.user_id = auth.uid()),
         (select count(*)::int from public.event_dishes d where d.event_id = e.id),
         (select count(*)::int from public.event_dishes d where d.event_id = e.id and d.claimed_by is null),
         (select count(*)::int from public.event_guests g where g.event_id = e.id and g.rsvp = 'going')
  from public.events e
  join public.profiles h on h.user_id = e.host_id
  left join public.neighborhoods n on n.slug = e.neighborhood
  where private.can_see_event(e.id)
  order by e.starts_at;
$$;

-- One event with guests and dishes (handles only), for host and guests.
create or replace function public.event_detail(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid(); e public.events;
begin
  if not private.can_see_event(p_event) then raise exception 'Event not found'; end if;
  select * into e from public.events where id = p_event;
  return jsonb_build_object(
    'id', e.id, 'kind', e.kind, 'title', e.title, 'starts_at', e.starts_at, 'details', e.details,
    'neighborhood', e.neighborhood,
    'neighborhood_label', (select label from public.neighborhoods where slug = e.neighborhood),
    'is_host', e.host_id = me,
    'host', (select jsonb_build_object('handle', handle, 'display_name', display_name) from public.profiles where user_id = e.host_id),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'display_name', p.display_name, 'rsvp', g.rsvp, 'is_me', g.user_id = me) order by p.handle)
                        from public.event_guests g join public.profiles p on p.user_id = g.user_id where g.event_id = e.id), '[]'::jsonb),
    'dishes', coalesce((select jsonb_agg(jsonb_build_object(
                          'id', d.id, 'label', d.label, 'course', d.course, 'recipe_id', d.recipe_id, 'recipe_title', d.recipe_title,
                          'note', d.note, 'claimed_by', cp.handle, 'mine', d.claimed_by = me,
                          'can_remove', e.host_id = me or (d.created_by = me and (d.claimed_by is null or d.claimed_by = me)))
                          order by array_position(array['main','side','salad','dessert','drink','snack','supplies'], d.course), d.created_at)
                        from public.event_dishes d left join public.profiles cp on cp.user_id = d.claimed_by
                        where d.event_id = e.id), '[]'::jsonb));
end $$;

-- Put dishes on your household market list: the dishes you claimed, or (host only)
-- every dish nobody has claimed yet. A dish linked to a recipe you can read adds that
-- recipe's missing ingredients; any other dish is added by name.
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
      and case when p_scope = 'open' then x.claimed_by is null else x.claimed_by = auth.uid() end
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
-- Event chat
-- ---------------------------------------------------------------------
create table public.event_messages (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.events(id) on delete cascade,
  author_id uuid not null references public.profiles(user_id) on delete cascade default auth.uid(),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index event_messages_event_idx on public.event_messages(event_id, created_at);
create index event_messages_author_idx on public.event_messages(author_id);
alter table public.event_messages enable row level security;
create policy "host and guests read chat" on public.event_messages for select to authenticated
  using ((select private.can_see_event(event_id)));
create policy "host and guests post" on public.event_messages for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_see_event(event_id)));
create policy "delete own message or host" on public.event_messages for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.is_host(event_id)));

create or replace function public.event_chat(p_event uuid, p_after bigint default 0)
returns table (id bigint, body text, created_at timestamptz, author_handle text, author_name text, mine boolean)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.body, m.created_at, p.handle, p.display_name, m.author_id = auth.uid()
  from public.event_messages m join public.profiles p on p.user_id = m.author_id
  where private.can_see_event(p_event) and m.event_id = p_event and m.id > coalesce(p_after, 0)
    and not private.blocked_between(m.author_id, auth.uid())
  order by m.id limit 200;
$$;

-- ---------------------------------------------------------------------
-- In-app notifications (no email, no push). Written only by the triggers below.
-- ---------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete cascade,
  type text not null check (type in ('follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated')),
  post_id uuid references public.posts(id) on delete cascade,
  event_id uuid references public.events(id) on delete cascade,
  detail text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index notifications_actor_idx on public.notifications(actor_id);
create index notifications_post_idx on public.notifications(post_id);
create index notifications_event_idx on public.notifications(event_id);
alter table public.notifications enable row level security;
create policy "own notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mark own read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "clear own" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function private.notify(recipient uuid, actor uuid, t text, pid uuid default null, eid uuid default null, d text default null)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications(user_id, actor_id, type, post_id, event_id, detail)
  select recipient, actor, t, pid, eid, left(d, 140)
  where recipient is not null and recipient is distinct from actor
    and not private.blocked_between(recipient, actor);
$$;

create or replace function private.on_follow()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.followee, new.follower, case new.status when 'pending' then 'follow_request' else 'follow' end);
  elsif old.status = 'pending' and new.status = 'accepted' then
    perform private.notify(new.follower, new.followee, 'follow_accepted');
  end if;
  return null;
end $$;
create trigger follows_notify after insert or update on public.follows
  for each row execute function private.on_follow();

create or replace function private.on_like()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify((select author_id from public.posts where id = new.post_id), new.user_id, 'like', new.post_id);
  return null;
end $$;
create trigger likes_notify after insert on public.post_likes
  for each row execute function private.on_like();

create or replace function private.on_guest()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare e public.events;
begin
  select * into e from public.events where id = new.event_id;
  if tg_op = 'INSERT' then
    perform private.notify(new.user_id, e.host_id, 'invite', null, e.id, e.title);
  elsif new.rsvp is distinct from old.rsvp then
    perform private.notify(e.host_id, new.user_id, 'rsvp', null, e.id, new.rsvp);
  end if;
  return null;
end $$;
create trigger guests_notify after insert or update on public.event_guests
  for each row execute function private.on_guest();

create or replace function private.on_dish()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.claimed_by is not null and old.claimed_by is null then
    perform private.notify((select host_id from public.events where id = new.event_id), new.claimed_by, 'dish_claimed', null, new.event_id, new.label);
  end if;
  return null;
end $$;
create trigger dishes_notify after update on public.event_dishes
  for each row execute function private.on_dish();

-- Chat: tell the host and everyone not declining, once per sender per 10 minutes.
create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r uuid;
begin
  for r in
    select host_id from public.events where id = new.event_id
    union select user_id from public.event_guests where event_id = new.event_id and rsvp <> 'declined'
  loop
    if not exists (select 1 from public.notifications n where n.user_id = r and n.actor_id = new.author_id
                   and n.event_id = new.event_id and n.type = 'event_message'
                   and n.read_at is null and n.created_at > now() - interval '10 minutes') then
      perform private.notify(r, new.author_id, 'event_message', null, new.event_id, new.body);
    end if;
  end loop;
  return null;
end $$;
create trigger messages_notify after insert on public.event_messages
  for each row execute function private.on_message();

-- Time or place changed: tell the guests.
create or replace function private.on_event_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare r uuid;
begin
  if new.starts_at is distinct from old.starts_at or new.neighborhood is distinct from old.neighborhood
     or new.details is distinct from old.details then
    for r in select user_id from public.event_guests where event_id = new.id and rsvp <> 'declined' loop
      perform private.notify(r, new.host_id, 'event_updated', null, new.id, new.title);
    end loop;
  end if;
  return null;
end $$;
create trigger events_notify after update on public.events
  for each row execute function private.on_event_update();

create or replace function public.my_notifications(p_limit int default 40)
returns table (id bigint, type text, created_at timestamptz, read boolean, actor_handle text, actor_name text,
               post_id uuid, post_title text, event_id uuid, event_title text, detail text)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.type, n.created_at, n.read_at is not null, a.handle, a.display_name,
         n.post_id, p.title, n.event_id, e.title, n.detail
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
-- Grants: signed-in users only
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.publish_post(text,text,text,text[],text,text,text,uuid,bigint)',
    'public.get_feed(text,text,text,text,text,timestamptz,int)',
    'public.get_profile(text)', 'public.search_people(text)', 'public.suggest_people(int)',
    'public.follow(text)', 'public.unfollow(text)', 'public.respond_follow(text,boolean)',
    'public.my_connections()', 'public.block_user(text)', 'public.unblock_user(text)',
    'public.report(text,text,uuid,text,uuid)',
    'public.invite_to_event(uuid,text)', 'public.claim_dish(uuid)', 'public.unclaim_dish(uuid)',
    'public.my_events()', 'public.event_detail(uuid)', 'public.event_to_list(uuid,uuid,text)',
    'public.event_chat(uuid,bigint)', 'public.my_notifications(int)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  foreach f in array array[
    'private.blocked_between(uuid,uuid)', 'private.is_follower(uuid,uuid)', 'private.can_see_profile(uuid)',
    'private.can_view_post(uuid,text)', 'private.user_by_handle(text)', 'private.assert_profile()',
    'private.can_see_event(uuid)', 'private.is_host(uuid)',
    'private.valid_tags(text[],int)', 'private.valid_labels(text[],int)', 'private.touch_updated_at()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- trigger-only helpers: nobody calls these directly
  foreach f in array array[
    'private.notify(uuid,uuid,text,uuid,uuid,text)', 'private.on_follow()', 'private.on_like()', 'private.on_guest()',
    'private.on_dish()', 'private.on_message()', 'private.on_event_update()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- anon never touches the social tables
revoke all on public.profiles, public.follows, public.blocks, public.reports, public.posts,
  public.post_likes, public.events, public.event_guests, public.event_dishes, public.neighborhoods,
  public.event_messages, public.notifications from anon;

-- Live updates: dish claims, chat, and the notification bell
alter publication supabase_realtime add table public.event_dishes, public.event_messages, public.notifications;
