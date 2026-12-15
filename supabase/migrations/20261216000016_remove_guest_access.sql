-- Remove guest (anonymous) access.
-- Anonymous users sign in with the `authenticated` role, so every existing
-- policy and RPC let them in. Turning off "Allow anonymous sign-ins" in Auth
-- stops new guests, but guests who already have a session keep a valid JWT
-- and refresh token. This migration locks those sessions out in the database.

-- True only for a signed-in user with a real account (JWT claim is_anonymous is false or absent).
create or replace function private.is_permanent_user()
returns boolean language sql stable set search_path = ''
as $$
  select (select auth.uid()) is not null
     and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false;
$$;
revoke execute on function private.is_permanent_user() from public, anon;
grant execute on function private.is_permanent_user() to authenticated;

-- Membership helpers: guests are never members. Every RPC that checks
-- membership (add_to_pantry, add_to_list, mark_bought, recipe_matches, cook_recipe,
-- save_recipe, refresh_alerts, add_missing_to_list) goes through these.
create or replace function private.is_member(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_member_folder(folder text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.household_members m
    where m.household_id::text = folder and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid()) and private.is_permanent_user()
  order by joined_at desc limit 1;
$$;

create or replace function public.join_household(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare hid uuid;
begin
  if not private.is_permanent_user() then
    raise exception 'Sign in with an account first' using errcode = '42501';
  end if;
  select id into hid from public.households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'Invite code not found'; end if;
  insert into public.household_members(household_id, user_id, display_name)
    select hid, auth.uid(), split_part(u.email, '@', 1) from auth.users u where u.id = auth.uid()
  on conflict (household_id, user_id) do update set joined_at = now();
  return hid;
end $$;

create or replace function public.ensure_ingredient(p_name text, p_shelf_life_days int default null, p_category text default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare iid bigint; n text := lower(trim(p_name));
begin
  if n = '' or n is null then raise exception 'Ingredient name required'; end if;
  if not private.is_permanent_user() then
    raise exception 'Sign in with an account first' using errcode = '42501';
  end if;
  select id into iid from public.ingredients where name = n;
  if iid is null and right(n, 1) = 's' then
    select id into iid from public.ingredients where name = left(n, -1);
  end if;
  if iid is null then
    select id into iid from public.ingredients where name = n || 's';
  end if;
  if iid is null then
    insert into public.ingredients(name, category, shelf_life_days, perishable)
      values (n, coalesce(p_category, 'other'), coalesce(p_shelf_life_days, 14), coalesce(p_shelf_life_days, 14) <= 10)
      on conflict (name) do update set name = excluded.name
      returning id into iid;
  end if;
  return iid;
end $$;

-- Belt and braces: a restrictive policy on every table that has RLS policies,
-- so no current or future permissive policy can let a guest session through.
do $$
declare t text;
begin
  for t in
    select distinct c.relname from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_policies p on p.schemaname = n.nspname and p.tablename = c.relname
    where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  loop
    execute format('drop policy if exists "no guest accounts" on public.%I', t);
    execute format('create policy "no guest accounts" on public.%I as restrictive for all to authenticated '
                   'using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()))', t);
  end loop;
end $$;

drop policy if exists "no guest accounts" on storage.objects;
create policy "no guest accounts" on storage.objects as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
