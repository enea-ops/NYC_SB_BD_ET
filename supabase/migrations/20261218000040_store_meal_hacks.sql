-- Prepped & quick meals: recipes built around store-bought shortcuts (a rotisserie chicken, a frozen entree,
-- an oven-ready pan from the prepared foods case, a salad kit, a jar of simmer sauce...).
--
-- * A store hack is an ordinary recipe in the 'store_shortcut' meal category, so it shows up in the library,
--   in pantry matching, in the meal planner and in "Add missing to list" like any other recipe.
-- * recipe_hacks adds what makes it a hack: what it's built around, which markets carry the shortcut items,
--   which of its ingredients are the store-bought ones, and short where-to-look tips per market.
-- * Store names are used only to say where a generic item is usually sold. Tote & Table isn't affiliated with
--   any store, the recipes are our own, and offerings change, so the app says to check your store.
-- * People can mark their own recipes as hacks in the editor. The hack travels with a catalog submission
--   (it is part of the snapshot) and is copied onto the catalog recipe when an admin approves it.

-- ---------------------------------------------------------------------
-- 1. Lookups
-- ---------------------------------------------------------------------
insert into public.meal_categories(slug, label, emoji, is_primary, plan_slot, sort)
values ('store_shortcut', 'Store-bought shortcuts', '', false, 'dinner', 9)
on conflict (slug) do update set label = excluded.label;

create table public.markets (
  slug text primary key,
  name text not null,
  kind text not null check (kind in ('warehouse','supermarket','specialty','any')),
  note text,
  sort int not null default 0
);

insert into public.markets(slug, name, kind, note, sort) values
  ('any_supermarket', 'Any supermarket', 'any', 'Most supermarkets sell a version of these items.', 1),
  ('costco', 'Costco', 'warehouse', 'Big packs: plan to freeze or share part of what you buy.', 2),
  ('trader_joes', 'Trader Joe''s', 'specialty', 'Small, changing lineup of frozen and refrigerated meals; items come and go.', 3),
  ('wegmans', 'Wegmans', 'supermarket', 'Large prepared foods department, including oven-ready meals in their own pans.', 4),
  ('whole_foods', 'Whole Foods Market', 'supermarket', 'Prepared foods counter, hot bar and salad bar.', 5),
  ('aldi', 'Aldi', 'supermarket', 'Rotating store-brand frozen and refrigerated meals at low prices.', 6);

create table public.hack_bases (
  slug text primary key,
  label text not null,
  blurb text not null,
  sort int not null default 0
);

insert into public.hack_bases(slug, label, blurb, sort) values
  ('rotisserie_chicken', 'Rotisserie chicken', 'One cooked chicken, many dinners: pull it while warm and build from there.', 1),
  ('frozen_aisle', 'Frozen aisle', 'Frozen entrees, rice, dumplings and vegetables, combined and freshened up.', 2),
  ('ready_to_cook', 'Oven-ready pans', 'Seasoned, ready-to-bake mains from the prepared foods case, plus a fresh side.', 3),
  ('deli_prepared', 'Deli and hot bar', 'Cooked meats, sides and dips from the deli turned into a full meal.', 4),
  ('fresh_shortcuts', 'Fresh shortcuts', 'Salad kits, pre-cut vegetables, fresh pasta and pizza dough.', 5),
  ('jars_pouches', 'Jars and pouches', 'Simmer sauces, ready-to-heat curries and pouches from the shelf.', 6);

-- ---------------------------------------------------------------------
-- 2. Hack details per recipe
-- ---------------------------------------------------------------------
create table public.recipe_hacks (
  recipe_id bigint primary key references public.recipes(id) on delete cascade,
  base text not null references public.hack_bases(slug),
  markets text[] not null default '{}',            -- public.markets slugs (checked by private.write_hack)
  store_items text[] not null default '{}',        -- names of the recipe's store-bought ingredients
  market_tips jsonb not null default '{}'::jsonb   -- { market slug: short where-to-look tip }
    check (jsonb_typeof(market_tips) = 'object' and pg_column_size(market_tips) <= 4000),
  shortcut_note text check (char_length(shortcut_note) <= 400),  -- what the store does for you
  updated_at timestamptz not null default now()
);
create index recipe_hacks_base_idx on public.recipe_hacks(base);
create index recipe_hacks_markets_idx on public.recipe_hacks using gin(markets);

alter table public.markets enable row level security;
alter table public.hack_bases enable row level security;
alter table public.recipe_hacks enable row level security;
create policy "readable" on public.markets for select to authenticated using (true);
create policy "readable" on public.hack_bases for select to authenticated using (true);
-- Read only, like the other recipe detail tables: written through private.write_hack.
create policy "read visible recipes" on public.recipe_hacks for select to authenticated
  using ((select private.can_see_recipe(recipe_id)));
create policy "no guest accounts" on public.recipe_hacks as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- ---------------------------------------------------------------------
-- 3. Writing a hack (seed, household recipes, approved submissions)
-- ---------------------------------------------------------------------
-- h = null (or no base) removes the hack. Unknown markets are dropped, store items must be ingredients
-- of the recipe, and tips are kept only for the chosen markets.
create or replace function private.write_hack(rid bigint, h jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_base text; v_markets text[]; v_items text[]; v_tips jsonb;
begin
  h := nullif(h, 'null'::jsonb);
  if h is null or coalesce(btrim(h->>'base'), '') = '' then
    delete from public.recipe_hacks where recipe_id = rid;
    delete from public.recipe_meal_categories where recipe_id = rid and category = 'store_shortcut';
    return;
  end if;
  select b.slug into v_base from public.hack_bases b where b.slug = h->>'base';
  if v_base is null then raise exception 'Pick what the shortcut is built around'; end if;

  v_markets := coalesce(array(
    select m.slug from public.markets m
    where m.slug in (select jsonb_array_elements_text(coalesce(h->'markets', '[]')))
    order by m.sort), '{}');
  if cardinality(v_markets) = 0 then v_markets := '{any_supermarket}'; end if;

  v_items := coalesce(array(
    select distinct i.name from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = rid and i.name in (select lower(btrim(x)) from jsonb_array_elements_text(coalesce(h->'store_items', '[]')) x)
    order by i.name), '{}');
  if cardinality(v_items) = 0 then raise exception 'Tick at least one store-bought ingredient for the shortcut'; end if;

  select coalesce(jsonb_object_agg(t.key, left(btrim(t.value), 200)), '{}'::jsonb) into v_tips
  from jsonb_each_text(case when jsonb_typeof(h->'market_tips') = 'object' then h->'market_tips' else '{}'::jsonb end) t
  where t.key = any(v_markets) and btrim(t.value) <> '';

  insert into public.recipe_hacks(recipe_id, base, markets, store_items, market_tips, shortcut_note, updated_at)
  values (rid, v_base, v_markets, v_items, v_tips, nullif(left(btrim(h->>'note'), 400), ''), now())
  on conflict (recipe_id) do update set base = excluded.base, markets = excluded.markets, store_items = excluded.store_items,
    market_tips = excluded.market_tips, shortcut_note = excluded.shortcut_note, updated_at = excluded.updated_at;
  insert into public.recipe_meal_categories(recipe_id, category) values (rid, 'store_shortcut') on conflict do nothing;
end $$;
revoke execute on function private.write_hack(bigint, jsonb) from public, anon, authenticated;

-- The editor's recipe shape gains a "hack" key (used by get_recipe_for_edit and catalog submissions).
alter function private.recipe_payload(bigint) rename to recipe_payload_core;
create or replace function private.recipe_payload(rid bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select private.recipe_payload_core(rid) || jsonb_build_object('hack',
    (select jsonb_build_object('base', h.base, 'markets', to_jsonb(h.markets), 'store_items', to_jsonb(h.store_items),
                               'market_tips', h.market_tips, 'note', h.shortcut_note)
     from public.recipe_hacks h where h.recipe_id = rid));
$$;
revoke execute on function private.recipe_payload(bigint) from public, anon, authenticated;
revoke execute on function private.recipe_payload_core(bigint) from public, anon, authenticated;

-- Household recipes: same as before, then the hack.
create or replace function public.upsert_my_recipe(p_household uuid, p_recipe jsonb, p_id bigint default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare rid bigint;
begin
  perform private.assert_member(p_household);
  if p_id is null then
    insert into public.recipes(title, meal_type, household_id, source, source_id, author_id)
    values (coalesce(private.jtext(p_recipe, 'title', 120), 'Untitled'),
            case when p_recipe->>'meal_type' in ('breakfast','lunch','dinner','snack') then p_recipe->>'meal_type' else 'dinner' end,
            p_household, 'user', 'household', auth.uid())
    returning id into rid;
  else
    select id into rid from public.recipes where id = p_id and household_id = p_household;
    if rid is null then raise exception 'You can only edit your household''s own recipes'; end if;
  end if;
  perform private.write_recipe(rid, p_recipe, false);
  perform private.write_hack(rid, p_recipe->'hack');
  return rid;
end $$;

-- Approved submissions: copy the reviewed hack onto the catalog recipe.
create or replace function private.on_submission_approved()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'approved' and new.catalog_recipe_id is not null then
    perform private.write_hack(new.catalog_recipe_id, new.snapshot->'hack');
  end if;
  return new;
end $$;
create trigger recipe_submissions_hack after update of status on public.recipe_submissions
  for each row when (new.status = 'approved' and old.status is distinct from 'approved')
  execute function private.on_submission_approved();

-- ---------------------------------------------------------------------
-- 4. Seed helper fix: match catalog ingredients only
-- ---------------------------------------------------------------------
-- Since households can have private items with the same name as a catalog item (migration 0019),
-- the seed upsert must only pick shared catalog items.
do $$
declare src text;
begin
  select pg_get_functiondef('private.upsert_catalog_recipe(jsonb)'::regprocedure) into src;
  if position('where name = ing->>0;' in src) > 0 then
    execute replace(src, 'where name = ing->>0;', 'where name = ing->>0 and household_id is null;');
  end if;
end $$;
revoke execute on function private.upsert_catalog_recipe(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Store items for a hack straight to the market list
-- ---------------------------------------------------------------------
-- Adds the hack's store-bought items that aren't in the pantry or on the list yet, noting the recipe.
create or replace function public.add_hack_items_to_list(p_household uuid, p_recipe bigint)
returns int language plpgsql security definer set search_path = ''
as $$
declare n int := 0; t text;
begin
  perform private.assert_member(p_household);
  select r.title into t from public.recipes r
    join public.recipe_hacks h on h.recipe_id = r.id
   where r.id = p_recipe and (r.household_id is null or r.household_id = p_household);
  if t is null then raise exception 'Shortcut not found'; end if;
  insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
  select p_household, ri.ingredient_id, ri.quantity, t, auth.uid()
  from public.recipe_ingredients ri
  join public.ingredients i on i.id = ri.ingredient_id
  join public.recipe_hacks h on h.recipe_id = ri.recipe_id
  where ri.recipe_id = p_recipe and i.name = any(h.store_items)
    and not exists (select 1 from public.pantry_items p where p.household_id = p_household and p.ingredient_id = ri.ingredient_id)
    and not exists (select 1 from public.shopping_items s where s.household_id = p_household and s.ingredient_id = ri.ingredient_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.add_hack_items_to_list(uuid, bigint) from public, anon;
grant execute on function public.add_hack_items_to_list(uuid, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 6. Kosher-style tag: count milk from any ingredient, not only items whose main animal product is dairy
-- ---------------------------------------------------------------------
-- Store-bought mains like an oven-ready chicken parmesan are poultry that also contains milk. The old rule
-- only looked at animal_product = 'dairy', so such recipes were wrongly tagged kosher-style.
do $$
declare def text; old_rule constant text := '(NOT (b.has_meat AND b.has_dairy))';
begin
  def := pg_get_viewdef('public.recipe_library'::regclass);
  if position(old_rule in def) > 0 then
    execute 'create or replace view public.recipe_library with (security_invoker = true) as '
      || replace(def, old_rule, '(NOT (b.has_meat AND (b.has_dairy OR (''milk''::text = ANY (b.allergens)))))');
  end if;
end $$;
