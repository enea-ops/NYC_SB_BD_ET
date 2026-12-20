-- Alerts and receipts.
--
--  1. alert_prefs: per person, which alerts go to the phone (push) and whether a daily or weekly email
--     digest goes out, plus quiet hours and a private calendar link.
--  2. push_subscriptions: one row per phone or browser that turned alerts on (Web Push).
--  3. New notification kinds: use_soon, event_soon, meal_today, list_added, ran_out, receipt_ready.
--     Every new notification for someone with a phone signed up is handed to the "alerts" Edge Function
--     (through pg_net) unless that kind is switched off or it's their quiet hours.
--  4. A daily job at 7 AM New York time writes the use-soon, event-tomorrow and today's-meals alerts,
--     then asks the function to send the email digests.
--  5. Receipts: each household gets a private forwarding code (receipts+<code>@...), forwarded e-receipts
--     land in receipt_inbox for someone to check, receipt_names remembers what a store's receipt calls
--     things, and add_receipt_items puts a checked receipt in the pantry (and fills the item's usual store/brand).
--
-- Settings the Edge Function needs live in private.app_settings (alerts_url) and Vault (alerts_secret, which
-- this migration makes, and the VAPID keys, which the function makes the first time it needs them).

create extension if not exists pg_net with schema extensions;

create table if not exists private.app_settings (
  key text primary key,
  value text not null
);
revoke all on private.app_settings from public, anon, authenticated;

-- A shared secret so only the database can ask the alerts function to send things.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'alerts_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'alerts_secret', 'Database -> alerts Edge Function');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 1. Alert settings
-- ---------------------------------------------------------------------
create table public.alert_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  push_use_soon boolean not null default true,
  push_events boolean not null default true,
  push_household boolean not null default true,
  push_social boolean not null default true,
  push_meal_plan boolean not null default false,
  email_digest text not null default 'off' check (email_digest in ('off', 'daily', 'weekly')),
  quiet_start smallint not null default 21 check (quiet_start between 0 and 23),
  quiet_end smallint not null default 7 check (quiet_end between 0 and 23),
  calendar_token text unique,
  updated_at timestamptz not null default now()
);
alter table public.alert_prefs enable row level security;
create policy "own prefs read" on public.alert_prefs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own prefs add" on public.alert_prefs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "own prefs change" on public.alert_prefs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "no guest accounts" on public.alert_prefs as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.alert_prefs from anon, authenticated;
grant select on public.alert_prefs to authenticated;
-- The calendar link is made by calendar_token() only, so it is always long and random.
grant insert (user_id, push_use_soon, push_events, push_household, push_social, push_meal_plan, email_digest, quiet_start, quiet_end, updated_at),
      update (push_use_soon, push_events, push_household, push_social, push_meal_plan, email_digest, quiet_start, quiet_end, updated_at)
  on public.alert_prefs to authenticated;

-- Your private calendar link (meal plan and events), made on first ask; p_reset gives a new one
-- so an old shared link stops working.
create or replace function public.calendar_token(p_reset boolean default false)
returns text language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); t text;
begin
  if me is null or not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  insert into public.alert_prefs(user_id) values (me) on conflict (user_id) do nothing;
  select calendar_token into t from public.alert_prefs where user_id = me;
  if t is null or p_reset then
    t := encode(extensions.gen_random_bytes(20), 'hex');
    update public.alert_prefs set calendar_token = t, updated_at = now() where user_id = me;
  end if;
  return t;
end $$;
revoke execute on function public.calendar_token(boolean) from public, anon;
grant execute on function public.calendar_token(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Phones and browsers that get push alerts
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 10 and 100),
  device text check (char_length(device) <= 80),
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  failures int not null default 0
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy "own devices read" on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own devices remove" on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "no guest accounts" on public.push_subscriptions as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, device, created_at, last_sent_at, endpoint), delete on public.push_subscriptions to authenticated;

-- Save this device's push subscription. The endpoint is a secret only that browser knows, so if someone
-- else signs in on the same phone, the device moves to them.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_device text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); sid uuid;
begin
  if me is null or not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  if (select count(*) from public.push_subscriptions where user_id = me and endpoint <> p_endpoint) >= 10 then
    delete from public.push_subscriptions where id = (select id from public.push_subscriptions where user_id = me order by coalesce(last_sent_at, created_at) limit 1);
  end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, device)
  values (me, p_endpoint, p_p256dh, p_auth, left(nullif(btrim(p_device), ''), 80))
  on conflict (endpoint) do update set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth,
    device = excluded.device, failures = 0
  returning id into sid;
  insert into public.alert_prefs(user_id) values (me) on conflict (user_id) do nothing;
  return sid;
end $$;
revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Notifications: new kinds, household alerts, and handing them to push
-- ---------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated',
  'recipe_submitted','recipe_approved','recipe_rejected',
  'group_invite','group_request','group_accepted',
  'task_claimed','task_assigned','task_dropped',
  'use_soon','event_soon','meal_today','list_added','ran_out','receipt_ready'));
alter table public.notifications
  add column household_id uuid references public.households(id) on delete cascade,
  add column extra int not null default 0;          -- "and 3 more"
create index notifications_household_idx on public.notifications(household_id);

-- Which switch in alert settings covers a kind of notification.
create or replace function private.alert_category(t text)
returns text language sql immutable set search_path = ''
as $$
  select case
    when t = 'use_soon' then 'use_soon'
    when t = 'meal_today' then 'meal_plan'
    when t in ('list_added', 'ran_out', 'receipt_ready') then 'household'
    when t in ('event_soon', 'invite', 'rsvp', 'dish_claimed', 'event_message', 'event_updated',
               'task_claimed', 'task_assigned', 'task_dropped') then 'events'
    else 'social' end;
$$;

-- Quiet hours in New York time. Same start and end means no quiet hours.
create or replace function private.in_quiet_hours(qs int, qe int, at timestamptz default now())
returns boolean language sql stable set search_path = ''
as $$
  select case
    when qs = qe then false
    when qs < qe then extract(hour from at at time zone 'America/New_York') >= qs and extract(hour from at at time zone 'America/New_York') < qe
    else extract(hour from at at time zone 'America/New_York') >= qs or extract(hour from at at time zone 'America/New_York') < qe end;
$$;

-- Does this person want this kind pushed right now? No settings row means the defaults.
create or replace function private.wants_push(u uuid, t text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
declare p public.alert_prefs; c text := private.alert_category(t);
begin
  select * into p from public.alert_prefs where user_id = u;
  if p.user_id is null then
    p.push_use_soon := true; p.push_events := true; p.push_household := true; p.push_social := true;
    p.push_meal_plan := false; p.quiet_start := 21; p.quiet_end := 7;
  end if;
  if private.in_quiet_hours(p.quiet_start, p.quiet_end) then return false; end if;
  return case c when 'use_soon' then p.push_use_soon when 'events' then p.push_events when 'household' then p.push_household
                when 'meal_plan' then p.push_meal_plan else p.push_social end;
end $$;

-- Ask the alerts Edge Function to do something (send one push, send the digests).
-- Does nothing until alerts_url is set, and never gets in the way of whatever called it.
create or replace function private.call_alerts(body jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare url text; sec text;
begin
  select value into url from private.app_settings where key = 'alerts_url';
  select decrypted_secret into sec from vault.decrypted_secrets where name = 'alerts_secret';
  if url is null or sec is null then return; end if;
  perform net.http_post(url := url, body := body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-alerts-secret', sec));
exception when others then
  raise warning 'alerts call failed: %', sqlerrm;
end $$;
revoke all on function private.call_alerts(jsonb) from public, anon, authenticated;

create or replace function private.push_new_notification()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.push_subscriptions s where s.user_id = new.user_id)
     and private.wants_push(new.user_id, new.type) then
    perform private.call_alerts(jsonb_build_object('action', 'push', 'id', new.id));
  end if;
  return null;
exception when others then
  return null;     -- a push problem never stops the notification itself
end $$;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.push_new_notification();

-- One household alert per person per hour from the same person: later ones add to "and N more".
create or replace function private.notify_household(hid uuid, actor uuid, t text, what text)
returns void language plpgsql security definer set search_path = ''
as $$
declare m record; nid bigint;
begin
  if actor is null then return; end if;
  for m in select user_id from public.household_members where household_id = hid and user_id <> actor loop
    select id into nid from public.notifications
      where user_id = m.user_id and type = t and household_id = hid and actor_id = actor
        and read_at is null and created_at > now() - interval '1 hour'
      order by created_at desc limit 1;
    if nid is not null then
      update public.notifications set extra = extra + 1 where id = nid;
    else
      insert into public.notifications(user_id, actor_id, type, household_id, detail)
      values (m.user_id, actor, t, hid, left(what, 140));
    end if;
  end loop;
end $$;
revoke all on function private.notify_household(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function private.on_list_added()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify_household(new.household_id, auth.uid(), 'list_added',
    (select name from public.ingredients where id = new.ingredient_id));
  return null;
end $$;
create trigger shopping_items_notify after insert on public.shopping_items
  for each row execute function private.on_list_added();

create or replace function private.on_ran_out()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify_household(new.household_id, auth.uid(), 'ran_out',
    (select name from public.ingredients where id = new.ingredient_id));
  return null;
end $$;
create trigger pantry_runouts_notify after insert or update of ran_out_at on public.pantry_runouts
  for each row execute function private.on_ran_out();

-- The bell's list, now with household alerts.
drop function if exists public.my_notifications(int);
create function public.my_notifications(p_limit int default 40)
returns table (id bigint, type text, created_at timestamptz, read boolean, actor_handle text, actor_name text,
               post_id uuid, post_title text, event_id uuid, event_title text, detail text, guest_name text, group_id uuid,
               household_id uuid, extra int, member_name text)
language sql stable security definer set search_path = ''
as $$
  select n.id, n.type, n.created_at, n.read_at is not null, a.handle, a.display_name,
         n.post_id, p.title, n.event_id, e.title, n.detail, n.guest_name, n.group_id,
         n.household_id, n.extra, hm.display_name
  from public.notifications n
  left join public.profiles a on a.user_id = n.actor_id
  left join public.posts p on p.id = n.post_id
  left join public.events e on e.id = n.event_id
  left join public.household_members hm on hm.household_id = n.household_id and hm.user_id = n.actor_id
  where n.user_id = auth.uid() and private.is_permanent_user()
    and (n.actor_id is null or not private.blocked_between(n.actor_id, auth.uid()))
  order by n.created_at desc
  limit least(greatest(coalesce(p_limit, 40), 1), 100);
$$;
revoke execute on function public.my_notifications(int) from public, anon;
grant execute on function public.my_notifications(int) to authenticated;

-- ---------------------------------------------------------------------
-- 4. The morning alerts (7 AM New York) and the email digest
-- ---------------------------------------------------------------------
create or replace function private.daily_alerts()
returns int language plpgsql security definer set search_path = ''
as $$
declare today date := (now() at time zone 'America/New_York')::date; n int := 0; r record;
begin
  -- Use soon: due today through two days from now, one alert per person per household.
  for r in
    select hm.user_id, s.household_id, s.names, s.total
    from (select p.household_id,
                 array_agg(i.name order by p.expires_on, i.name) as names, count(*)::int as total
          from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
          where p.expires_on between today and today + 2
          group by p.household_id) s
    join public.household_members hm on hm.household_id = s.household_id
    where not exists (select 1 from public.notifications x where x.user_id = hm.user_id and x.type = 'use_soon'
                        and x.household_id = s.household_id and (x.created_at at time zone 'America/New_York')::date = today)
  loop
    insert into public.notifications(user_id, type, household_id, detail, extra)
    values (r.user_id, 'use_soon', r.household_id, left(array_to_string(r.names[1:3], ', '), 140), greatest(r.total - 3, 0));
    n := n + 1;
  end loop;

  -- Event tomorrow: the host and everyone going or maybe.
  for r in
    select e.id as event_id, w.user_id
    from public.events e
    cross join lateral (select e.host_id as user_id
                        union select g.user_id from public.event_guests g where g.event_id = e.id and g.rsvp in ('going', 'maybe')) w
    where (e.starts_at at time zone 'America/New_York')::date = today + 1
      and not exists (select 1 from public.notifications x where x.user_id = w.user_id and x.type = 'event_soon' and x.event_id = e.id)
  loop
    insert into public.notifications(user_id, type, event_id) values (r.user_id, 'event_soon', r.event_id);
    n := n + 1;
  end loop;

  -- Today's meals, only for people who switched it on.
  for r in
    select hm.user_id, m.household_id,
           string_agg(coalesce(rc.title, 'eating out') || ' for ' || m.meal_type, ', '
                      order by array_position(array['breakfast','lunch','snack','dinner'], m.meal_type)) as meals
    from public.meal_plan m
    left join public.recipes rc on rc.id = m.recipe_id
    join public.household_members hm on hm.household_id = m.household_id
    join public.alert_prefs ap on ap.user_id = hm.user_id and ap.push_meal_plan
    where m.day = today
    group by hm.user_id, m.household_id
  loop
    if not exists (select 1 from public.notifications x where x.user_id = r.user_id and x.type = 'meal_today'
                     and x.household_id = r.household_id and (x.created_at at time zone 'America/New_York')::date = today) then
      insert into public.notifications(user_id, type, household_id, detail) values (r.user_id, 'meal_today', r.household_id, left(r.meals, 140));
      n := n + 1;
    end if;
  end loop;

  perform private.call_alerts(jsonb_build_object('action', 'digest'));
  return n;
end $$;
revoke all on function private.daily_alerts() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'daily-alerts';
-- pg_cron runs in UTC: 12:00 UTC is 7 AM in New York in winter, 8 AM in summer.
select cron.schedule('daily-alerts', '0 12 * * *', $$select private.daily_alerts()$$);

-- What the digest email says for each person who wants one today (weekly ones go out on Mondays).
-- Service role only: the alerts function calls it.
create or replace function public.alerts_digest_rows()
returns table (user_id uuid, email text, name text, weekly boolean, use_soon jsonb, events jsonb, meals jsonb, unread int)
language sql stable security definer set search_path = ''
as $$
  with today as (select (now() at time zone 'America/New_York')::date as d)
  select u.id, u.email::text, coalesce(pr.display_name, hm1.display_name), ap.email_digest = 'weekly',
    coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'by', p.expires_on) order by p.expires_on, i.name)
              from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
              where p.household_id in (select household_id from public.household_members where user_id = u.id)
                and p.expires_on between (select d from today) - 1 and (select d from today) + case ap.email_digest when 'weekly' then 7 else 3 end), '[]'),
    coalesce((select jsonb_agg(jsonb_build_object('title', e.title, 'at', e.starts_at) order by e.starts_at)
              from public.events e
              where e.starts_at >= now() and e.starts_at < now() + interval '7 days'
                and (e.host_id = u.id or exists (select 1 from public.event_guests g where g.event_id = e.id and g.user_id = u.id and g.rsvp <> 'declined'))), '[]'),
    coalesce((select jsonb_agg(jsonb_build_object('day', m.day, 'meal', m.meal_type, 'title', coalesce(r.title, 'Eating out'))
                               order by m.day, array_position(array['breakfast','lunch','snack','dinner'], m.meal_type))
              from public.meal_plan m left join public.recipes r on r.id = m.recipe_id
              where m.household_id in (select household_id from public.household_members where user_id = u.id)
                and m.day between (select d from today) and (select d from today) + case ap.email_digest when 'weekly' then 6 else 0 end), '[]'),
    (select count(*)::int from public.notifications n where n.user_id = u.id and n.read_at is null)
  from public.alert_prefs ap
  join auth.users u on u.id = ap.user_id
  left join public.profiles pr on pr.user_id = u.id
  left join lateral (select display_name from public.household_members where user_id = u.id and display_name is not null limit 1) hm1 on true
  where u.email is not null and not coalesce(u.is_anonymous, false)
    and (ap.email_digest = 'daily'
         or (ap.email_digest = 'weekly' and extract(isodow from (select d from today)) = 1));
$$;
revoke all on function public.alerts_digest_rows() from public, anon, authenticated;
grant execute on function public.alerts_digest_rows() to service_role;

-- What one push says: the notification and who it goes to. Service role only.
create or replace function public.alerts_push_payload(p_id bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', n.id, 'user_id', n.user_id, 'type', n.type, 'detail', n.detail, 'extra', n.extra, 'guest_name', n.guest_name,
    'actor', coalesce(hm.display_name, a.display_name, case when a.handle is not null then '@' || a.handle end),
    'event_id', n.event_id, 'event_title', e.title, 'post_title', p.title, 'group_id', n.group_id,
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                               from public.push_subscriptions s where s.user_id = n.user_id), '[]'))
  from public.notifications n
  left join public.profiles a on a.user_id = n.actor_id
  left join public.household_members hm on hm.household_id = n.household_id and hm.user_id = n.actor_id
  left join public.events e on e.id = n.event_id
  left join public.posts p on p.id = n.post_id
  where n.id = p_id and n.read_at is null;
$$;
revoke all on function public.alerts_push_payload(bigint) from public, anon, authenticated;
grant execute on function public.alerts_push_payload(bigint) to service_role;

-- After sending: a gone subscription is removed, one that keeps failing is dropped after 5 tries.
create or replace function public.alerts_push_result(p_sub uuid, p_ok boolean, p_gone boolean default false)
returns void language sql security definer set search_path = ''
as $$
  delete from public.push_subscriptions where id = p_sub and (p_gone or (not p_ok and failures >= 4));
  update public.push_subscriptions
     set last_sent_at = case when p_ok then now() else last_sent_at end,
         failures = case when p_ok then 0 else failures + 1 end
   where id = p_sub;
$$;
revoke all on function public.alerts_push_result(uuid, boolean, boolean) from public, anon, authenticated;
grant execute on function public.alerts_push_result(uuid, boolean, boolean) to service_role;

-- The function's settings: the shared secret and the VAPID keys (service role only).
create or replace function public.alerts_config()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_object_agg(name, decrypted_secret) from vault.decrypted_secrets
  where name in ('alerts_secret', 'vapid_public_key', 'vapid_private_jwk');
$$;
revoke all on function public.alerts_config() from public, anon, authenticated;
grant execute on function public.alerts_config() to service_role;

-- First run: the function makes a VAPID key pair and keeps it here. The first one saved wins.
create or replace function public.alerts_save_vapid(p_public text, p_private_jwk text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from vault.secrets where name = 'vapid_public_key') then return; end if;
  perform vault.create_secret(p_private_jwk, 'vapid_private_jwk', 'Web Push signing key');
  perform vault.create_secret(p_public, 'vapid_public_key', 'Web Push public key');
exception when unique_violation then
  return;
end $$;
revoke all on function public.alerts_save_vapid(text, text) from public, anon, authenticated;
grant execute on function public.alerts_save_vapid(text, text) to service_role;

-- The calendar feed for a private link: meals for two weeks back and eight ahead, and your events.
create or replace function public.calendar_feed(p_token text)
returns table (uid text, title text, starts_at timestamptz, minutes int, all_day boolean, details text)
language sql stable security definer set search_path = ''
as $$
  with me as (select user_id from public.alert_prefs where calendar_token = p_token and char_length(p_token) >= 32)
  select 'meal-' || m.id, initcap(m.meal_type) || ': ' || coalesce(r.title, initcap(replace(m.out_kind, '_', ' '))),
         ((m.day + case m.meal_type when 'breakfast' then time '08:00' when 'lunch' then time '12:30'
                                    when 'snack' then time '15:30' else time '18:30' end) at time zone 'America/New_York'),
         case m.meal_type when 'dinner' then 60 else 30 end, false,
         case when r.minutes is not null then 'About ' || r.minutes || ' minutes' end
  from public.meal_plan m
  left join public.recipes r on r.id = m.recipe_id
  where m.household_id in (select household_id from public.household_members where user_id = (select user_id from me))
    and m.day between (now() at time zone 'America/New_York')::date - 14 and (now() at time zone 'America/New_York')::date + 56
  union all
  select 'event-' || e.id, e.title, e.starts_at, 180, false,
         initcap(e.kind) || case when e.host_id = (select user_id from me) then ', you are hosting' else '' end
  from public.events e
  where e.starts_at > now() - interval '30 days'
    and (e.host_id = (select user_id from me)
         or exists (select 1 from public.event_guests g where g.event_id = e.id and g.user_id = (select user_id from me) and g.rsvp <> 'declined'));
$$;
revoke all on function public.calendar_feed(text) from public, anon, authenticated;
grant execute on function public.calendar_feed(text) to service_role;

-- ---------------------------------------------------------------------
-- 5. Receipts
-- ---------------------------------------------------------------------
alter table public.households add column receipt_code text unique default encode(extensions.gen_random_bytes(6), 'hex');
update public.households set receipt_code = encode(extensions.gen_random_bytes(6), 'hex') where receipt_code is null;
alter table public.households alter column receipt_code set not null;

create or replace function public.reset_receipt_code(p_household uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare c text := encode(extensions.gen_random_bytes(6), 'hex');
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  update public.households set receipt_code = c where id = p_household;
  return c;
end $$;
revoke execute on function public.reset_receipt_code(uuid) from public, anon;
grant execute on function public.reset_receipt_code(uuid) to authenticated;

-- Forwarded e-receipts waiting for someone to check them. Written by the receipts function only.
create table public.receipt_inbox (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  store text check (char_length(store) <= 80),
  sender text check (char_length(sender) <= 200),
  subject text check (char_length(subject) <= 200),
  purchased_on date,
  items jsonb not null default '[]' check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 150),
  status text not null default 'new' check (status in ('new', 'added', 'dismissed')),
  note text check (char_length(note) <= 1000),     -- the start of an email that wasn't a receipt (e.g. a forwarding confirmation)
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index receipt_inbox_household_idx on public.receipt_inbox(household_id, created_at desc);
alter table public.receipt_inbox enable row level security;
create policy "members read" on public.receipt_inbox for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members dismiss" on public.receipt_inbox for update to authenticated
  using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)));
create policy "members delete" on public.receipt_inbox for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.receipt_inbox as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.receipt_inbox from anon, authenticated;
grant select, delete on public.receipt_inbox to authenticated;
grant update (status, done_at) on public.receipt_inbox to authenticated;

create or replace function private.on_receipt_arrived()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications(user_id, type, household_id, detail, extra)
  select m.user_id, 'receipt_ready', new.household_id, new.store, jsonb_array_length(new.items)
  from public.household_members m where m.household_id = new.household_id;
  return null;
end $$;
create trigger receipt_inbox_notify after insert on public.receipt_inbox
  for each row execute function private.on_receipt_arrived();

-- What a store's receipt calls things ("ORG BNLS SKNLS CHKN BRST" -> "chicken breast"), learned from
-- each receipt someone checks, and passed to the AI next time.
create table public.receipt_names (
  household_id uuid not null references public.households(id) on delete cascade,
  store text not null default '' check (char_length(store) <= 80),
  wrote text not null check (char_length(wrote) between 1 and 120),
  name text not null check (char_length(name) between 1 and 120),
  updated_at timestamptz not null default now(),
  primary key (household_id, store, wrote)
);
alter table public.receipt_names enable row level security;
create policy "members read" on public.receipt_names for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members delete" on public.receipt_names for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.receipt_names as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.receipt_names from anon, authenticated;
grant select, delete on public.receipt_names to authenticated;

-- Put a checked receipt (photo, pasted, uploaded or forwarded) in the pantry.
-- p_items: [{ name, quantity, wrote, brand, shelf_life_days }]. Each item's usual store and brand are filled in
-- when the household hasn't set them, and what the receipt wrote is remembered for next time.
create or replace function public.add_receipt_items(p_household uuid, p_store text, p_items jsonb, p_inbox uuid default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare it jsonb; v_name text; v_wrote text; v_brand text; v_store text := nullif(btrim(coalesce(p_store, '')), ''); pid uuid; iid bigint; n int := 0;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 150 then raise exception 'Too many items on one receipt'; end if;
  v_store := left(v_store, 60);
  for it in select * from jsonb_array_elements(p_items) loop
    v_name := lower(btrim(coalesce(it->>'name', '')));
    continue when v_name = '';
    pid := public.add_to_pantry(p_household, v_name, nullif(btrim(coalesce(it->>'quantity', '')), ''), null,
                                nullif(it->>'shelf_life_days', '')::int);
    select ingredient_id into iid from public.pantry_items where id = pid;
    v_wrote := left(btrim(coalesce(it->>'wrote', '')), 120);
    if v_wrote <> '' and lower(v_wrote) <> v_name then
      insert into public.receipt_names(household_id, store, wrote, name)
      values (p_household, lower(coalesce(v_store, '')), lower(v_wrote), left(v_name, 120))
      on conflict (household_id, store, wrote) do update set name = excluded.name, updated_at = now();
    end if;
    v_brand := left(nullif(btrim(coalesce(it->>'brand', '')), ''), 60);
    if v_store is not null or v_brand is not null then
      insert into public.household_item_prefs(household_id, ingredient_id, brand, store)
      values (p_household, iid, v_brand, v_store)
      on conflict (household_id, ingredient_id) do update
        set brand = coalesce(household_item_prefs.brand, excluded.brand),
            store = coalesce(household_item_prefs.store, excluded.store);
    end if;
    n := n + 1;
  end loop;
  if p_inbox is not null then
    update public.receipt_inbox set status = 'added', done_at = now() where id = p_inbox and household_id = p_household;
  end if;
  return n;
end $$;
revoke execute on function public.add_receipt_items(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.add_receipt_items(uuid, text, jsonb, uuid) to authenticated;

-- The forwarding address's code -> its household, and what that household's receipts have taught us.
-- Service role only: the receipts function uses it for forwarded mail.
create or replace function public.receipt_household(p_code text)
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.households where receipt_code = lower(p_code) and char_length(p_code) = 12 $$;
revoke all on function public.receipt_household(text) from public, anon, authenticated;
grant execute on function public.receipt_household(text) to service_role;
