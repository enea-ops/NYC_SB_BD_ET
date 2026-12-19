-- Pantry expiry, back on as estimates.
--
-- Every pantry item gets an estimated use-by date that starts on the day it was added: added date + how long that
-- food usually keeps where it's stored (ingredients.shelf_life_days, which falls back to its storage guide).
-- People can replace the estimate with the date on the package, mark something as moved to the freezer (the clock
-- switches to freezer time), or as taken out to thaw. Estimates are a nudge, not a safety ruling: the app says
-- "check it" when one passes, never "it's bad".
--
-- Research: the per-guide day counts below were checked against FoodSafety.gov's Cold Food Storage Chart,
-- University of Minnesota Extension "Storage times for the refrigerator and freezer" and Ohio State Extension
-- HYG-5403 (fresh produce), all of which follow USDA FSIS / FoodKeeper. keeps_days is a typical count from the
-- day food comes home, toward the cautious end of each range for perishables; freezer_days is the low end of the
-- best-quality range (frozen food at 0°F stays safe indefinitely). Null freezer_days = don't freeze or not needed.
--
-- 1. storage_guides.keeps_days / freezer_days
-- 2. pantry_items.expiry_basis ('estimate' | 'label' | 'frozen' | 'thawed') + frozen_on
-- 3. A trigger fills in the estimate on insert, and redoes it when an estimated item is renamed to another food
-- 4. set_pantry_expiry(item, basis, date) for the package date, freezer, thawed and back-to-estimate
-- 5. New household items take their guide's keeps_days instead of a flat 14
-- 6. recipe_matches fills uses_expiring again (items due within 3 days) and ranks by it after coverage
-- The nightly alert cron (pantry-expiry-sweep) stays off; the pantry shows a "Use soon" shelf instead.

-- ---------------------------------------------------------------------
-- 1. How long each kind of food keeps, in days
-- ---------------------------------------------------------------------
alter table public.storage_guides
  add column if not exists keeps_days int check (keeps_days between 1 and 3650),
  add column if not exists freezer_days int check (freezer_days between 1 and 3650);
comment on column public.storage_guides.keeps_days is
  'Typical days this kind of food keeps from the day it comes home, stored as store_in says. Used to estimate use-by dates.';
comment on column public.storage_guides.freezer_days is
  'Days it keeps best once frozen (quality, not safety). Null: don''t freeze it, or freezing isn''t needed.';

update public.storage_guides g set keeps_days = v.keeps, freezer_days = v.frz from (values
  -- produce
  ('leafy_greens', 5, 240), ('tender_herbs', 7, 180), ('basil', 5, 180), ('hardy_herbs', 10, 180),
  ('scallions', 7, 90), ('berries', 4, 240), ('grapes_cherries', 7, 300), ('bananas', 5, 60),
  ('ripen_then_chill', 5, 240), ('apples', 30, 240), ('citrus', 21, 90), ('melons', 7, 240),
  ('tomatoes', 5, 60), ('potatoes', 30, null), ('onions_garlic', 45, 240), ('winter_squash', 60, 240),
  ('root_veg', 21, 240), ('crucifers', 5, 240), ('cabbage', 21, 240), ('summer_veg', 5, 240),
  ('asparagus', 4, 240), ('mushrooms', 5, 300), ('corn_peas', 2, 240), ('celery', 10, 240),
  ('fresh_roots_spice', 21, 180), ('hot_climate_produce', 7, 240), ('sprouts', 3, null),
  -- dairy and eggs
  ('milk', 7, 90), ('cream', 10, 90), ('cultured_dairy', 14, 30), ('hard_cheese', 28, 180),
  ('soft_cheese', 7, 90), ('butter', 60, 180), ('eggs', 28, null), ('plant_milk', 10, 30), ('juice', 7, 240),
  -- meat, fish, plant protein
  ('raw_poultry', 2, 270), ('ground_meat', 2, 90), ('whole_cuts', 4, 120), ('cured_meat', 7, 30),
  ('deli_meat', 5, 30), ('fish', 2, 60), ('shellfish', 2, 90), ('smoked_fish', 14, 60), ('tofu', 5, 90),
  -- bakery
  ('bread', 4, 90), ('wraps', 14, 180), ('fresh_dough', 10, 30),
  -- prepared and fermented
  ('dips', 7, 90), ('fermented', 90, null), ('fresh_pasta', 14, 30), ('prepared_foods', 4, 60),
  ('condiments_fridge', 180, null), ('syrups', 365, null), ('breast_milk', 4, 180),
  -- frozen
  ('frozen', 270, 270), ('ice_cream', 90, 90),
  -- cupboard
  ('dry_goods', 540, null), ('whole_grain', 180, 365), ('baking_dry', 365, null), ('canned', 730, null),
  ('stock', 365, null), ('nuts_seeds', 180, 365), ('nut_butter', 180, null), ('oils', 365, null),
  ('shelf_condiments', 730, null), ('spices', 1095, null), ('dried_fruit', 180, 365), ('snacks', 90, null),
  ('coffee_tea', 365, null), ('drinks', 365, null), ('chocolate', 365, 365),
  -- baby
  ('baby_jar', 365, null), ('baby_dry', 180, null), ('formula', 30, null)
) as v(slug, keeps, frz)
where g.slug = v.slug;

-- ---------------------------------------------------------------------
-- 2. Where each pantry item's date comes from
-- ---------------------------------------------------------------------
alter table public.pantry_items
  add column if not exists expiry_basis text not null default 'estimate'
    check (expiry_basis in ('estimate', 'label', 'frozen', 'thawed')),
  add column if not exists frozen_on date;
comment on column public.pantry_items.expiry_basis is
  'estimate: date added + usual keeping time. label: the date on the package. frozen: moved to the freezer on frozen_on. thawed: taken out to thaw.';

-- The estimate: the day it was added (New York days) + how long it usually keeps.
create or replace function private.estimate_expiry(p_ingredient bigint, p_added timestamptz)
returns date language sql stable security definer set search_path = ''
as $$
  select (coalesce(p_added, now()) at time zone 'America/New_York')::date
    + coalesce(i.shelf_life_days, g.keeps_days, 14)
  from public.ingredients i
  left join public.storage_guides g on g.slug = i.storage_guide
  where i.id = p_ingredient
$$;
revoke all on function private.estimate_expiry(bigint, timestamptz) from public, anon;

-- Existing items: their quiet dates were already added date + shelf life, so they become estimates.
-- (Recompute only where the item is a catalog food, so the researched days win over an old photo-scan guess.)
update public.pantry_items p set expires_on = private.estimate_expiry(p.ingredient_id, p.created_at)
from public.ingredients i
where i.id = p.ingredient_id and i.household_id is null and p.expiry_basis = 'estimate'
  and p.expires_on is distinct from private.estimate_expiry(p.ingredient_id, p.created_at);
update public.pantry_items p set expires_on = private.estimate_expiry(p.ingredient_id, p.created_at)
where p.expires_on is null;

-- ---------------------------------------------------------------------
-- 3. Fill in the estimate automatically
-- ---------------------------------------------------------------------
create or replace function private.pantry_expiry_estimate()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.expires_on is null then
      new.expires_on := private.estimate_expiry(new.ingredient_id, new.created_at);
      new.expiry_basis := 'estimate';
    end if;
  elsif new.ingredient_id is distinct from old.ingredient_id and new.expiry_basis = 'estimate' then
    -- Renamed to a different food: its estimate follows, still counted from the day it was added.
    new.expires_on := private.estimate_expiry(new.ingredient_id, new.created_at);
  end if;
  return new;
end $$;
revoke all on function private.pantry_expiry_estimate() from public, anon, authenticated;
drop trigger if exists pantry_expiry_estimate on public.pantry_items;
create trigger pantry_expiry_estimate before insert or update of ingredient_id on public.pantry_items
  for each row execute function private.pantry_expiry_estimate();

-- Adding to the pantry: no date given means "estimate it". A photo scan's guess only sets the keeping time of a
-- brand-new household item (through ensure_ingredient); catalog foods use their researched times.
create or replace function public.add_to_pantry(p_household uuid, p_name text, p_quantity text default null,
  p_expires_on date default null, p_shelf_life_days int default null, p_aisle text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare iid bigint; pid uuid;
begin
  perform private.assert_member(p_household);
  iid := public.ensure_ingredient(p_name, p_shelf_life_days, null, p_household, p_aisle);
  insert into public.pantry_items(household_id, ingredient_id, quantity, expires_on, expiry_basis, added_by)
    values (p_household, iid, p_quantity, p_expires_on, case when p_expires_on is null then 'estimate' else 'label' end, auth.uid())
    returning id into pid;
  return pid;
end $$;

-- Ticking off the market list: same estimate, from today.
create or replace function public.mark_bought(p_item uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare s public.shopping_items; pid uuid;
begin
  select * into s from public.shopping_items where id = p_item;
  if s.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(s.household_id);
  insert into public.pantry_items(household_id, ingredient_id, quantity, added_by)
    values (s.household_id, s.ingredient_id, s.quantity, auth.uid())
    returning id into pid;
  delete from public.shopping_items where id = p_item;
  return pid;
end $$;

-- ---------------------------------------------------------------------
-- 4. Package date, freezer, thawed, back to the estimate
-- ---------------------------------------------------------------------
create or replace function public.set_pantry_expiry(p_item uuid, p_basis text, p_date date default null)
returns date language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items; shelf int; frz int; d date;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);
  select coalesce(i.shelf_life_days, g.keeps_days, 14), g.freezer_days into shelf, frz
    from public.ingredients i left join public.storage_guides g on g.slug = i.storage_guide where i.id = p.ingredient_id;

  if p_basis = 'label' then
    if p_date is null then raise exception 'Pick the date on the package'; end if;
    if p_date < current_date - 365 or p_date > current_date + 3650 then raise exception 'That date looks off'; end if;
    update public.pantry_items set expires_on = p_date, expiry_basis = 'label', frozen_on = null where id = p_item;
    return p_date;
  elsif p_basis = 'estimate' then
    d := private.estimate_expiry(p.ingredient_id, p.created_at);
    update public.pantry_items set expires_on = d, expiry_basis = 'estimate', frozen_on = null where id = p_item;
    return d;
  elsif p_basis = 'frozen' then
    -- Freezer time is for best quality; food kept frozen stays safe. Unknown foods get a cautious 3 months.
    d := current_date + coalesce(frz, 90);
    update public.pantry_items set expires_on = d, expiry_basis = 'frozen', frozen_on = current_date where id = p_item;
    return d;
  elsif p_basis = 'thawed' then
    -- Thawed in the fridge: use within its usual fridge time, at most 3 days (1 to 2 for poultry, fish and ground meat).
    d := current_date + greatest(1, least(shelf, 3));
    update public.pantry_items set expires_on = d, expiry_basis = 'thawed', frozen_on = null where id = p_item;
    return d;
  end if;
  raise exception 'Unknown date type';
end $$;
revoke all on function public.set_pantry_expiry(uuid, text, date) from public, anon;
grant execute on function public.set_pantry_expiry(uuid, text, date) to authenticated;

-- ---------------------------------------------------------------------
-- 5. New household items keep as long as their kind of food
-- ---------------------------------------------------------------------
create or replace function public.ensure_ingredient(
  p_name text, p_shelf_life_days int default null, p_category text default null,
  p_household uuid default null, p_aisle text default null
)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  iid bigint;
  n text := lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'));
  hid uuid;
  cands text[];
  cat text;
  gslug text;
  gdays int;
begin
  if n = '' then raise exception 'Ingredient name required'; end if;
  if char_length(n) > 80 then raise exception 'Keep item names under 80 characters'; end if;
  if not private.is_permanent_user() then
    raise exception 'Sign in with an account first' using errcode = '42501';
  end if;
  hid := coalesce(p_household, public.my_household());
  if p_household is not null then perform private.assert_member(p_household); end if;

  -- the name as typed, then simple singular / plural forms
  cands := array[n];
  if n ~ 'ies$' then cands := cands || (left(n, -3) || 'y'); end if;
  if n ~ 'oes$' then cands := cands || left(n, -2); end if;
  if n ~ 'es$' then cands := cands || left(n, -2); end if;
  if n ~ 's$' then cands := cands || left(n, -1); end if;
  if n !~ 's$' then cands := cands || (n || 's') || (n || 'es'); end if;
  if n ~ 'y$' then cands := cands || (left(n, -1) || 'ies'); end if;

  select i.id into iid from unnest(cands) with ordinality c(name, o)
    join public.ingredients i on i.name = c.name and i.household_id is null
    order by c.o limit 1;
  if iid is null then
    select a.ingredient_id into iid from unnest(cands) with ordinality c(name, o)
      join public.ingredient_aliases a on a.alias = c.name
      order by c.o limit 1;
  end if;
  if iid is null and hid is not null then
    select i.id into iid from unnest(cands) with ordinality c(name, o)
      join public.ingredients i on i.name = c.name and i.household_id = hid
      order by c.o limit 1;
  end if;
  if iid is not null then return iid; end if;
  if hid is null then raise exception 'Join or create a household first'; end if;

  -- "frozen dumplings", "canned chickpeas": the name says where it lives, so it gets that aisle's keeping time.
  if p_aisle is null and n ~ '^frozen ' then p_aisle := 'frozen'; end if;
  if p_aisle is null and n ~ '^(canned|tinned) ' then p_aisle := 'canned'; end if;
  if p_aisle is not null and p_aisle not in ('produce','bulk','bakery','deli','cheese','meat','seafood','dairy','fridge',
      'frozen','grains','canned','condiments','baking','spices','snacks','breakfast','drinks','international','baby','other') then
    p_aisle := null;
  end if;
  cat := coalesce(nullif(lower(btrim(p_category)), ''), private.category_for_aisle(p_aisle));
  -- A new household item keeps as long as its kind of food usually does (its storage guide), unless told otherwise.
  select g.slug, g.keeps_days into gslug, gdays from public.storage_guides g where cat = any(g.default_for) order by g.slug limit 1;
  gdays := greatest(1, least(coalesce(p_shelf_life_days, gdays, 14), 3650));
  insert into public.ingredients(name, category, aisle, shelf_life_days, perishable, household_id, created_by, emoji, storage_guide)
    values (n, cat, p_aisle, gdays, gdays <= 10, hid, auth.uid(), '', gslug)
    on conflict (household_id, name) where household_id is not null do update set name = excluded.name
    returning id into iid;
  return iid;
end $$;

-- ---------------------------------------------------------------------
-- 6. Recipes that use up what is due soon rank higher again
-- ---------------------------------------------------------------------
create or replace function public.recipe_matches(
  p_household uuid,
  p_meal_type text default null,      -- plan slot or meal category slug
  p_audience text default null,       -- legacy: adults / kids / toddlers / infants
  p_category text default null,
  p_query text default null,
  p_max_prep int default null,
  p_time_bucket text default null,
  p_max_total int default null,
  p_skill text default null,          -- show this level and easier
  p_life_stage text default null,     -- audiences.slug (life stage or group)
  p_diets text[] default null,        -- must match all
  p_free_from text[] default null,    -- excludes contains and may_contain
  p_cuisine text default null,
  p_method text default null,
  p_max_cost text default null,       -- budget / moderate / premium
  p_max_calories int default null,
  p_min_protein numeric default null,
  p_max_ingredients int default null,
  p_freezer boolean default null,
  p_basic_equipment boolean default null
)
returns table (
  id bigint, title text, description text, meal_type text, audiences text[], minutes int, servings int,
  emoji text, source text, needed int, in_pantry int, on_list int, coverage numeric,
  missing text[], uses_expiring text[], ready_now boolean,
  prep_minutes int, cook_minutes int, rest_minutes int, active_minutes int, overnight boolean, time_bucket text,
  skill_level text, cuisine text, cost_per_serving numeric, cost_tier text,
  categories text[], life_stages text[], diet_tags text[], allergens text[], may_contain text[],
  allergen_data_complete boolean, methods text[], equipment text[], ingredient_count int,
  calories int, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric, sodium_mg int,
  freezer_friendly boolean, keeps_days int, infant_safety jsonb,
  source_name text, license text, attribution text
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  levels constant text[] := array['beginner','easy','intermediate','advanced'];
  tiers constant text[] := array['budget','moderate','premium'];
  infant_stage boolean := coalesce(p_audience = 'infants', false) or coalesce(p_life_stage in ('infant_6_8','infant_9_11'), false);
  stage_max int;
begin
  perform private.assert_member(p_household);
  if p_life_stage = 'infant_0_5' then return; end if;  -- milk feeding only
  select a.max_age_months into stage_max from public.audiences a where a.slug = p_life_stage and a.kind = 'life_stage';

  return query
  with have as (
    -- Everything in the pantry counts, even past its estimated date (estimates can be off; the person checks).
    -- soon_on is the earliest use-by date among the item's packages that aren't in the freezer.
    select p.ingredient_id, min(p.expires_on) filter (where p.expiry_basis <> 'frozen') as soon_on
    from public.pantry_items p
    where p.household_id = p_household
    group by p.ingredient_id
  ), listed as (
    select distinct s.ingredient_id from public.shopping_items s where s.household_id = p_household
  ), lib as (
    select l.* from public.recipe_library l
    where (l.household_id is null or l.household_id = p_household)
      and (p_meal_type is null or l.meal_type = p_meal_type or p_meal_type = any(l.categories))
      and (p_category is null or p_category = any(l.categories))
      and (p_audience is null or p_audience = any(l.audiences))
      and (p_life_stage is null or p_life_stage = any(l.life_stages))
      and (not infant_stage or (l.infant_ok and (stage_max is null or l.infant_min_age_months <= stage_max)))
      and (p_query is null or l.title ilike '%' || p_query || '%' or l.description ilike '%' || p_query || '%')
      and (p_max_prep is null or l.prep_minutes <= p_max_prep)
      and (p_time_bucket is null or l.time_bucket = p_time_bucket)
      and (p_max_total is null or (l.total_minutes <= p_max_total and not l.overnight))
      and (p_skill is null or array_position(levels, l.skill_level) <= array_position(levels, p_skill))
      and (p_diets is null or p_diets <@ l.diet_tags)
      and (p_free_from is null or (l.allergen_data_complete and not (p_free_from && (l.allergens || l.may_contain))))
      and (p_cuisine is null or l.cuisine = p_cuisine)
      and (p_method is null or p_method = any(l.methods))
      and (p_max_cost is null or array_position(tiers, l.cost_tier) <= array_position(tiers, p_max_cost))
      and (p_max_calories is null or l.calories <= p_max_calories)
      and (p_min_protein is null or l.protein_g >= p_min_protein)
      and (p_max_ingredients is null or l.ingredient_count <= p_max_ingredients)
      and (p_freezer is null or l.freezer_friendly = p_freezer)
      and (p_basic_equipment is null or not p_basic_equipment or l.basic_equipment_only)
  ), agg as (
    select ri.recipe_id,
      (count(*) filter (where not i.staple and not ri.optional))::int as needed,
      (count(*) filter (where not i.staple and not ri.optional and h.ingredient_id is not null))::int as in_pantry,
      (count(*) filter (where not i.staple and not ri.optional and h.ingredient_id is null and l.ingredient_id is not null))::int as on_list,
      coalesce(array_agg(i.name order by i.name) filter (where not i.staple and not ri.optional and h.ingredient_id is null and l.ingredient_id is null), '{}') as missing,
      coalesce(array_agg(i.name order by h.soon_on, i.name) filter (where not i.staple and h.soon_on <= current_date + 3), '{}') as uses_expiring
    from public.recipe_ingredients ri
    join lib on lib.id = ri.recipe_id
    join public.ingredients i on i.id = ri.ingredient_id
    left join have h on h.ingredient_id = ri.ingredient_id
    left join listed l on l.ingredient_id = ri.ingredient_id
    group by ri.recipe_id
  )
  select b.id, b.title, b.description, b.meal_type, b.audiences, b.total_minutes, b.servings, b.emoji, b.source,
    a.needed, a.in_pantry, a.on_list,
    round(case when a.needed = 0 then 1 else (a.in_pantry + a.on_list)::numeric / a.needed end, 2) as coverage,
    a.missing, a.uses_expiring, a.in_pantry = a.needed as ready_now,
    b.prep_minutes, b.cook_minutes, b.rest_minutes, b.active_minutes, b.overnight, b.time_bucket,
    b.skill_level, b.cuisine, b.cost_per_serving, b.cost_tier,
    b.categories, b.life_stages, b.diet_tags, b.allergens, b.may_contain, b.allergen_data_complete,
    b.methods, b.equipment, b.ingredient_count,
    b.calories, b.protein_g, b.carbs_g, b.fat_g, b.fiber_g, b.sodium_mg,
    b.freezer_friendly, b.keeps_days, b.infant_safety,
    b.source_name, b.license, b.attribution
  from lib b
  join agg a on a.recipe_id = b.id
  order by 13 desc, cardinality(a.uses_expiring) desc, a.in_pantry desc, b.total_minutes;
end $$;

revoke execute on function public.ensure_ingredient(text, int, text, uuid, text) from public, anon;
grant execute on function public.ensure_ingredient(text, int, text, uuid, text) to authenticated;
revoke execute on function public.add_to_pantry(uuid, text, text, date, int, text) from public, anon;
grant execute on function public.add_to_pantry(uuid, text, text, date, int, text) to authenticated;
