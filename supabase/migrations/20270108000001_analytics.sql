-- Usage analytics and error tracking, kept in this database (no outside service).
--
-- * private.app_events: what screens people open and the steps of sign-up and setup. The browser
--   sends small batches through public.track(). No names, emails, item names or free text: only
--   an event name, a page, a few short labels, a random device id and (when signed in) the user id.
-- * private.user_milestones: the first and latest time each person added to the pantry, the
--   market list or the meal plan, cooked a recipe or saved one of their own. Filled by triggers on
--   those tables, so every way in (typing, scans, receipts, voice, AI chef) is counted the same.
-- * private.app_errors: crashes and error messages people saw, sent through
--   public.log_client_error(), grouped by a fingerprint so one bug is one row in the report.
-- * Admin-only report functions (admin_funnel, admin_setup_steps, admin_pages, admin_errors) read
--   them; nobody else can read any of it. Rows are deleted after 180 days (events) and 90 days
--   (errors), and with the person's account.

-- ---------------------------------------------------------------------
-- 1. Tables (private schema: not reachable through the API)
-- ---------------------------------------------------------------------
create table if not exists private.app_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  device_id uuid not null,
  session_id uuid,
  name text not null check (name ~ '^[a-z][a-z0-9_]{1,47}$'),
  page text check (char_length(page) <= 40),
  props jsonb not null default '{}'::jsonb
    check (jsonb_typeof(props) = 'object' and pg_column_size(props) <= 1024),
  app_version text check (char_length(app_version) <= 40)
);
create index if not exists app_events_name_at_idx on private.app_events(name, at);
create index if not exists app_events_device_at_idx on private.app_events(device_id, at);
create index if not exists app_events_user_at_idx on private.app_events(user_id, at) where user_id is not null;
revoke all on private.app_events from public, anon, authenticated;

create table if not exists private.user_milestones (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('pantry_item','list_item','planned_meal','cooked','own_recipe')),
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  times int not null default 1,
  primary key (user_id, kind)
);
revoke all on private.user_milestones from public, anon, authenticated;

create table if not exists private.app_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  device_id uuid,
  kind text not null check (kind in ('error','promise','react','shown')),
  message text not null,
  stack text,
  page text,
  user_agent text,
  app_version text,
  fingerprint text not null
);
create index if not exists app_errors_at_idx on private.app_errors(at);
create index if not exists app_errors_fp_idx on private.app_errors(fingerprint, at);
create index if not exists app_errors_device_idx on private.app_errors(device_id, at);
revoke all on private.app_errors from public, anon, authenticated;

-- The signed-in user, or null for someone on the sign-in page.
create or replace function private.current_person()
returns uuid language sql stable security definer set search_path = ''
as $$ select case when private.is_permanent_user() then (select auth.uid()) end $$;
revoke execute on function private.current_person() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Sending events and errors from the app
-- ---------------------------------------------------------------------
-- p_events: [{ "name": "page_view", "page": "pantry", "props": {...}, "at": "<iso time>" }, ...]
-- Up to 30 per call. A device that sends more than 600 events in 10 minutes is ignored for a while.
-- Bad events are skipped, never an error: tracking must not break the app.
create or replace function public.track(p_device uuid, p_session uuid, p_events jsonb, p_app_version text default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.current_person();
  v_recent int;
  v_n int := 0;
  e jsonb;
  v_at timestamptz;
begin
  if p_device is null or jsonb_typeof(p_events) <> 'array' then return 0; end if;
  select count(*) into v_recent from private.app_events
   where device_id = p_device and at > now() - interval '10 minutes';
  if v_recent >= 600 then return 0; end if;

  for e in select value from jsonb_array_elements(p_events) limit 30 loop
    continue when jsonb_typeof(e) <> 'object'
      or coalesce(e->>'name', '') !~ '^[a-z][a-z0-9_]{1,47}$';
    -- Batches can sit in the browser for a moment: keep the time the event happened if it's sane.
    begin
      v_at := (e->>'at')::timestamptz;
    exception when others then v_at := null;
    end;
    if v_at is null or v_at < now() - interval '1 day' or v_at > now() + interval '5 minutes' then v_at := now(); end if;
    begin
      insert into private.app_events(at, user_id, device_id, session_id, name, page, props, app_version)
      values (v_at, v_user, p_device, p_session, e->>'name', left(e->>'page', 40),
              case when jsonb_typeof(e->'props') = 'object' then e->'props' else '{}'::jsonb end,
              left(p_app_version, 40));
      v_n := v_n + 1;
    exception when check_violation then null;   -- oversized props: skip this one
    end;
  end loop;
  return v_n;
end $$;
revoke execute on function public.track(uuid, uuid, jsonb, text) from public;
grant execute on function public.track(uuid, uuid, jsonb, text) to anon, authenticated;

-- Numbers, ids and quoted names in a message vary between users; strip them so one bug groups as one.
create or replace function private.error_fingerprint(p_kind text, p_message text, p_stack text)
returns text language sql immutable set search_path = ''
as $$
  select md5(p_kind || '|' ||
    regexp_replace(regexp_replace(regexp_replace(coalesce(p_message, ''),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', '<id>', 'gi'),
      '"[^"]*"|''[^'']*''', '<text>', 'g'),
      '[0-9]+', '<n>', 'g')
    || '|' ||
    -- The function name in the first stack frame. The file part (its build hash, line and column)
    -- changes with every release, so it's dropped: "at Pantry (index-Ab12.js:10:5)" and Safari's
    -- "Pantry@https://.../index-Ab12.js:10:5" both become "at Pantry" / "Pantry".
    btrim(regexp_replace(regexp_replace(
      split_part(coalesce(p_stack, ''), E'\n', case when coalesce(p_stack, '') ~ '^\S*Error' then 2 else 1 end),
      '\(.*\)|@.*$', '', 'g'), 'https?://\S+', '<url>', 'g')))
$$;

create or replace function public.log_client_error(
  p_device uuid, p_kind text, p_message text, p_stack text default null, p_page text default null,
  p_user_agent text default null, p_app_version text default null)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  v_fp text;
begin
  if p_device is null or p_kind not in ('error','promise','react','shown') or coalesce(btrim(p_message), '') = '' then
    return false;
  end if;
  -- At most 30 errors per device in 10 minutes, and the same error from the same device once a minute.
  if (select count(*) from private.app_errors where device_id = p_device and at > now() - interval '10 minutes') >= 30 then
    return false;
  end if;
  v_fp := private.error_fingerprint(p_kind, left(p_message, 500), left(p_stack, 4000));
  if exists (select 1 from private.app_errors where fingerprint = v_fp and device_id = p_device and at > now() - interval '1 minute') then
    return false;
  end if;
  insert into private.app_errors(user_id, device_id, kind, message, stack, page, user_agent, app_version, fingerprint)
  values (private.current_person(), p_device, p_kind, left(p_message, 500), left(p_stack, 4000), left(p_page, 40),
          left(p_user_agent, 300), left(p_app_version, 40), v_fp);
  return true;
end $$;
revoke execute on function public.log_client_error(uuid, text, text, text, text, text, text) from public;
grant execute on function public.log_client_error(uuid, text, text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Milestones, recorded by triggers on the tables themselves
-- ---------------------------------------------------------------------
create or replace function private.note_milestone()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.current_person();
begin
  -- Cron jobs, Edge Functions using the service key and migrations have no person: not counted.
  if v_user is null then return null; end if;
  insert into private.user_milestones as m (user_id, kind) values (v_user, tg_argv[0])
  on conflict (user_id, kind) do update set last_at = now(), times = m.times + 1;
  return null;
exception when others then
  return null;   -- never let analytics stop someone adding to their pantry
end $$;
revoke execute on function private.note_milestone() from public, anon, authenticated;

drop trigger if exists milestone_pantry_item on public.pantry_items;
create trigger milestone_pantry_item after insert on public.pantry_items
  for each row execute function private.note_milestone('pantry_item');
drop trigger if exists milestone_list_item on public.shopping_items;
create trigger milestone_list_item after insert on public.shopping_items
  for each row execute function private.note_milestone('list_item');
drop trigger if exists milestone_planned_meal on public.meal_plan;
create trigger milestone_planned_meal after insert on public.meal_plan
  for each row execute function private.note_milestone('planned_meal');
drop trigger if exists milestone_cooked_insert on public.recipe_hides;
create trigger milestone_cooked_insert after insert on public.recipe_hides
  for each row when (new.cooked_at is not null) execute function private.note_milestone('cooked');
drop trigger if exists milestone_cooked_update on public.recipe_hides;
create trigger milestone_cooked_update after update of cooked_at on public.recipe_hides
  for each row when (new.cooked_at is not null and new.cooked_at is distinct from old.cooked_at)
  execute function private.note_milestone('cooked');
drop trigger if exists milestone_own_recipe on public.recipes;
create trigger milestone_own_recipe after insert on public.recipes
  for each row when (new.author_id is not null) execute function private.note_milestone('own_recipe');

-- ---------------------------------------------------------------------
-- 4. Reports (app admins only)
-- ---------------------------------------------------------------------
create or replace function private.require_admin()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_app_admin() then raise exception 'Only app admins can see usage reports'; end if;
end $$;
revoke execute on function private.require_admin() from public, anon, authenticated;

-- Where new people drop off. Steps 1-3 count devices on the sign-in page (no account yet);
-- steps 4-12 follow the people whose account was created in the window.
create or replace function public.admin_funnel(p_days int default 30)
returns table(step int, label text, people bigint, counts text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  perform private.require_admin();
  return query
  with dev as (
    select name, count(distinct device_id) n from private.app_events
     where at >= v_since and name in ('auth_viewed','signup_viewed','signup_submitted')
     group by name
  ), cohort as (
    select u.id, u.created_at, u.email_confirmed_at from auth.users u
     where u.created_at >= v_since
       and coalesce(u.is_anonymous, false) = false
  ), m as (
    select c.id, mi.kind from cohort c join private.user_milestones mi on mi.user_id = c.id
  ), opened as (
    select distinct e.user_id, (e.at at time zone 'America/New_York')::date d
      from private.app_events e join cohort c on c.id = e.user_id
     where e.name = 'app_opened'
  )
  select 1, 'Saw the sign-in page', coalesce((select n from dev where name = 'auth_viewed'), 0), 'devices'
  union all select 2, 'Opened Create account', coalesce((select n from dev where name = 'signup_viewed'), 0), 'devices'
  union all select 3, 'Sent the sign-up form', coalesce((select n from dev where name = 'signup_submitted'), 0), 'devices'
  union all select 4, 'Created an account', (select count(*) from cohort), 'people'
  union all select 5, 'Confirmed their email', (select count(*) from cohort where email_confirmed_at is not null), 'people'
  union all select 6, 'Opened the app signed in', (select count(distinct user_id) from opened), 'people'
  -- "Skip for now" also stamps pantry_setup_done_at, so this step uses the setup_done event instead.
  union all select 7, 'Finished setup', (select count(distinct e.user_id) from private.app_events e join cohort c on c.id = e.user_id
                                           where e.name = 'setup_done'), 'people'
  union all select 8, 'Added to the pantry', (select count(*) from m where kind = 'pantry_item'), 'people'
  union all select 9, 'Added to the market list', (select count(*) from m where kind = 'list_item'), 'people'
  union all select 10, 'Planned a meal', (select count(*) from m where kind = 'planned_meal'), 'people'
  union all select 11, 'Cooked a recipe', (select count(*) from m where kind = 'cooked'), 'people'
  union all select 12, 'Came back on another day', (select count(distinct o.user_id) from opened o join cohort c on c.id = o.user_id
                                                     where o.d > (c.created_at at time zone 'America/New_York')::date), 'people'
  order by 1;
end $$;

-- The first-run setup, screen by screen (step 0 Welcome ... 3 Your pantry).
create or replace function public.admin_setup_steps(p_days int default 30)
returns table(step text, people bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  perform private.require_admin();
  return query
  select s.label, count(distinct coalesce(e.user_id::text, e.device_id::text))
    from (values (0, 'setup_step', '0', 'Welcome'), (1, 'setup_step', '1', 'Your cooking'),
                 (2, 'setup_step', '2', 'Your table'), (3, 'setup_step', '3', 'Your pantry'),
                 (4, 'setup_done', null, 'Finished'), (5, 'setup_skipped', null, 'Skipped')) s(ord, name, val, label)
    left join private.app_events e on e.name = s.name and e.at >= v_since
     and (s.val is null or e.props->>'step' = s.val)
   group by s.ord, s.label
   order by s.ord;
end $$;

-- Which pages people use, and how many different people use each.
create or replace function public.admin_pages(p_days int default 30)
returns table(page text, people bigint, views bigint)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)));
begin
  perform private.require_admin();
  return query
  select e.page, count(distinct coalesce(e.user_id::text, e.device_id::text)), count(*)
    from private.app_events e
   where e.name = 'page_view' and e.at >= v_since and e.page is not null
   group by e.page
   order by 2 desc, 3 desc;
end $$;

-- Errors grouped into one row per bug, most widespread first.
create or replace function public.admin_errors(p_days int default 7)
returns table(fingerprint text, kind text, message text, page text, times bigint, people bigint,
              first_at timestamptz, last_at timestamptz, stack text, app_version text, user_agent text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 7), 90)));
begin
  perform private.require_admin();
  return query
  select g.fingerprint, latest.kind, latest.message, latest.page, g.times, g.people, g.first_at, g.last_at,
         latest.stack, latest.app_version, latest.user_agent
    from (select a.fingerprint, count(*) times,
                 count(distinct coalesce(a.user_id::text, a.device_id::text)) people,
                 min(a.at) first_at, max(a.at) last_at, max(a.id) last_id
            from private.app_errors a where a.at >= v_since group by a.fingerprint) g
    join private.app_errors latest on latest.id = g.last_id
   order by g.people desc, g.times desc, g.last_at desc
   limit 100;
end $$;

revoke execute on function public.admin_funnel(int), public.admin_setup_steps(int), public.admin_pages(int),
  public.admin_errors(int) from public, anon;
grant execute on function public.admin_funnel(int), public.admin_setup_steps(int), public.admin_pages(int),
  public.admin_errors(int) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Keep it small: old rows are deleted every night
-- ---------------------------------------------------------------------
create or replace function private.prune_analytics()
returns void language sql security definer set search_path = ''
as $$
  delete from private.app_events where at < now() - interval '180 days';
  delete from private.app_errors where at < now() - interval '90 days';
$$;
revoke execute on function private.prune_analytics() from public, anon, authenticated;

select cron.unschedule('prune-analytics') where exists (select 1 from cron.job where jobname = 'prune-analytics');
select cron.schedule('prune-analytics', '17 8 * * *', $$select private.prune_analytics()$$);
