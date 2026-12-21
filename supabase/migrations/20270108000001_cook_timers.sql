-- Cook mode timers that alert your phone when the app is closed.
--
-- While cook mode runs a timer, the app also saves it here (only on a device with phone alerts on).
-- Every 15 seconds a cron job picks up timers that are due, marks them sent and asks the alerts
-- Edge Function to push "<label> timer is done" to that person's phones. Pausing, cancelling or
-- stopping a timer in the app deletes its row; +1 min moves fire_at.
-- Timers are personal: you only see and change your own. Rows are cleared a day after they fire.

create table public.cook_timers (
  id uuid primary key,                           -- made by the app, so it can change the row later
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fire_at timestamptz not null,
  label text not null check (char_length(label) between 1 and 60),
  recipe_title text check (char_length(recipe_title) <= 200),
  step int check (step between 1 and 500),
  up_to_seconds int check (up_to_seconds between 1 and 86400),
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index cook_timers_due_idx on public.cook_timers(fire_at) where sent_at is null;
create index cook_timers_user_idx on public.cook_timers(user_id);
alter table public.cook_timers enable row level security;
create policy "own timers read" on public.cook_timers for select to authenticated
  using (user_id = (select auth.uid()));
create policy "own timers remove" on public.cook_timers for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "no guest accounts" on public.cook_timers as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.cook_timers from anon, authenticated;
grant select (id, fire_at, label, recipe_title, step, sent_at), delete on public.cook_timers to authenticated;

-- Start a timer, or move one (resume, +1 min). Times are checked here: up to 24 hours ahead,
-- and no more than 20 waiting per person.
create or replace function public.set_cook_timer(p_id uuid, p_fire_at timestamptz, p_label text,
  p_recipe_title text default null, p_step int default null, p_up_to_seconds int default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  if p_fire_at is null or p_fire_at < now() - interval '1 minute' or p_fire_at > now() + interval '24 hours' then
    raise exception 'Timers can run up to 24 hours' using errcode = '22023';
  end if;
  if exists (select 1 from public.cook_timers where id = p_id and user_id <> me) then
    raise exception 'Not your timer' using errcode = '42501';
  end if;
  if not exists (select 1 from public.cook_timers where id = p_id)
     and (select count(*) from public.cook_timers where user_id = me and sent_at is null) >= 20 then
    raise exception 'Too many timers running' using errcode = '22023';
  end if;
  insert into public.cook_timers(id, user_id, fire_at, label, recipe_title, step, up_to_seconds)
  values (p_id, me, p_fire_at, left(btrim(p_label), 60), left(btrim(p_recipe_title), 200), p_step, p_up_to_seconds)
  on conflict (id) do update
    set fire_at = excluded.fire_at, label = excluded.label, recipe_title = excluded.recipe_title,
        step = excluded.step, up_to_seconds = excluded.up_to_seconds, sent_at = null;
end $$;
revoke all on function public.set_cook_timer(uuid, timestamptz, text, text, int, int) from public, anon;
grant execute on function public.set_cook_timer(uuid, timestamptz, text, text, int, int) to authenticated;

-- Every 15 seconds: send what's due (one call to the function for the lot), tidy up old rows.
create or replace function private.send_due_cook_timers()
returns void language plpgsql security definer set search_path = ''
as $$
declare ids uuid[];
begin
  with due as (
    update public.cook_timers t set sent_at = now()
     where t.sent_at is null and t.fire_at <= now()
       and t.fire_at > now() - interval '30 minutes'      -- a timer missed for this long is stale, not urgent
       and exists (select 1 from public.push_subscriptions s where s.user_id = t.user_id)
    returning t.id)
  select array_agg(id) into ids from due;
  if ids is not null then
    perform private.call_alerts(jsonb_build_object('action', 'timers', 'ids', to_jsonb(ids)));
  end if;
  delete from public.cook_timers where fire_at < now() - interval '1 day';
end $$;
revoke all on function private.send_due_cook_timers() from public, anon, authenticated;

-- What each timer push says and which phones it goes to. Service role only.
create or replace function public.alerts_timer_payloads(p_ids uuid[])
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'label', t.label, 'recipe_title', t.recipe_title, 'step', t.step, 'up_to_seconds', t.up_to_seconds,
    'subscriptions', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                               from public.push_subscriptions s where s.user_id = t.user_id), '[]'))), '[]')
  from public.cook_timers t
  where t.id = any(p_ids) and t.sent_at is not null;
$$;
revoke all on function public.alerts_timer_payloads(uuid[]) from public, anon, authenticated;
grant execute on function public.alerts_timer_payloads(uuid[]) to service_role;

select cron.schedule('cook-timers', '15 seconds', $$select private.send_due_cook_timers()$$);
