-- Faster pantry setup and upkeep.
--
-- 1. Freezer guidance on every storage guide (how long it keeps frozen, how best to freeze it) and a short list of
--    general "keep it longer" tips. Seeded by 20261217000003 from supabase/library/freezer.mjs.
-- 2. Household staples: the things a household always wants in the kitchen (salt, flour, canned beans...).
--    When the last one is used up it goes back on the market list, and "Restock staples" adds any that are missing.
-- 3. Pantry upkeep RPCs: use part of an item (keep the rest), and edit an item's name or amount.

-- ---------------------------------------------------------------------
-- 1. Freezer guidance
-- ---------------------------------------------------------------------
alter table public.storage_guides
  add column if not exists freezer_keeps text,
  add column if not exists freezer_tip text;

create table if not exists public.keep_longer_tips (
  position int primary key,
  title text not null,
  tip text not null,
  source text
);
alter table public.keep_longer_tips enable row level security;
drop policy if exists "tips readable" on public.keep_longer_tips;
create policy "tips readable" on public.keep_longer_tips for select to authenticated using (true);
drop policy if exists "no guest accounts" on public.keep_longer_tips;
create policy "no guest accounts" on public.keep_longer_tips as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- ---------------------------------------------------------------------
-- 2. Household staples
-- ---------------------------------------------------------------------
create table if not exists public.household_staples (
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  quantity text,                               -- how much to buy when restocking; null = the usual store size
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (household_id, ingredient_id)
);
create index if not exists household_staples_ingredient_idx on public.household_staples(ingredient_id);
create index if not exists household_staples_added_by_idx on public.household_staples(added_by);
alter table public.household_staples enable row level security;

drop policy if exists "members select" on public.household_staples;
drop policy if exists "members insert" on public.household_staples;
drop policy if exists "members update" on public.household_staples;
drop policy if exists "members delete" on public.household_staples;
drop policy if exists "no guest accounts" on public.household_staples;
create policy "members select" on public.household_staples for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members insert" on public.household_staples for insert to authenticated
  with check ((select private.is_member(household_id)));
create policy "members update" on public.household_staples for update to authenticated
  using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)));
create policy "members delete" on public.household_staples for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.household_staples as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- Mark items as staples by name (catalog names, aliases or the household's own items).
create or replace function public.set_staples(p_household uuid, p_names text[], p_on boolean default true)
returns int language plpgsql security definer set search_path = ''
as $$
declare n text; iid bigint; c int := 0;
begin
  perform private.assert_member(p_household);
  foreach n in array coalesce(p_names, '{}') loop
    iid := public.ensure_ingredient(n, null, null, p_household, null);
    if p_on then
      insert into public.household_staples(household_id, ingredient_id) values (p_household, iid) on conflict do nothing;
    else
      delete from public.household_staples where household_id = p_household and ingredient_id = iid;
    end if;
    c := c + 1;
  end loop;
  return c;
end $$;

-- Put every staple that is neither in the pantry nor on the list onto the market list.
create or replace function public.restock_staples(p_household uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare c int;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
  select s.household_id, s.ingredient_id, s.quantity, 'staple', auth.uid()
  from public.household_staples s
  where s.household_id = p_household
    and not exists (select 1 from public.pantry_items p where p.household_id = s.household_id and p.ingredient_id = s.ingredient_id)
    and not exists (select 1 from public.shopping_items l where l.household_id = s.household_id and l.ingredient_id = s.ingredient_id);
  get diagnostics c = row_count;
  return c;
end $$;

-- ---------------------------------------------------------------------
-- 3. Pantry upkeep
-- ---------------------------------------------------------------------
-- Use an item. p_left is what's left ("1/2 lb"); null or empty means it's all used up.
-- When a staple runs out (no other pantry row of it), it goes back on the market list.
-- Returns 'kept', 'used', or 'restocked'.
create or replace function public.use_pantry_item(p_item uuid, p_left text default null)
returns text language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items; is_staple boolean;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);
  if nullif(btrim(coalesce(p_left, '')), '') is not null then
    if char_length(p_left) > 40 then raise exception 'Keep the amount short'; end if;
    update public.pantry_items set quantity = btrim(p_left) where id = p_item;
    return 'kept';
  end if;
  delete from public.pantry_items where id = p_item;
  select exists (select 1 from public.household_staples s where s.household_id = p.household_id and s.ingredient_id = p.ingredient_id)
    into is_staple;
  if is_staple
     and not exists (select 1 from public.pantry_items o where o.household_id = p.household_id and o.ingredient_id = p.ingredient_id)
     and not exists (select 1 from public.shopping_items l where l.household_id = p.household_id and l.ingredient_id = p.ingredient_id) then
    insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
    select p.household_id, p.ingredient_id, s.quantity, 'staple', auth.uid()
    from public.household_staples s where s.household_id = p.household_id and s.ingredient_id = p.ingredient_id;
    return 'restocked';
  end if;
  return 'used';
end $$;

-- Rename or change the amount of a pantry item. A new name is matched to the catalog the same way as adding.
create or replace function public.update_pantry_item(p_item uuid, p_name text, p_quantity text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items; iid bigint;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);
  if char_length(coalesce(p_quantity, '')) > 40 then raise exception 'Keep the amount short'; end if;
  iid := public.ensure_ingredient(p_name, null, null, p.household_id, null);
  update public.pantry_items set ingredient_id = iid, quantity = nullif(btrim(coalesce(p_quantity, '')), '')
    where id = p_item;
  return p_item;
end $$;

revoke all on function public.set_staples(uuid, text[], boolean) from public, anon;
revoke all on function public.restock_staples(uuid) from public, anon;
revoke all on function public.use_pantry_item(uuid, text) from public, anon;
revoke all on function public.update_pantry_item(uuid, text, text) from public, anon;
grant execute on function public.set_staples(uuid, text[], boolean) to authenticated;
grant execute on function public.restock_staples(uuid) to authenticated;
grant execute on function public.use_pantry_item(uuid, text) to authenticated;
grant execute on function public.update_pantry_item(uuid, text, text) to authenticated;
