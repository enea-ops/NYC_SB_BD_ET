-- Out of stock reminders, and how each household likes to buy an item.
--
-- 1. pantry_runouts: when the last of an item leaves the pantry (used up, tossed, or cooked with), it is remembered
--    as out of stock so the pantry can keep showing it and suggest adding it to the market list in one tap.
--    It is forgotten again when the item comes back into the pantry, or when someone says not to remind them.
--    Staples still go straight back on the list (use_pantry_item); they show as out of stock and "on your list".
-- 2. household_item_prefs: an optional brand, store and qualities (Organic, Cage free...) per household and item,
--    shown on the pantry and market list, used to group the market list by store and to sharpen online searches.

-- ---------------------------------------------------------------------
-- 1. Out of stock
-- ---------------------------------------------------------------------
create table if not exists public.pantry_runouts (
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  how text not null default 'used' check (how in ('used', 'tossed')),
  ran_out_at timestamptz not null default now(),
  primary key (household_id, ingredient_id)
);
create index if not exists pantry_runouts_ingredient_idx on public.pantry_runouts(ingredient_id);
alter table public.pantry_runouts enable row level security;

drop policy if exists "members select" on public.pantry_runouts;
drop policy if exists "members delete" on public.pantry_runouts;
drop policy if exists "no guest accounts" on public.pantry_runouts;
-- Rows are written only by the pantry triggers below; members can read them and dismiss them.
create policy "members select" on public.pantry_runouts for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members delete" on public.pantry_runouts for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.pantry_runouts as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
grant select, delete on public.pantry_runouts to authenticated;

-- The last row of an ingredient left the pantry: remember it as out of stock.
-- Skipped when the household itself is being deleted (the cascade has already removed it).
create or replace function private.pantry_ran_out()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.pantry_items p where p.household_id = old.household_id and p.ingredient_id = old.ingredient_id)
     and exists (select 1 from public.households h where h.id = old.household_id) then
    insert into public.pantry_runouts(household_id, ingredient_id, how, ran_out_at)
    values (old.household_id, old.ingredient_id, 'used', now())
    on conflict (household_id, ingredient_id) do update set how = 'used', ran_out_at = now();
  end if;
  return null;
end $$;

-- It's back in the pantry (bought from the list, added by hand, scanned): no longer out of stock.
create or replace function private.pantry_restocked()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.pantry_runouts where household_id = new.household_id and ingredient_id = new.ingredient_id;
  -- An edit that renames an item away from the old one can leave the old one gone.
  if tg_op = 'UPDATE' and old.ingredient_id <> new.ingredient_id then
    delete from public.pantry_runouts where household_id = old.household_id and ingredient_id = old.ingredient_id;
  end if;
  return null;
end $$;

drop trigger if exists pantry_ran_out on public.pantry_items;
create trigger pantry_ran_out after delete on public.pantry_items
  for each row execute function private.pantry_ran_out();
drop trigger if exists pantry_restocked on public.pantry_items;
create trigger pantry_restocked after insert or update of ingredient_id on public.pantry_items
  for each row execute function private.pantry_restocked();

revoke all on function private.pantry_ran_out() from public, anon, authenticated;
revoke all on function private.pantry_restocked() from public, anon, authenticated;

-- Use an item (now also says whether it was used or tossed). Same results as before: 'kept', 'used' or 'restocked'.
drop function if exists public.use_pantry_item(uuid, text);
create or replace function public.use_pantry_item(p_item uuid, p_left text default null, p_how text default 'used')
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
  if p_how = 'tossed' then
    update public.pantry_runouts set how = 'tossed' where household_id = p.household_id and ingredient_id = p.ingredient_id;
  end if;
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

-- Put out-of-stock items on the market list: the ones given, or all of them. Skips anything already on the list.
-- Staples keep their usual restock amount. Returns how many were added.
create or replace function public.add_runouts_to_list(p_household uuid, p_ingredients bigint[] default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare c int;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
  select r.household_id, r.ingredient_id, s.quantity, case when s.ingredient_id is not null then 'staple' else 'ran out' end, auth.uid()
  from public.pantry_runouts r
  left join public.household_staples s on s.household_id = r.household_id and s.ingredient_id = r.ingredient_id
  where r.household_id = p_household
    and (p_ingredients is null or r.ingredient_id = any(p_ingredients))
    and not exists (select 1 from public.shopping_items l where l.household_id = r.household_id and l.ingredient_id = r.ingredient_id);
  get diagnostics c = row_count;
  return c;
end $$;

revoke all on function public.use_pantry_item(uuid, text, text) from public, anon;
revoke all on function public.add_runouts_to_list(uuid, bigint[]) from public, anon;
grant execute on function public.use_pantry_item(uuid, text, text) to authenticated;
grant execute on function public.add_runouts_to_list(uuid, bigint[]) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Brand, store and qualities
-- ---------------------------------------------------------------------
create table if not exists public.household_item_prefs (
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  brand text check (char_length(brand) between 1 and 60),
  store text check (char_length(store) between 1 and 60),       -- a store's name, e.g. Costco; free text so any shop works
  qualities text[] not null default '{}' check (cardinality(qualities) <= 8),
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (household_id, ingredient_id)
);
create index if not exists household_item_prefs_ingredient_idx on public.household_item_prefs(ingredient_id);
create index if not exists household_item_prefs_updated_by_idx on public.household_item_prefs(updated_by);
alter table public.household_item_prefs enable row level security;

drop policy if exists "members select" on public.household_item_prefs;
drop policy if exists "members insert" on public.household_item_prefs;
drop policy if exists "members update" on public.household_item_prefs;
drop policy if exists "members delete" on public.household_item_prefs;
drop policy if exists "no guest accounts" on public.household_item_prefs;
create policy "members select" on public.household_item_prefs for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members insert" on public.household_item_prefs for insert to authenticated
  with check ((select private.is_member(household_id)));
create policy "members update" on public.household_item_prefs for update to authenticated
  using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)));
create policy "members delete" on public.household_item_prefs for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.household_item_prefs as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
grant select, insert, update, delete on public.household_item_prefs to authenticated;

-- Save (or clear, when everything is empty) how a household buys an item. Trims and tidies the values.
create or replace function public.set_item_pref(p_household uuid, p_ingredient bigint, p_brand text default null,
  p_store text default null, p_qualities text[] default '{}')
returns void language plpgsql security definer set search_path = ''
as $$
declare b text := nullif(btrim(coalesce(p_brand, '')), ''); s text := nullif(btrim(coalesce(p_store, '')), '');
  q text[];
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  if not exists (select 1 from public.ingredients i where i.id = p_ingredient and (i.household_id is null or i.household_id = p_household)) then
    raise exception 'Item not found';
  end if;
  if char_length(b) > 60 or char_length(s) > 60 then raise exception 'Keep brand and store names short'; end if;
  q := coalesce(array(select distinct left(btrim(x), 30) from unnest(coalesce(p_qualities, '{}')) x where btrim(x) <> '' order by 1), '{}');
  if cardinality(q) > 8 then raise exception 'Pick up to 8 qualities'; end if;
  if b is null and s is null and cardinality(q) = 0 then
    delete from public.household_item_prefs where household_id = p_household and ingredient_id = p_ingredient;
    return;
  end if;
  insert into public.household_item_prefs(household_id, ingredient_id, brand, store, qualities, updated_by, updated_at)
  values (p_household, p_ingredient, b, s, q, auth.uid(), now())
  on conflict (household_id, ingredient_id) do update
    set brand = excluded.brand, store = excluded.store, qualities = excluded.qualities,
        updated_by = excluded.updated_by, updated_at = excluded.updated_at;
end $$;
revoke all on function public.set_item_pref(uuid, bigint, text, text, text[]) from public, anon;
grant execute on function public.set_item_pref(uuid, bigint, text, text, text[]) to authenticated;

-- Shared live with the household, like the pantry and the list.
do $$ begin
  alter publication supabase_realtime add table public.pantry_runouts, public.household_item_prefs;
exception when undefined_object or duplicate_object then null; end $$;
