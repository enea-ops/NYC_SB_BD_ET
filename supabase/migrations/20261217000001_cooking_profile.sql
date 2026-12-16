-- Cooking profile, private dietary needs and group cooking.
--
--  * cooking_profiles: one row per person, readable and writable only by that person.
--    Skill tier, whether to show tips from higher tiers, how many people they usually
--    cook for, their own allergies and dietary needs, and walkthrough progress.
--  * household_diners: people who eat with a household but have no account (a child,
--    a grandparent). Only members of that household can see or change them.
--  * group_needs(): combines the needs of everyone at the table into one list of
--    allergens to avoid and diets to respect. It never says whose need is whose, and
--    a person's needs only count for others when share_needs is on (default on).
--    The app uses the result as recipe_matches filters and as the serving count.

-- ---------------------------------------------------------------------
-- Which tags count as needs (restrictions), not goals like high-protein
-- ---------------------------------------------------------------------
create or replace function private.valid_needs(p_allergens text[], p_diets text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(cardinality(p_allergens), 0) <= 12 and coalesce(cardinality(p_diets), 0) <= 8
     and not exists (select 1 from unnest(p_allergens) a where a not in (select slug from public.allergens))
     and not exists (select 1 from unnest(p_diets) d where d not in (
       select slug from public.dietary_tags
       where tag_group in ('lifestyle', 'intolerance', 'religious', 'preference') and derived));
$$;

-- ---------------------------------------------------------------------
-- Personal cooking profile
-- ---------------------------------------------------------------------
create table public.cooking_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  skill_level text not null default 'beginner' check (skill_level in ('beginner','easy','intermediate','advanced')),
  show_tips boolean not null default true,
  servings int not null default 2 check (servings between 1 and 24),
  avoid_allergens text[] not null default '{}',
  diets text[] not null default '{}',
  share_needs boolean not null default true,   -- counts (anonymously) for household and event menus
  tour_done_at timestamptz,
  pantry_setup_done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cooking_profiles enable row level security;

create or replace function private.check_needs()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.avoid_allergens := array(select distinct x from unnest(new.avoid_allergens) x order by x);
  new.diets := array(select distinct x from unnest(new.diets) x order by x);
  if not private.valid_needs(new.avoid_allergens, new.diets) then
    raise exception 'Unknown allergen or dietary need';
  end if;
  return new;
end $$;

create trigger cooking_profiles_needs before insert or update on public.cooking_profiles
  for each row execute function private.check_needs();
create trigger cooking_profiles_touch before update on public.cooking_profiles
  for each row execute function private.touch_updated_at();

create policy "own cooking profile read" on public.cooking_profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.is_permanent_user()));
create policy "own cooking profile create" on public.cooking_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_permanent_user()));
create policy "own cooking profile update" on public.cooking_profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select private.is_permanent_user()))
  with check (user_id = (select auth.uid()));
create policy "own cooking profile delete" on public.cooking_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- People at the household table who have no account
-- ---------------------------------------------------------------------
create table public.household_diners (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  avoid_allergens text[] not null default '{}',
  diets text[] not null default '{}',
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index household_diners_household_idx on public.household_diners(household_id);
create index household_diners_created_by_idx on public.household_diners(created_by);
alter table public.household_diners enable row level security;

create trigger household_diners_needs before insert or update on public.household_diners
  for each row execute function private.check_needs();
create trigger household_diners_touch before update on public.household_diners
  for each row execute function private.touch_updated_at();

create policy "members manage diners" on public.household_diners for all to authenticated
  using ((select private.is_member(household_id)))
  with check ((select private.is_member(household_id)));

-- ---------------------------------------------------------------------
-- Combined needs for a meal
-- ---------------------------------------------------------------------
-- p_members: include the other members of the household (their shared needs).
-- p_diners:  household diners to include, by id.
-- p_event:   instead of the household, everyone going to (or maybe going to) an event
--            you host or were invited to, plus the host.
-- Returns how many people are eating, how many of them have needs the menu can't see
-- (no profile yet, or sharing switched off), and the combined allergens and diets.
create or replace function public.group_needs(
  p_household uuid, p_members boolean default true, p_diners uuid[] default '{}', p_event uuid default null)
returns table (people int, unknown int, allergens text[], diets text[])
language plpgsql stable security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if not private.is_member(p_household) then raise exception 'Not a member of this household'; end if;
  if p_event is not null and not private.can_see_event(p_event) then raise exception 'Event not found'; end if;

  return query
  with eaters as (
    select me as user_id, true as is_me
    union
    select m.user_id, false from public.household_members m
      where p_event is null and p_members and m.household_id = p_household and m.user_id <> me
    union
    select e.host_id, e.host_id = me from public.events e
      where p_event is not null and e.id = p_event and private.can_see_event(e.id)
    union
    select g.user_id, g.user_id = me from public.event_guests g
      where p_event is not null and g.event_id = p_event and g.rsvp in ('going', 'maybe')
        and private.can_see_event(p_event)
  ),
  -- Your own needs always count. Other people's count only when they share them.
  shared as (
    select cp.avoid_allergens, cp.diets from eaters x
    join public.cooking_profiles cp on cp.user_id = x.user_id and (x.is_me or cp.share_needs)
    union all
    select d.avoid_allergens, d.diets from public.household_diners d
    where p_event is null and d.household_id = p_household and d.id = any(coalesce(p_diners, '{}'))
  ),
  counted as (
    select
      (select count(distinct user_id) from eaters)::int
        + (select count(*) from public.household_diners d
           where p_event is null and d.household_id = p_household and d.id = any(coalesce(p_diners, '{}')))::int as people,
      (select count(*) from eaters x
        where not x.is_me and not exists (
          select 1 from public.cooking_profiles cp where cp.user_id = x.user_id and cp.share_needs))::int as unknown
  )
  select c.people, c.unknown,
    coalesce((select array_agg(distinct a order by a) from shared s, unnest(s.avoid_allergens) a), '{}'),
    coalesce((select array_agg(distinct d order by d) from shared s, unnest(s.diets) d), '{}')
  from counted c;
end $$;

revoke execute on function public.group_needs(uuid, boolean, uuid[], uuid) from public, anon;
grant execute on function public.group_needs(uuid, boolean, uuid[], uuid) to authenticated;
revoke execute on function private.valid_needs(text[], text[]) from public, anon;
grant execute on function private.valid_needs(text[], text[]) to authenticated;
revoke execute on function private.check_needs() from public, anon;
grant execute on function private.check_needs() to authenticated;

grant select, insert, update, delete on public.cooking_profiles to authenticated;
grant select, insert, update, delete on public.household_diners to authenticated;

-- Guests (anonymous sign-ins) never get a cooking profile or diners
create policy "no guest accounts" on public.cooking_profiles as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
create policy "no guest accounts" on public.household_diners as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
