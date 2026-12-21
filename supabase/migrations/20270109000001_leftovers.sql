-- Leftovers that count.
--
-- When someone marks a dish cooked, the extra portions can go into the pantry as their own item ("leftover chicken
-- chili", 2 portions) with their own use-by date, and get offered for tomorrow's lunch on the meal plan.
--
-- Use-by: the day it was cooked + how long the recipe says it keeps (recipes.keeps_days), never more than 4 days.
-- USDA/FoodSafety.gov: eat cooked leftovers within 3 to 4 days, or freeze them (best quality 2 to 3 months).
-- Recipes without a keeps_days get 3 days; "eat fresh" recipes (keeps_days 0) get 1 day.
-- Freezing and thawing use set_pantry_expiry as for any item (storage guide prepared_foods: 60 freezer days).
--
-- 1. pantry_items.leftover_of: the recipe a leftover came from
-- 2. meal_plan.pantry_item_id: a leftovers block on the plan that eats a pantry leftover
-- 3. save_leftovers(household, recipe, portions, lunch day) and plan_leftovers(item, day, meal)
-- 4. Finishing a leftover doesn't make a "Ran out" card (nobody restocks leftovers)

-- ---------------------------------------------------------------------
-- 1. Which recipe a leftover came from
-- ---------------------------------------------------------------------
alter table public.pantry_items
  add column if not exists leftover_of bigint references public.recipes(id) on delete set null;
create index if not exists pantry_leftover_of_idx on public.pantry_items(leftover_of) where leftover_of is not null;
comment on column public.pantry_items.leftover_of is
  'Set on cooked leftovers saved with "Cooked it": the recipe they came from.';

-- ---------------------------------------------------------------------
-- 2. A plan block that eats a pantry leftover
-- ---------------------------------------------------------------------
alter table public.meal_plan
  add column if not exists pantry_item_id uuid references public.pantry_items(id) on delete set null;
create index if not exists meal_plan_pantry_item_idx on public.meal_plan(pantry_item_id) where pantry_item_id is not null;

-- Only a leftovers block can point at a pantry item, and only at one in the same household.
create or replace function private.check_meal_plan_leftover()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.pantry_item_id is not null then
    if new.out_kind is distinct from 'leftovers' then
      raise exception 'Only a leftovers block can use a pantry item';
    end if;
    if not exists (select 1 from public.pantry_items p where p.id = new.pantry_item_id and p.household_id = new.household_id) then
      raise exception 'That pantry item belongs to another household';
    end if;
  end if;
  return new;
end $$;
revoke all on function private.check_meal_plan_leftover() from public, anon, authenticated;
drop trigger if exists meal_plan_leftover_check on public.meal_plan;
create trigger meal_plan_leftover_check before insert or update of pantry_item_id, household_id, out_kind on public.meal_plan
  for each row execute function private.check_meal_plan_leftover();

-- ---------------------------------------------------------------------
-- 3. Saving leftovers and planning them
-- ---------------------------------------------------------------------
-- Put a leftovers block on the plan for one pantry leftover (tomorrow's lunch unless told otherwise).
-- Planning the same leftover for the same meal twice returns the block that is already there.
create or replace function public.plan_leftovers(p_item uuid, p_day date default null, p_meal text default 'lunch')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items; nm text; pid uuid; d date := coalesce(p_day, current_date + 1);
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);
  if p_meal not in ('breakfast', 'lunch', 'dinner', 'snack') then raise exception 'Pick breakfast, lunch, dinner or snack'; end if;
  if d < current_date or d > current_date + 60 then raise exception 'Pick a day in the next two months'; end if;

  select m.id into pid from public.meal_plan m
    where m.household_id = p.household_id and m.pantry_item_id = p_item and m.day = d and m.meal_type = p_meal;
  if pid is not null then return pid; end if;

  -- The plan shows "Leftovers: <dish>", so the note is the dish's own title.
  select coalesce(r.title, initcap(regexp_replace(i.name, '^leftover ', ''))) into nm
    from public.ingredients i left join public.recipes r on r.id = p.leftover_of where i.id = p.ingredient_id;
  nm := left(nm, 120);
  insert into public.meal_plan(household_id, day, meal_type, audience, out_kind, note, pantry_item_id)
    values (p.household_id, d, p_meal, 'adults', 'leftovers', nm, p_item)
    returning id into pid;
  return pid;
end $$;
revoke all on function public.plan_leftovers(uuid, date, text) from public, anon;
grant execute on function public.plan_leftovers(uuid, date, text) to authenticated;

-- Save the extra portions of a dish that was just cooked. Returns the pantry item, its use-by date and,
-- when p_lunch is given, the plan block for that day's lunch.
create or replace function public.save_leftovers(p_household uuid, p_recipe bigint, p_portions int, p_lunch date default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare r public.recipes; nm text; days int; iid bigint; pid uuid; due date; plan uuid;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  select * into r from public.recipes where id = p_recipe and (household_id is null or household_id = p_household);
  if r.id is null then raise exception 'Recipe not found'; end if;
  if p_portions is null or p_portions < 1 or p_portions > 24 then raise exception 'Leftovers: pick 1 to 24 portions'; end if;

  -- Cooked food keeps 3 to 4 days in the fridge; the recipe's own number wins when it's shorter.
  days := case when r.keeps_days is null then 3 else greatest(1, least(r.keeps_days, 4)) end;
  nm := lower(regexp_replace(btrim('leftover ' || r.title), '\s+', ' ', 'g'));
  if char_length(nm) > 80 then nm := rtrim(left(nm, 80)); end if;

  -- One household item per dish, kept with the other cooked and prepared food.
  insert into public.ingredients(name, category, aisle, shelf_life_days, perishable, household_id, created_by, emoji, storage_guide)
    values (nm, 'leftovers', 'fridge', days, true, p_household, auth.uid(), '', 'prepared_foods')
    on conflict (household_id, name) where household_id is not null
      do update set shelf_life_days = excluded.shelf_life_days, category = 'leftovers', storage_guide = 'prepared_foods'
    returning id into iid;

  -- The estimate trigger fills in expires_on from shelf_life_days, counted from today.
  insert into public.pantry_items(household_id, ingredient_id, quantity, leftover_of, added_by)
    values (p_household, iid, p_portions || case when p_portions = 1 then ' portion' else ' portions' end, r.id, auth.uid())
    returning id, expires_on into pid, due;

  if p_lunch is not null then plan := public.plan_leftovers(pid, p_lunch, 'lunch'); end if;
  return jsonb_build_object('item', pid, 'expires_on', due, 'days', days, 'plan', plan);
end $$;
revoke all on function public.save_leftovers(uuid, bigint, int, date) from public, anon;
grant execute on function public.save_leftovers(uuid, bigint, int, date) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Eating the last of a leftover isn't "ran out"
-- ---------------------------------------------------------------------
create or replace function private.pantry_ran_out()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.leftover_of is null
     and not exists (select 1 from public.ingredients i where i.id = old.ingredient_id and i.category = 'leftovers')
     and not exists (select 1 from public.pantry_items p where p.household_id = old.household_id and p.ingredient_id = old.ingredient_id)
     and exists (select 1 from public.households h where h.id = old.household_id) then
    insert into public.pantry_runouts(household_id, ingredient_id, how, ran_out_at)
    values (old.household_id, old.ingredient_id, 'used', now())
    on conflict (household_id, ingredient_id) do update set how = 'used', ran_out_at = now();
  end if;
  return null;
end $$;
revoke all on function private.pantry_ran_out() from public, anon, authenticated;
