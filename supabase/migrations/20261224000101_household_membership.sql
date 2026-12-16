-- Households: owners and members, remove a member, leave, belong to several households
-- and switch between them, and "added by" on shared meal plan entries and recipes.
--
-- What a household shares (unchanged, every table is scoped by household_id and
-- private.is_member): pantry, market list, meal plan, My recipes (including imports),
-- staples, diners, eating-out spots and meals out, hidden recipes.

-- ---------------------------------------------------------------------
-- 1. Roles and which household you're looking at (picked_at: the one picked last;
--    functions set it with clock_timestamp so two picks in one transaction still order)
-- ---------------------------------------------------------------------
alter table public.household_members
  add column role text not null default 'member' check (role in ('owner', 'member')),
  add column picked_at timestamptz not null default now();

update public.household_members set picked_at = joined_at;

-- The longest-standing member of each household starts as its owner.
update public.household_members m set role = 'owner'
from (select distinct on (household_id) household_id, user_id
      from public.household_members order by household_id, joined_at, user_id) f
where m.household_id = f.household_id and m.user_id = f.user_id;

create index household_members_household_idx on public.household_members(household_id, joined_at);

-- ---------------------------------------------------------------------
-- 2. Close direct writes. Before this, "update own membership" let anyone change
--    the household_id on their own row (joining any household by id, no code),
--    and any member could rewrite a household's invite_code. Membership now only
--    changes through the functions below; people can still edit their own
--    display_name and a household's name.
-- ---------------------------------------------------------------------
revoke insert, update, delete, truncate on public.household_members from anon, authenticated;
grant update (display_name) on public.household_members to authenticated;
revoke insert, update, delete, truncate on public.households from anon, authenticated;
grant update (name) on public.households to authenticated;

-- ---------------------------------------------------------------------
-- 3. Helpers
-- ---------------------------------------------------------------------
create or replace function private.is_owner(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user() and exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

-- A fresh kitchen with p_user as its owner, picked.
create or replace function private.start_kitchen(p_user uuid, p_name text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare hid uuid; nm text;
begin
  select coalesce(nullif(split_part(u.email, '@', 1), ''), 'My') into nm from auth.users u where u.id = p_user;
  insert into public.households(name) values (coalesce(nullif(trim(p_name), ''), nm || '''s Kitchen')) returning id into hid;
  insert into public.household_members(household_id, user_id, display_name, role, picked_at)
    values (hid, p_user, nm, 'owner', clock_timestamp());
  return hid;
end $$;

-- Everyone always has at least one household (the app needs one to open).
create or replace function private.ensure_home(p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.household_members where user_id = p_user) then
    perform private.start_kitchen(p_user, null);
  end if;
end $$;

create or replace function private.new_invite_code()
returns text language sql volatile set search_path = ''
as $$ select upper(substr(md5(gen_random_uuid()::text), 1, 6)); $$;

revoke execute on function private.is_owner(uuid) from public, anon;
grant execute on function private.is_owner(uuid) to authenticated;
revoke execute on function private.start_kitchen(uuid, text) from public, anon, authenticated;
revoke execute on function private.ensure_home(uuid) from public, anon, authenticated;
revoke execute on function private.new_invite_code() from public, anon, authenticated;

-- New accounts own their first kitchen.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform private.start_kitchen(new.id, null);
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 4. Which household, and switching
-- ---------------------------------------------------------------------
create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid()) and private.is_permanent_user()
  order by picked_at desc, joined_at desc limit 1;
$$;

create or replace function public.my_households()
returns table (id uuid, name text, role text, members int, is_current boolean)
language sql stable security definer set search_path = ''
as $$
  select h.id, h.name, m.role,
         (select count(*)::int from public.household_members x where x.household_id = h.id),
         h.id = public.my_household()
  from public.household_members m
  join public.households h on h.id = m.household_id
  where m.user_id = (select auth.uid()) and private.is_permanent_user()
  order by m.joined_at, h.name;
$$;

create or replace function public.switch_household(p_household uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_member(p_household);
  update public.household_members set picked_at = clock_timestamp()
    where household_id = p_household and user_id = auth.uid();
  return p_household;
end $$;

create or replace function public.join_household(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare hid uuid; me uuid := auth.uid();
begin
  if not private.is_permanent_user() then
    raise exception 'Sign in with an account first' using errcode = '42501';
  end if;
  select id into hid from public.households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'Invite code not found'; end if;
  if (select count(*) from public.household_members where user_id = me) >= 8
     and not exists (select 1 from public.household_members where user_id = me and household_id = hid) then
    raise exception 'You can be in up to 8 households. Leave one first.';
  end if;
  insert into public.household_members(household_id, user_id, display_name, role, picked_at)
    select hid, me, split_part(u.email, '@', 1), 'member', clock_timestamp() from auth.users u where u.id = me
  on conflict (household_id, user_id) do update set picked_at = clock_timestamp();
  return hid;
end $$;

create or replace function public.create_household(p_name text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if not private.is_permanent_user() then
    raise exception 'Sign in with an account first' using errcode = '42501';
  end if;
  if (select count(*) from public.household_members where user_id = me) >= 8 then
    raise exception 'You can be in up to 8 households. Leave one first.';
  end if;
  if length(trim(coalesce(p_name, ''))) > 60 then raise exception 'Keep the name under 60 characters'; end if;
  return private.start_kitchen(me, p_name);
end $$;

-- ---------------------------------------------------------------------
-- 5. People in a household (names for the "added by" badges)
-- ---------------------------------------------------------------------
-- Name: the person's profile name if they set one, otherwise their household name.
create or replace function public.household_people(p_household uuid)
returns table (user_id uuid, name text, role text, joined_at timestamptz, is_me boolean)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.assert_member(p_household);
  return query
  select m.user_id,
         coalesce(nullif(trim(p.display_name), ''), nullif(trim(m.display_name), ''), 'Member'),
         m.role, m.joined_at, m.user_id = auth.uid()
  from public.household_members m
  left join public.profiles p on p.user_id = m.user_id
  where m.household_id = p_household
  order by m.joined_at, m.user_id;
end $$;

-- ---------------------------------------------------------------------
-- 6. Owners manage members; anyone can leave
-- ---------------------------------------------------------------------
-- Rows are locked through the household so two owners acting at once can't
-- leave a household with members but no owner.

create or replace function public.remove_member(p_household uuid, p_user uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.households where id = p_household for update;
  if not private.is_owner(p_household) then
    raise exception 'Only an owner can remove people' using errcode = '42501';
  end if;
  if p_user = auth.uid() then raise exception 'Use Leave household to remove yourself'; end if;
  delete from public.household_members where household_id = p_household and user_id = p_user;
  if not found then raise exception 'That person is not in this household'; end if;
  if not exists (select 1 from public.household_members where household_id = p_household and role = 'owner') then
    raise exception 'A household needs an owner';  -- unreachable: the caller is an owner
  end if;
  -- New code, so the old one can't be used to come straight back.
  update public.households set invite_code = private.new_invite_code() where id = p_household;
  perform private.ensure_home(p_user);
end $$;

create or replace function public.set_member_role(p_household uuid, p_user uuid, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.households where id = p_household for update;
  if not private.is_owner(p_household) then
    raise exception 'Only an owner can change roles' using errcode = '42501';
  end if;
  if p_role not in ('owner', 'member') then raise exception 'Invalid role'; end if;
  update public.household_members set role = p_role where household_id = p_household and user_id = p_user;
  if not found then raise exception 'That person is not in this household'; end if;
  if not exists (select 1 from public.household_members where household_id = p_household and role = 'owner') then
    raise exception 'A household needs at least one owner. Make someone else an owner first.';
  end if;
end $$;

-- Leave a household. Returns the household you land in.
-- * The last owner leaving hands ownership to the longest-standing member.
-- * The last person leaving deletes the household and everything in it (kept
--   empty instead if a potluck or recipe submission still points at it).
-- * You can't leave your only household while you're its only member: there is
--   nothing to leave to.
create or replace function public.leave_household(p_household uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); others int; mine int;
begin
  perform 1 from public.households where id = p_household for update;
  perform private.assert_member(p_household);
  select count(*) into others from public.household_members where household_id = p_household and user_id <> me;
  select count(*) into mine from public.household_members where user_id = me;
  if others = 0 and mine = 1 then
    raise exception 'This is your only household and you are its only member, so there is nothing to leave';
  end if;

  delete from public.household_members where household_id = p_household and user_id = me;

  if others = 0 then
    begin
      delete from public.households where id = p_household;
    exception when foreign_key_violation then
      null;  -- nobody can see it any more; its rows stay for the potluck/submission that uses them
    end;
  elsif not exists (select 1 from public.household_members where household_id = p_household and role = 'owner') then
    update public.household_members set role = 'owner'
    where household_id = p_household
      and user_id = (select user_id from public.household_members where household_id = p_household
                     order by joined_at, user_id limit 1);
  end if;

  perform private.ensure_home(me);
  return public.my_household();
end $$;

create or replace function public.new_household_code(p_household uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare c text;
begin
  if not private.is_owner(p_household) then
    raise exception 'Only an owner can make a new code' using errcode = '42501';
  end if;
  update public.households set invite_code = private.new_invite_code() where id = p_household returning invite_code into c;
  return c;
end $$;

-- ---------------------------------------------------------------------
-- 7. Added by: meal plan entries and household recipes
--    (pantry_items and shopping_items already have added_by)
-- ---------------------------------------------------------------------
alter table public.meal_plan
  add column added_by uuid references auth.users(id) on delete set null default auth.uid();
create index meal_plan_added_by_idx on public.meal_plan(added_by);

alter table public.recipes
  add column added_by uuid references auth.users(id) on delete set null default auth.uid();
update public.recipes set added_by = author_id where household_id is not null and author_id is not null;
create index recipes_added_by_idx on public.recipes(added_by) where added_by is not null;

drop function public.my_recipes(uuid);
create function public.my_recipes(p_household uuid)
returns table (id bigint, title text, meal_type text, skill_level text, total_minutes int, overnight boolean,
               source text, author_is_me boolean, updated_at timestamptz,
               submission_id bigint, submission_status text, review_note text, submitted_at timestamptz,
               catalog_recipe_id bigint, edited_since_submission boolean,
               imported boolean, source_name text, source_url text, source_author text,
               added_by uuid)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.assert_member(p_household);
  return query
  select r.id, r.title, r.meal_type, r.skill_level, r.minutes, r.overnight, r.source,
         r.author_id = auth.uid(), r.updated_at,
         s.id, s.status, s.review_note, s.created_at,
         coalesce(s.catalog_recipe_id, (select max(x.catalog_recipe_id) from public.recipe_submissions x
                                          where x.recipe_id = r.id and x.status = 'approved')),
         s.id is not null and r.updated_at > s.created_at,
         r.source_id = 'imported', r.attribution, r.source_url, r.source_author,
         coalesce(r.added_by, r.author_id)
  from public.recipes r
  left join lateral (select x.* from public.recipe_submissions x where x.recipe_id = r.id
                     order by x.created_at desc limit 1) s on true
  where r.household_id = p_household
  order by r.updated_at desc;
end $$;

-- ---------------------------------------------------------------------
-- 8. Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.my_households()', 'public.switch_household(uuid)', 'public.create_household(text)',
    'public.household_people(uuid)', 'public.remove_member(uuid, uuid)', 'public.set_member_role(uuid, uuid, text)',
    'public.leave_household(uuid)', 'public.new_household_code(uuid)', 'public.my_recipes(uuid)',
    'public.join_household(text)', 'public.my_household()'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
