-- Open ingredient catalog, storage tips, and expiry paused.
--
-- 1. Storage guides: how to keep each kind of food (fridge / freezer / counter / pantry, how long, how to keep it fresh).
--    Seeded by the batch 3 seed migration from supabase/library/storage.mjs.
-- 2. Ingredients get a store aisle, a storage guide and an optional per-item tip. People can now add any item:
--    names that are not in the shared catalog become private household items (household_id set), so one household's
--    free text never shows up in anyone else's suggestions.
-- 3. Aliases ("green onions" -> scallions) so free text still matches recipes, the list and the pantry.
-- 4. Expiry is paused, not removed: expires_on, expiry_alerts and private.generate_expiry_alerts() all stay, but
--    the nightly cron job is unscheduled and recipe matching no longer filters or ranks by use-by dates.
--    To bring it back: re-schedule 'pantry-expiry-sweep' and restore recipe_matches from migration 0006.

-- ---------------------------------------------------------------------
-- 1. Storage guides
-- ---------------------------------------------------------------------
create table public.storage_guides (
  slug text primary key check (slug ~ '^[a-z_]+$'),
  label text not null,
  store_in text not null check (store_in in ('counter','pantry','fridge','freezer')),
  keeps text not null,
  tip text not null,
  default_for text[] not null default '{}',   -- ingredient categories that fall back to this guide
  source text
);
alter table public.storage_guides enable row level security;
create policy "guides readable" on public.storage_guides for select to authenticated using (true);
create policy "no guest accounts" on public.storage_guides as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- ---------------------------------------------------------------------
-- 2. Ingredient columns
-- ---------------------------------------------------------------------
alter table public.ingredients
  add column aisle text check (aisle in ('produce','bulk','bakery','deli','cheese','meat','seafood','dairy','fridge',
    'frozen','grains','canned','condiments','baking','spices','snacks','breakfast','drinks','international','baby','other')),
  add column storage_guide text references public.storage_guides(slug) on update cascade,
  add column storage_tip text,
  add column household_id uuid references public.households(id) on delete cascade,
  add column created_by uuid references auth.users(id) on delete set null;
comment on column public.ingredients.household_id is
  'Null for the shared catalog. Set for an item a household typed that is not in the catalog; only that household sees it.';
comment on column public.ingredients.aisle is 'Store section for the in-store route; null falls back to the category.';
create index ingredients_household_idx on public.ingredients(household_id) where household_id is not null;
create index ingredients_created_by_idx on public.ingredients(created_by) where created_by is not null;
create index ingredients_storage_guide_idx on public.ingredients(storage_guide);

-- Names are unique within the shared catalog and within each household's own items.
alter table public.ingredients drop constraint ingredients_name_key;
create unique index ingredients_catalog_name_key on public.ingredients(name) where household_id is null;
create unique index ingredients_household_name_key on public.ingredients(household_id, name) where household_id is not null;

drop policy "catalog readable" on public.ingredients;
create policy "catalog and own items readable" on public.ingredients for select to authenticated
  using (household_id is null or (select private.is_member(household_id)));

-- ---------------------------------------------------------------------
-- 3. Aliases
-- ---------------------------------------------------------------------
create table public.ingredient_aliases (
  alias text primary key check (alias = lower(btrim(alias))),
  ingredient_id bigint not null references public.ingredients(id) on delete cascade
);
create index ingredient_aliases_ingredient_idx on public.ingredient_aliases(ingredient_id);
alter table public.ingredient_aliases enable row level security;
create policy "aliases readable" on public.ingredient_aliases for select to authenticated using (true);
create policy "no guest accounts" on public.ingredient_aliases as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- Category for an aisle, used when someone adds an item that isn't in the catalog
create or replace function private.category_for_aisle(a text)
returns text language sql immutable set search_path = ''
as $$
  select case a
    when 'produce' then 'produce' when 'bulk' then 'pantry' when 'bakery' then 'bakery' when 'deli' then 'deli'
    when 'cheese' then 'dairy' when 'meat' then 'meat' when 'seafood' then 'seafood' when 'dairy' then 'dairy'
    when 'fridge' then 'deli' when 'frozen' then 'frozen' when 'grains' then 'grains' when 'canned' then 'pantry'
    when 'condiments' then 'condiments' when 'baking' then 'baking' when 'spices' then 'spices' when 'snacks' then 'snacks'
    when 'breakfast' then 'pantry' when 'drinks' then 'drinks' when 'international' then 'international' when 'baby' then 'baby'
    else 'other' end;
$$;

-- ---------------------------------------------------------------------
-- Find or create an ingredient. Order: shared catalog name, alias, simple plural/singular, then the household's
-- own items; anything else becomes a new household item with the aisle the person picked.
-- ---------------------------------------------------------------------
drop function if exists public.ensure_ingredient(text, int, text);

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

  if p_aisle is not null and p_aisle not in ('produce','bulk','bakery','deli','cheese','meat','seafood','dairy','fridge',
      'frozen','grains','canned','condiments','baking','spices','snacks','breakfast','drinks','international','baby','other') then
    p_aisle := null;
  end if;
  cat := coalesce(nullif(lower(btrim(p_category)), ''), private.category_for_aisle(p_aisle));
  insert into public.ingredients(name, category, aisle, shelf_life_days, perishable, household_id, created_by, emoji, storage_guide)
    values (n, cat, p_aisle, coalesce(p_shelf_life_days, 14), coalesce(p_shelf_life_days, 14) <= 10, hid, auth.uid(), '',
      (select g.slug from public.storage_guides g where cat = any(g.default_for) order by g.slug limit 1))
    on conflict (household_id, name) where household_id is not null do update set name = excluded.name
    returning id into iid;
  return iid;
end $$;

-- add_to_pantry / add_to_list: same as before plus an optional aisle for new items.
-- expires_on is still filled in quietly so the paused expiry feature can come back with real data.
drop function if exists public.add_to_pantry(uuid, text, text, date, int);
create or replace function public.add_to_pantry(p_household uuid, p_name text, p_quantity text default null,
  p_expires_on date default null, p_shelf_life_days int default null, p_aisle text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare iid bigint; pid uuid; shelf int;
begin
  perform private.assert_member(p_household);
  iid := public.ensure_ingredient(p_name, p_shelf_life_days, null, p_household, p_aisle);
  select shelf_life_days into shelf from public.ingredients where id = iid;
  insert into public.pantry_items(household_id, ingredient_id, quantity, expires_on, added_by)
    values (p_household, iid, p_quantity, coalesce(p_expires_on, current_date + coalesce(p_shelf_life_days, shelf)), auth.uid())
    returning id into pid;
  return pid;
end $$;

drop function if exists public.add_to_list(uuid, text, text, text);
create or replace function public.add_to_list(p_household uuid, p_name text, p_quantity text default null,
  p_for_recipe text default null, p_aisle text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare iid bigint; sid uuid;
begin
  perform private.assert_member(p_household);
  iid := public.ensure_ingredient(p_name, null, null, p_household, p_aisle);
  select id into sid from public.shopping_items where household_id = p_household and ingredient_id = iid;
  if sid is not null then return sid; end if;
  insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
    values (p_household, iid, p_quantity, p_for_recipe, auth.uid())
    returning id into sid;
  return sid;
end $$;

-- ---------------------------------------------------------------------
-- 4. Expiry paused
-- ---------------------------------------------------------------------
select cron.unschedule(jobid) from cron.job where jobname = 'pantry-expiry-sweep';

create or replace function public.add_missing_to_list(p_household uuid, p_recipe bigint)
returns int language plpgsql security definer set search_path = ''
as $$
declare n int := 0; rec record; t text;
begin
  perform private.assert_member(p_household);
  select title into t from public.recipes where id = p_recipe and (household_id is null or household_id = p_household);
  if t is null then raise exception 'Recipe not found'; end if;
  for rec in
    select ri.ingredient_id, ri.quantity from public.recipe_ingredients ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = p_recipe and not i.staple
      and not exists (select 1 from public.pantry_items p where p.household_id = p_household and p.ingredient_id = ri.ingredient_id)
      and not exists (select 1 from public.shopping_items s where s.household_id = p_household and s.ingredient_id = ri.ingredient_id)
  loop
    insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
      values (p_household, rec.ingredient_id, rec.quantity, t, auth.uid());
    n := n + 1;
  end loop;
  return n;
end $$;

-- "Cooked it": use up the oldest pantry item for each ingredient
create or replace function public.cook_recipe(p_household uuid, p_recipe bigint)
returns int language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  perform private.assert_member(p_household);
  with used as (
    select distinct on (p.ingredient_id) p.id
    from public.pantry_items p
    join public.recipe_ingredients ri on ri.ingredient_id = p.ingredient_id and ri.recipe_id = p_recipe
    join public.ingredients i on i.id = p.ingredient_id
    where p.household_id = p_household and not i.staple
    order by p.ingredient_id, p.created_at
  )
  delete from public.pantry_items where id in (select used.id from used);
  get diagnostics n = row_count;
  return n;
end $$;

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
    -- Expiry is paused: everything in the pantry counts, whatever its (hidden) use-by date.
    select distinct p.ingredient_id
    from public.pantry_items p
    where p.household_id = p_household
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
      '{}'::text[] as uses_expiring  -- kept in the result shape for when expiry returns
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
  order by 13 desc, a.in_pantry desc, b.total_minutes;
end $$;

revoke execute on function public.ensure_ingredient(text, int, text, uuid, text) from public, anon;
revoke execute on function public.add_to_pantry(uuid, text, text, date, int, text) from public, anon;
revoke execute on function public.add_to_list(uuid, text, text, text, text) from public, anon;
grant execute on function public.ensure_ingredient(text, int, text, uuid, text) to authenticated;
grant execute on function public.add_to_pantry(uuid, text, text, date, int, text) to authenticated;
grant execute on function public.add_to_list(uuid, text, text, text, text) to authenticated;
revoke execute on function private.category_for_aisle(text) from public, anon, authenticated;
