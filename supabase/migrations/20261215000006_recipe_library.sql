-- Recipe library: turns the recipe catalog into a discovery + meal-planning database.
-- Additive and backward compatible: recipes.minutes / audiences / steps / meal_type stay
-- in sync for older clients, and recipe_matches keeps its first three parameters.

-- =====================================================================
-- 1. Lookup tables (taxonomy)
-- =====================================================================
create table public.meal_categories (
  slug text primary key,
  label text not null,
  emoji text not null default '🍽️',
  is_primary boolean not null default false,
  plan_slot text check (plan_slot in ('breakfast','lunch','dinner','snack')),
  sort int not null default 0
);

create table public.audiences (
  slug text primary key,
  label text not null,
  kind text not null check (kind in ('life_stage','group')),
  min_age_months int,
  max_age_months int,
  plan_audience text check (plan_audience in ('adults','kids','toddlers','infants')),
  note text,
  sort int not null default 0
);

create table public.dietary_tags (
  slug text primary key,
  label text not null,
  tag_group text not null check (tag_group in ('lifestyle','diet','intolerance','goal','preference','religious','other')),
  derived boolean not null default false,  -- computed from ingredients/nutrition, never stored per recipe
  rule text,
  sort int not null default 0
);

create table public.allergens (
  slug text primary key,
  label text not null,
  is_major_us boolean not null default true,
  sort int not null default 0
);

create table public.cuisines (slug text primary key, label text not null, sort int not null default 0);
create table public.cooking_methods (slug text primary key, label text not null, emoji text not null default '🍳', sort int not null default 0);
create table public.equipment (slug text primary key, label text not null, is_basic boolean not null default true, sort int not null default 0);

create table public.recipe_sources (
  id text primary key,
  name text not null,
  publisher text,
  homepage_url text,
  license text not null,
  license_url text,
  can_republish boolean not null,
  attribution_required boolean not null default false,
  share_alike boolean not null default false,
  notes text
);

insert into public.meal_categories(slug, label, emoji, is_primary, plan_slot, sort) values
  ('breakfast','Breakfast','🌅',true,'breakfast',1),
  ('lunch','Lunch','🥪',true,'lunch',2),
  ('dinner','Dinner','🍽️',true,'dinner',3),
  ('snack','Snacks','🍎',true,'snack',4),
  ('drink','Drinks','🥤',true,'snack',5),
  ('dessert','Desserts','🍰',true,'snack',6),
  ('appetizer','Appetizers & starters','🥟',false,'snack',10),
  ('side','Side dishes','🥗',false,'dinner',11),
  ('soup_stew','Soups & stews','🍲',false,'lunch',12),
  ('salad','Salads','🥬',false,'lunch',13),
  ('meal_prep','Meal prep','🍱',false,'lunch',14),
  ('batch_freezer','Batch cooking & freezer meals','🧊',false,'dinner',15),
  ('sauce_condiment','Sauces, dressings & condiments','🫙',false,null,16),
  ('baking_bread','Baking & breads','🍞',false,'snack',17),
  ('holiday_seasonal','Holiday & seasonal','🎄',false,'dinner',18),
  ('special_occasion','Special occasion','🎉',false,'dinner',19);

insert into public.audiences(slug, label, kind, min_age_months, max_age_months, plan_audience, note, sort) values
  ('infant_0_5','Infant 0–5 months','life_stage',0,5,'infants','Breast milk or formula only. Solid foods usually start around 6 months, when a baby shows signs of readiness. No recipes are listed for this stage.',1),
  ('infant_6_8','Infant 6–8 months','life_stage',6,8,'infants','First foods: smooth purees and soft mashed foods. Every recipe here has its own safety notes.',2),
  ('infant_9_11','Infant 9–11 months','life_stage',9,11,'infants','Thicker, lumpier textures and soft finger foods. Every recipe here has its own safety notes.',3),
  ('toddler_12_24','Toddler 12–24 months','life_stage',12,24,'toddlers','Small portions, soft and easy-to-eat foods. Cut round foods lengthwise.',4),
  ('preschool_2_5','Preschooler 2–5 years','life_stage',24,71,'kids',null,5),
  ('child_6_12','Children 6–12 years','life_stage',72,155,'kids',null,6),
  ('teen_13_17','Teenagers 13–17 years','life_stage',156,215,'kids',null,7),
  ('adult_18_64','Adults 18–64 years','life_stage',216,779,'adults',null,8),
  ('older_65','Older adults 65+','life_stage',780,null,'adults','Easy-to-chew, nutrient-dense meals.',9),
  ('family_friendly','Family-friendly','group',null,null,null,null,20),
  ('picky_eaters','Picky eaters','group',null,null,null,null,21),
  ('pregnant','Pregnancy','group',null,null,null,'Tagged recipes avoid raw or undercooked eggs, meat and fish, and unpasteurized cheese. Follow your clinician''s advice.',22),
  ('breastfeeding','Breastfeeding','group',null,null,null,null,23),
  ('athletes','Athletes','group',null,null,null,null,24),
  ('busy_professionals','Busy professionals','group',null,null,null,null,25),
  ('students','Students','group',null,null,null,null,26),
  ('seniors','Seniors','group',null,null,null,null,27),
  ('cooking_for_one','Cooking for one','group',null,null,null,null,28),
  ('large_families','Large families','group',null,null,null,null,29);

insert into public.dietary_tags(slug, label, tag_group, derived, rule, sort) values
  ('vegetarian','Vegetarian','lifestyle',true,'No meat, poultry, fish, shellfish or gelatin',1),
  ('vegan','Vegan','lifestyle',true,'Vegetarian, and no dairy, egg or honey',2),
  ('pescatarian','Pescatarian','lifestyle',true,'No meat or poultry (fish allowed)',3),
  ('flexitarian','Flexitarian','lifestyle',false,'Mostly plant-based with a small amount of meat or fish',4),
  ('mediterranean','Mediterranean','diet',false,'Curated: vegetables, legumes, olive oil, fish',5),
  ('low_carb','Low-carb','diet',true,'20 g carbohydrate or less per serving (estimate)',6),
  ('keto','Keto','diet',true,'10 g net carbohydrate or less per serving (estimate)',7),
  ('lactose_free','Lactose-free','intolerance',true,'No milk ingredients (same rule as dairy-free)',8),
  ('gluten_free','Gluten-free','intolerance',true,'No wheat or gluten ingredients, including possible cross-contact (oats)',9),
  ('high_protein','High-protein','goal',true,'20 g protein or more per serving (estimate)',10),
  ('high_fiber','High-fiber','goal',true,'6 g fiber or more per serving (estimate)',11),
  ('low_sodium','Low-sodium','goal',true,'140 mg sodium or less per serving (estimate)',12),
  ('dairy_free','Dairy-free','preference',true,'No milk ingredients, including "may contain"',13),
  ('meat_free','Meat-free','preference',true,'Same rule as vegetarian',14),
  ('plant_based','Plant-based','preference',true,'Same rule as vegan',15),
  ('halal_friendly','Halal-friendly','religious',true,'No pork or alcohol. Meat must be halal-certified; this is not a certification.',16),
  ('kosher_style','Kosher-style','religious',true,'No pork or shellfish and no meat with dairy. Not a kosher certification.',17),
  ('no_added_sugar','No added sugar','other',true,'No sugar, honey, syrup or sweetened ingredients',18),
  ('reduced_sodium','Reduced sodium','other',false,'Curated: written to use less salt than a typical version',19);

insert into public.allergens(slug, label, is_major_us, sort) values
  ('peanut','Peanut',true,1),('tree_nut','Tree nuts',true,2),('milk','Milk',true,3),('egg','Egg',true,4),
  ('soy','Soy',true,5),('wheat','Wheat',true,6),('fish','Fish',true,7),('shellfish','Shellfish',true,8),
  ('sesame','Sesame',true,9),('gluten','Gluten (barley, rye, oats cross-contact)',false,10);

insert into public.cuisines(slug, label, sort) values
  ('american','American',1),('italian','Italian',2),('mexican','Mexican',3),('chinese','Chinese',4),
  ('japanese','Japanese',5),('indian','Indian',6),('thai','Thai',7),('mediterranean','Mediterranean',8),
  ('greek','Greek',9),('french','French',10),('caribbean','Caribbean',11),('african','African',12),
  ('middle_eastern','Middle Eastern',13),('korean','Korean',14),('vietnamese','Vietnamese',15),
  ('british','British',16),('australian','Australian',17),('global','Global / fusion',18);

insert into public.cooking_methods(slug, label, emoji, sort) values
  ('air_fryer','Air fryer','💨',1),('slow_cooker','Slow cooker','🐢',2),('pressure_cooker','Instant Pot / pressure cooker','♨️',3),
  ('oven_baked','Oven baked','🔥',4),('stovetop','Stovetop','🍳',5),('grilled','Grilled','🍢',6),('roasted','Roasted','🍗',7),
  ('steamed','Steamed','♨️',8),('boiled','Boiled','🫕',9),('no_cook','No-cook','🥗',10),('microwave','Microwave','📟',11),
  ('one_pot','One-pot','🍲',12),('sheet_pan','Sheet-pan','🍽️',13);

insert into public.equipment(slug, label, is_basic, sort) values
  ('knife_board','Knife & cutting board',true,1),('saucepan','Saucepan',true,2),('skillet','Frying pan / skillet',true,3),
  ('stockpot','Large pot',true,4),('sheet_pan','Sheet pan',true,5),('baking_dish','Baking dish',true,6),
  ('mixing_bowl','Mixing bowl',true,7),('whisk','Whisk',true,8),('grater','Grater',true,9),('jar','Jar or container',true,10),
  ('microwave','Microwave',true,11),('blender','Blender',false,12),('food_processor','Food processor',false,13),
  ('steamer_basket','Steamer basket',false,14),('dutch_oven','Dutch oven',false,15),('loaf_pan','Loaf pan',false,16),
  ('cake_pan','Cake pan',false,17),('muffin_tin','Muffin tin',false,18),('hand_mixer','Hand or stand mixer',false,19),
  ('rolling_pin','Rolling pin',false,20),('grill_pan','Grill or grill pan',false,21),('air_fryer','Air fryer',false,22),
  ('slow_cooker','Slow cooker',false,23),('pressure_cooker','Pressure cooker',false,24),('wok','Wok',false,25);

insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values
  ('tote-and-table-original','Tote & Table Kitchen','Tote & Table',null,'Original recipe written for Tote & Table',null,true,false,false,
   'Written for this app, not copied from any website. Nutrition and cost are estimates.'),
  ('usda-myplate','USDA MyPlate Kitchen','U.S. Department of Agriculture','https://www.myplate.gov/',
   'U.S. government work (public domain). Verify each recipe: some were contributed by third parties.',null,true,false,false,
   'Record the exact recipe URL and collection date when importing.'),
  ('wikibooks-cookbook','Wikibooks Cookbook','Wikibooks contributors','https://en.wikibooks.org/wiki/Cookbook',
   'CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/',true,true,true,
   'Credit the page and its contributors, link the license, and share changes under the same license.'),
  ('commercial-reference','Commercial recipe sites (reference only)',null,null,
   'All rights reserved',null,false,false,false,
   'Sites such as Allrecipes or BBC Good Food: inspiration only. Do not copy recipe text or photos into the catalog without written permission.'),
  ('ai-generated','Tote & Table AI chef',null,null,'AI-generated for one household',null,false,false,false,'Private to the household that saved it.'),
  ('household','Household recipe',null,null,'Entered by a household member',null,false,false,false,'Private to the household.');

-- =====================================================================
-- 2. Ingredient attributes used to derive allergens and diet tags
-- =====================================================================
alter table public.ingredients
  add column animal_product text check (animal_product in ('meat','poultry','pork','fish','shellfish','dairy','egg','honey','gelatin')),
  add column added_sugar boolean not null default false,
  add column alcohol boolean not null default false,
  add column infant_min_months int check (infant_min_months between 0 and 60),
  add column infant_note text,
  add column reviewed boolean not null default false;  -- allergen + diet attributes checked by a person

comment on column public.ingredients.reviewed is
  'True once allergens and animal-product attributes were checked. Recipes using unreviewed ingredients never get derived diet tags and are excluded from allergen-free filters.';
comment on column public.ingredients.infant_min_months is
  'Do not use in infant recipes before this age (e.g. honey 12, added salt 12, added sugar 24, whole nuts 48).';

create table public.ingredient_allergens (
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  allergen text not null references public.allergens(slug),
  level text not null default 'contains' check (level in ('contains','may_contain')),
  note text,
  primary key (ingredient_id, allergen)
);
create index ingredient_allergens_allergen_idx on public.ingredient_allergens(allergen);

-- =====================================================================
-- 3. Recipe columns
-- =====================================================================
alter table public.recipes
  add column prep_minutes int check (prep_minutes >= 0),
  add column cook_minutes int check (cook_minutes >= 0),
  add column rest_minutes int not null default 0 check (rest_minutes >= 0),
  add column active_minutes int check (active_minutes >= 0),
  add column overnight boolean not null default false,
  add column skill_level text not null default 'easy' check (skill_level in ('beginner','easy','intermediate','advanced')),
  add column cuisine text references public.cuisines(slug),
  add column cost_per_serving numeric(6,2) check (cost_per_serving >= 0),
  add column cost_tier text generated always as (
    case when cost_per_serving is null then null
         when cost_per_serving <= 2 then 'budget'
         when cost_per_serving <= 5 then 'moderate'
         else 'premium' end) stored,
  add column freezer_friendly boolean not null default false,
  add column make_ahead boolean not null default false,
  add column keeps_days int check (keeps_days between 0 and 30),
  add column storage_notes text,
  add column seasons text[] not null default '{}' check (seasons <@ array['spring','summer','autumn','winter']),
  add column occasions text[] not null default '{}'
    check (occasions <@ array['birthday','christmas','thanksgiving','picnic','lunchbox','game_day','date_night','holiday']),
  add column allergy_note text,
  add column source_id text references public.recipe_sources(id),
  add column source_url text,
  add column source_author text,
  add column collected_on date,
  add column modified_from_source boolean not null default false,
  add column attribution text;

comment on column public.recipes.minutes is 'Total minutes = prep + cook + rest. Kept in sync by trigger.';
create index recipes_cuisine_idx on public.recipes(cuisine);
create index recipes_source_idx on public.recipes(source_id);
create unique index recipes_catalog_title_uidx on public.recipes(lower(title)) where household_id is null;

-- Backfill existing rows before the triggers exist
update public.recipes set prep_minutes = 0, cook_minutes = minutes where prep_minutes is null;
update public.recipes set source_id = case source when 'catalog' then 'tote-and-table-original' when 'ai' then 'ai-generated' else 'household' end
  where source_id is null;

alter table public.recipe_ingredients
  add column optional boolean not null default false,
  add column note text,
  add column position int not null default 0;

-- =====================================================================
-- 4. Recipe relation tables
-- =====================================================================
create table public.recipe_meal_categories (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  category text not null references public.meal_categories(slug),
  primary key (recipe_id, category)
);
create index recipe_meal_categories_cat_idx on public.recipe_meal_categories(category);

create table public.recipe_audiences (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  audience text not null references public.audiences(slug),
  primary key (recipe_id, audience)
);
create index recipe_audiences_aud_idx on public.recipe_audiences(audience);

create table public.recipe_diet_tags (  -- curated tags only (derived ones are computed)
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  tag text not null references public.dietary_tags(slug),
  primary key (recipe_id, tag)
);
create index recipe_diet_tags_tag_idx on public.recipe_diet_tags(tag);

create table public.recipe_allergens (  -- extra warnings beyond ingredient-derived ones (e.g. cross-contact)
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  allergen text not null references public.allergens(slug),
  level text not null default 'may_contain' check (level in ('contains','may_contain')),
  note text,
  primary key (recipe_id, allergen)
);
create index recipe_allergens_allergen_idx on public.recipe_allergens(allergen);

create table public.recipe_methods (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  method text not null references public.cooking_methods(slug),
  primary key (recipe_id, method)
);
create index recipe_methods_method_idx on public.recipe_methods(method);

create table public.recipe_equipment (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  equipment text not null references public.equipment(slug),
  primary key (recipe_id, equipment)
);
create index recipe_equipment_eq_idx on public.recipe_equipment(equipment);

create table public.recipe_steps (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  position int not null,
  instruction text not null,
  timer_minutes int check (timer_minutes > 0),
  primary key (recipe_id, position)
);

create table public.recipe_nutrition (  -- per serving
  recipe_id bigint primary key references public.recipes(id) on delete cascade,
  calories int check (calories >= 0),
  protein_g numeric(5,1), carbs_g numeric(5,1), fat_g numeric(5,1), fiber_g numeric(5,1),
  sugar_g numeric(5,1), sodium_mg int,
  is_estimate boolean not null default true,
  basis text not null default 'Estimated per serving from typical USDA FoodData Central values; not lab-tested.'
);

create table public.recipe_infant_safety (
  recipe_id bigint primary key references public.recipes(id) on delete cascade,
  min_age_months int not null check (min_age_months between 6 and 24),
  texture text not null check (texture in ('puree','mashed','soft','lumpy','finger_food')),
  choking_notes text not null,
  allergen_notes text,
  added_salt boolean not null default false,
  added_sugar boolean not null default false,
  excluded_foods text[] not null default '{}',
  prep_storage text not null,
  reviewed_against text not null,
  reviewed_on date not null default current_date,
  constraint no_added_salt_under_12m check (min_age_months >= 12 or not added_salt),
  constraint no_added_sugar_under_24m check (min_age_months >= 24 or not added_sugar)
);

-- Backfill steps and audiences for existing recipes
insert into public.recipe_steps(recipe_id, position, instruction)
  select r.id, s.ord, s.txt from public.recipes r, unnest(r.steps) with ordinality s(txt, ord);
insert into public.recipe_audiences(recipe_id, audience)
  select r.id, m.slug from public.recipes r
  cross join unnest(r.audiences) a(aud)
  join (values ('adults','adult_18_64'),('kids','child_6_12'),('toddlers','toddler_12_24')) m(aud, slug) on m.aud = a.aud
  on conflict do nothing;

-- =====================================================================
-- 5. Triggers: keep legacy columns in sync, guard the public catalog
-- =====================================================================
create or replace function private.recipes_before_write()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.prep_minutes is null and new.cook_minutes is null then
    new.prep_minutes := 0;
    new.cook_minutes := coalesce(new.minutes, 0);
  end if;
  new.prep_minutes := coalesce(new.prep_minutes, 0);
  new.cook_minutes := coalesce(new.cook_minutes, 0);
  new.minutes := new.prep_minutes + new.cook_minutes + new.rest_minutes;
  if new.source_id is null then
    new.source_id := case new.source when 'catalog' then null when 'ai' then 'ai-generated' else 'household' end;
  end if;
  -- Public catalog recipes must come from a source we are allowed to republish
  if new.household_id is null and not exists (
       select 1 from public.recipe_sources s where s.id = new.source_id and s.can_republish) then
    raise exception 'Catalog recipe "%" needs a source that allows republishing (got %)', new.title, coalesce(new.source_id, 'none');
  end if;
  return new;
end $$;

create trigger recipes_before_write before insert or update on public.recipes
  for each row execute function private.recipes_before_write();

-- =====================================================================
-- 6. Visibility helper + RLS
-- =====================================================================
create or replace function private.can_see_recipe(rid bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.recipes r where r.id = rid
                 and (r.household_id is null or private.is_member(r.household_id)));
$$;
grant execute on function private.can_see_recipe(bigint) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['meal_categories','audiences','dietary_tags','allergens','cuisines','cooking_methods',
                           'equipment','recipe_sources','ingredient_allergens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "readable" on public.%I for select to authenticated using (true)', t);
  end loop;
  foreach t in array array['recipe_meal_categories','recipe_audiences','recipe_diet_tags','recipe_allergens',
                           'recipe_methods','recipe_equipment','recipe_steps','recipe_nutrition','recipe_infant_safety'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read visible recipes" on public.%I for select to authenticated using ((select private.can_see_recipe(recipe_id)))', t);
  end loop;
end $$;

-- =====================================================================
-- 7. recipe_library view: one row per recipe with every derived fact
-- =====================================================================
create or replace view public.recipe_library with (security_invoker = true) as
with ing as (
  select ri.recipe_id,
    (count(*) filter (where not i.staple and not ri.optional))::int as ingredient_count,
    coalesce(bool_or(i.animal_product in ('meat','poultry','pork')), false) as has_meat,
    coalesce(bool_or(i.animal_product = 'pork'), false) as has_pork,
    coalesce(bool_or(i.animal_product in ('fish','shellfish','gelatin')), false) as has_seafood_or_gelatin,
    coalesce(bool_or(i.animal_product = 'shellfish'), false) as has_shellfish,
    coalesce(bool_or(i.animal_product in ('dairy','egg','honey')), false) as has_other_animal,
    coalesce(bool_or(i.animal_product = 'dairy'), false) as has_dairy,
    coalesce(bool_or(i.added_sugar), false) as has_added_sugar,
    coalesce(bool_or(i.alcohol), false) as has_alcohol,
    bool_and(i.reviewed) as reviewed,
    max(i.infant_min_months) as ingredient_infant_min,
    array_agg(i.name order by i.name) filter (where i.infant_min_months is not null) as infant_flagged
  from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
  group by ri.recipe_id
), alg as (
  select recipe_id, allergen, min(level) as level   -- 'contains' sorts before 'may_contain'
  from (
    select ri.recipe_id, ia.allergen, ia.level from public.recipe_ingredients ri
    join public.ingredient_allergens ia on ia.ingredient_id = ri.ingredient_id
    union all
    select recipe_id, allergen, level from public.recipe_allergens
  ) x group by recipe_id, allergen
), alg_agg as (
  select recipe_id,
    coalesce(array_agg(allergen order by allergen) filter (where level = 'contains'), '{}') as contains,
    coalesce(array_agg(allergen order by allergen) filter (where level = 'may_contain'), '{}') as may_contain
  from alg group by recipe_id
), base as (
  select r.*, i.ingredient_count, i.reviewed, i.ingredient_infant_min, i.infant_flagged,
    coalesce(a.contains, '{}') as allergens, coalesce(a.may_contain, '{}') as may_contain,
    n.calories, n.protein_g, n.carbs_g, n.fat_g, n.fiber_g, n.sugar_g, n.sodium_mg, n.is_estimate as nutrition_is_estimate,
    -- "may contain" fish/shellfish (e.g. curry paste) or milk/egg also rules a recipe out
    coalesce(i.reviewed, false) and not i.has_meat and not i.has_seafood_or_gelatin
      and not (array['fish','shellfish'] && (coalesce(a.contains, '{}') || coalesce(a.may_contain, '{}'))) as is_veg,
    coalesce(i.reviewed, false) and not i.has_meat and not i.has_seafood_or_gelatin and not i.has_other_animal
      and not (array['fish','shellfish','milk','egg'] && (coalesce(a.contains, '{}') || coalesce(a.may_contain, '{}'))) as is_vegan,
    i.has_meat, i.has_pork, i.has_shellfish, i.has_dairy, i.has_added_sugar, i.has_alcohol,
    s.name as source_name, s.license, s.license_url, s.attribution_required,
    inf.recipe_id is not null as has_infant_safety,
    inf.min_age_months as infant_min_age_months,
    case when inf.recipe_id is null then null else jsonb_build_object(
      'min_age_months', inf.min_age_months, 'texture', inf.texture, 'choking_notes', inf.choking_notes,
      'allergen_notes', inf.allergen_notes, 'added_salt', inf.added_salt, 'added_sugar', inf.added_sugar,
      'excluded_foods', inf.excluded_foods, 'prep_storage', inf.prep_storage,
      'reviewed_against', inf.reviewed_against, 'reviewed_on', inf.reviewed_on) end as infant_safety
  from public.recipes r
  left join ing i on i.recipe_id = r.id
  left join alg_agg a on a.recipe_id = r.id
  left join public.recipe_nutrition n on n.recipe_id = r.id
  left join public.recipe_sources s on s.id = r.source_id
  left join public.recipe_infant_safety inf on inf.recipe_id = r.id
)
select
  b.id, b.title, b.description, b.emoji, b.meal_type, b.audiences, b.household_id, b.source, b.servings,
  b.prep_minutes, b.cook_minutes, b.rest_minutes, coalesce(b.active_minutes, b.prep_minutes) as active_minutes,
  b.minutes as total_minutes, b.overnight,
  case when b.overnight then 'overnight'
       when b.minutes <= 10 then 'under_10' when b.minutes <= 20 then '10_20'
       when b.minutes <= 30 then '20_30' when b.minutes <= 45 then '30_45'
       when b.minutes <= 60 then '45_60' when b.minutes <= 120 then '1_2h' else 'over_2h' end as time_bucket,
  b.skill_level, b.cuisine, b.cost_per_serving, b.cost_tier,
  b.freezer_friendly, b.make_ahead, b.keeps_days, b.storage_notes, b.seasons, b.occasions,
  coalesce(b.ingredient_count, 0) as ingredient_count,
  coalesce((select array_agg(c.category order by mc.sort) from public.recipe_meal_categories c
            join public.meal_categories mc on mc.slug = c.category where c.recipe_id = b.id), '{}') as categories,
  coalesce((select array_agg(x.audience order by au.sort) from public.recipe_audiences x
            join public.audiences au on au.slug = x.audience where x.recipe_id = b.id), '{}') as life_stages,
  coalesce((select array_agg(m.method order by cm.sort) from public.recipe_methods m
            join public.cooking_methods cm on cm.slug = m.method where m.recipe_id = b.id), '{}') as methods,
  coalesce((select array_agg(e.equipment order by eq.sort) from public.recipe_equipment e
            join public.equipment eq on eq.slug = e.equipment where e.recipe_id = b.id), '{}') as equipment,
  not exists (select 1 from public.recipe_equipment e join public.equipment eq on eq.slug = e.equipment
              where e.recipe_id = b.id and not eq.is_basic) as basic_equipment_only,
  b.allergens, b.may_contain, coalesce(b.reviewed, false) as allergen_data_complete,
  (select coalesce(array_agg(distinct t order by t), '{}') from unnest(
    array_remove(array[
      case when b.is_veg then 'vegetarian' end,
      case when b.is_veg then 'meat_free' end,
      case when b.is_vegan then 'vegan' end,
      case when b.is_vegan then 'plant_based' end,
      case when coalesce(b.reviewed, false) and not b.has_meat then 'pescatarian' end,
      case when coalesce(b.reviewed, false) and not ('milk' = any(b.allergens || b.may_contain)) then 'dairy_free' end,
      case when coalesce(b.reviewed, false) and not ('milk' = any(b.allergens || b.may_contain)) then 'lactose_free' end,
      case when coalesce(b.reviewed, false) and not (array['wheat','gluten'] && (b.allergens || b.may_contain)) then 'gluten_free' end,
      case when coalesce(b.reviewed, false) and not b.has_pork and not b.has_alcohol then 'halal_friendly' end,
      case when coalesce(b.reviewed, false) and not b.has_pork and not b.has_shellfish
                and not ('shellfish' = any(b.allergens || b.may_contain)) and not (b.has_meat and b.has_dairy) then 'kosher_style' end,
      case when coalesce(b.reviewed, false) and not b.has_added_sugar then 'no_added_sugar' end,
      case when b.protein_g >= 20 then 'high_protein' end,
      case when b.fiber_g >= 6 then 'high_fiber' end,
      case when b.sodium_mg <= 140 then 'low_sodium' end,
      case when b.carbs_g <= 20 then 'low_carb' end,
      case when b.carbs_g - coalesce(b.fiber_g, 0) <= 10 then 'keto' end
    ]::text[], null)
    || coalesce((select array_agg(d.tag) from public.recipe_diet_tags d where d.recipe_id = b.id), '{}')
  ) t) as diet_tags,
  b.calories, b.protein_g, b.carbs_g, b.fat_g, b.fiber_g, b.sugar_g, b.sodium_mg, b.nutrition_is_estimate,
  b.has_infant_safety, b.infant_min_age_months,
  b.has_infant_safety and coalesce(b.ingredient_infant_min, 0) <= b.infant_min_age_months as infant_ok,
  b.infant_safety,
  b.allergy_note,
  b.source_id, b.source_name, b.license, b.license_url, b.attribution_required,
  b.source_url, b.source_author, b.collected_on, b.modified_from_source, b.attribution
from base b;

grant select on public.recipe_library to authenticated;

-- =====================================================================
-- 8. Data-quality checks (run after every seed / import)
-- =====================================================================
create or replace function private.library_issues()
returns table (recipe_id bigint, title text, issue text)
language sql stable set search_path = ''
as $$
  select l.id, l.title, 'no meal category' from public.recipe_library l
    where l.household_id is null and cardinality(l.categories) = 0
  union all
  select l.id, l.title, 'no life stage audience' from public.recipe_library l
    where l.household_id is null and not exists (
      select 1 from public.recipe_audiences a join public.audiences au on au.slug = a.audience
      where a.recipe_id = l.id and au.kind = 'life_stage')
  union all
  select l.id, l.title, 'missing nutrition, cuisine, method or cost' from public.recipe_library l
    where l.household_id is null and (l.calories is null or l.cuisine is null or cardinality(l.methods) = 0 or l.cost_per_serving is null)
  union all
  select l.id, l.title, 'ingredient attributes not reviewed' from public.recipe_library l
    where l.household_id is null and not l.allergen_data_complete
  union all
  select l.id, l.title, 'tagged for infants without an infant safety record' from public.recipe_library l
    where not l.has_infant_safety and exists (
      select 1 from public.recipe_audiences a where a.recipe_id = l.id and a.audience in ('infant_6_8','infant_9_11'))
  union all
  select l.id, l.title, 'infant safety record but no infant audience' from public.recipe_library l
    where l.has_infant_safety and not exists (
      select 1 from public.recipe_audiences a where a.recipe_id = l.id and a.audience in ('infant_6_8','infant_9_11','toddler_12_24'))
  union all
  select l.id, l.title, 'infant recipe uses an ingredient not suitable at its minimum age' from public.recipe_library l
    where l.has_infant_safety and not l.infant_ok
  union all
  select l.id, l.title, 'infant 6-8 months tag but minimum age is above 8 months' from public.recipe_library l
    where exists (select 1 from public.recipe_audiences a where a.recipe_id = l.id and a.audience = 'infant_6_8')
      and l.infant_min_age_months > 8
  union all
  select d.recipe_id, r.title, 'curated diet tag "' || d.tag || '" is a derived tag' from public.recipe_diet_tags d
    join public.dietary_tags t on t.slug = d.tag join public.recipes r on r.id = d.recipe_id where t.derived;
$$;

-- =====================================================================
-- 9. Upsert a catalog recipe from JSON (used by the seed and future imports)
-- =====================================================================
create or replace function private.upsert_catalog_recipe(p jsonb)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  rid bigint; ing jsonb; iid bigint; pos int := 0; stages text[]; legacy text[]; slot text;
begin
  stages := array(select jsonb_array_elements_text(p->'audiences'));
  legacy := array(
    select a.plan_audience from public.audiences a
    where a.slug = any(stages) and a.plan_audience is not null and a.slug <> 'infant_0_5'
    group by a.plan_audience
    order by min(a.sort) desc);  -- adults first, as before
  slot := coalesce(p->>'slot', (
    select m.plan_slot from public.meal_categories m
    where m.slug in (select jsonb_array_elements_text(p->'categories')) and m.plan_slot is not null
    order by m.is_primary desc, m.sort limit 1), 'dinner');

  select id into rid from public.recipes where household_id is null and lower(title) = lower(p->>'title');

  if rid is null then
    insert into public.recipes(title, source, household_id, meal_type, source_id)
      values (p->>'title', 'catalog', null, slot, coalesce(p->>'source_id', 'tote-and-table-original'))
      returning id into rid;
  end if;

  update public.recipes set
    description = p->>'description',
    emoji = coalesce(p->>'emoji', emoji),
    meal_type = slot,
    audiences = case when cardinality(legacy) > 0 then legacy else '{adults}' end,
    servings = (p->>'servings')::int,
    prep_minutes = (p->>'prep')::int,
    cook_minutes = (p->>'cook')::int,
    rest_minutes = coalesce((p->>'rest')::int, 0),
    active_minutes = (p->>'active')::int,
    overnight = coalesce((p->>'overnight')::boolean, false),
    skill_level = p->>'skill',
    cuisine = p->>'cuisine',
    cost_per_serving = (p->>'cost')::numeric,
    freezer_friendly = coalesce((p->>'freezer')::boolean, false),
    make_ahead = coalesce((p->>'make_ahead')::boolean, false),
    keeps_days = (p->>'keeps_days')::int,
    storage_notes = p->>'storage',
    seasons = coalesce(array(select jsonb_array_elements_text(p->'seasons')), '{}'),
    occasions = coalesce(array(select jsonb_array_elements_text(p->'occasions')), '{}'),
    allergy_note = p->>'allergy_note',
    steps = array(select jsonb_array_elements_text(p->'steps')),
    source_id = coalesce(p->>'source_id', 'tote-and-table-original'),
    source_url = p->>'source_url',
    source_author = p->>'source_author',
    collected_on = coalesce((p->>'collected_on')::date, current_date),
    modified_from_source = coalesce((p->>'modified')::boolean, false),
    attribution = p->>'attribution'
  where id = rid;

  delete from public.recipe_ingredients where recipe_id = rid;
  for ing in select * from jsonb_array_elements(p->'ingredients') loop
    pos := pos + 1;
    select id into iid from public.ingredients where name = ing->>0;
    if iid is null then raise exception 'Recipe "%": unknown ingredient "%"', p->>'title', ing->>0; end if;
    insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity, note, optional, position)
      values (rid, iid, nullif(ing->>1, ''), nullif(ing->>2, ''), coalesce((ing->>3)::boolean, false), pos);
  end loop;

  delete from public.recipe_steps where recipe_id = rid;
  insert into public.recipe_steps(recipe_id, position, instruction)
    select rid, s.ord, s.txt from jsonb_array_elements_text(p->'steps') with ordinality s(txt, ord);

  delete from public.recipe_meal_categories where recipe_id = rid;
  insert into public.recipe_meal_categories select rid, jsonb_array_elements_text(p->'categories');
  delete from public.recipe_audiences where recipe_id = rid;
  insert into public.recipe_audiences select rid, unnest(stages);
  delete from public.recipe_diet_tags where recipe_id = rid;
  insert into public.recipe_diet_tags select rid, jsonb_array_elements_text(coalesce(p->'diets', '[]'));
  delete from public.recipe_methods where recipe_id = rid;
  insert into public.recipe_methods select rid, jsonb_array_elements_text(p->'methods');
  delete from public.recipe_equipment where recipe_id = rid;
  insert into public.recipe_equipment select rid, jsonb_array_elements_text(coalesce(p->'equipment', '[]'));
  delete from public.recipe_allergens where recipe_id = rid;
  insert into public.recipe_allergens(recipe_id, allergen, level, note)
    select rid, a->>0, coalesce(a->>1, 'may_contain'), a->>2 from jsonb_array_elements(coalesce(p->'extra_allergens', '[]')) a;

  delete from public.recipe_nutrition where recipe_id = rid;
  if p ? 'nutrition' then
    insert into public.recipe_nutrition(recipe_id, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg)
      values (rid, (p->'nutrition'->>0)::int, (p->'nutrition'->>1)::numeric, (p->'nutrition'->>2)::numeric,
              (p->'nutrition'->>3)::numeric, (p->'nutrition'->>4)::numeric, (p->'nutrition'->>5)::numeric,
              (p->'nutrition'->>6)::int);
  end if;

  delete from public.recipe_infant_safety where recipe_id = rid;
  if p ? 'infant' then
    insert into public.recipe_infant_safety(recipe_id, min_age_months, texture, choking_notes, allergen_notes,
        added_salt, added_sugar, excluded_foods, prep_storage, reviewed_against)
      values (rid, (p->'infant'->>'min_age')::int, p->'infant'->>'texture', p->'infant'->>'choking',
              p->'infant'->>'allergens', false, false,
              coalesce(array(select jsonb_array_elements_text(p->'infant'->'exclude')), '{}'),
              p->'infant'->>'storage', p->'infant'->>'reviewed_against');
  end if;
  return rid;
end $$;
revoke execute on function private.upsert_catalog_recipe(jsonb) from public, anon, authenticated;

-- =====================================================================
-- 10. recipe_matches: pantry ranking + the library filters
-- =====================================================================
drop function if exists public.recipe_matches(uuid, text, text);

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
    select p.ingredient_id, min(p.expires_on) as exp
    from public.pantry_items p
    where p.household_id = p_household and (p.expires_on is null or p.expires_on >= current_date)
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
      coalesce(array_agg(i.name order by h.exp) filter (where h.exp is not null and h.exp <= current_date + 3), '{}') as uses_expiring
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

-- =====================================================================
-- 11. save_recipe: also fill the new tables for AI / household recipes
-- =====================================================================
create or replace function public.save_recipe(p_household uuid, p_recipe jsonb, p_source text default 'ai')
returns bigint language plpgsql security definer set search_path = ''
as $$
declare rid bigint; ing jsonb; iid bigint; pos int := 0;
begin
  perform private.assert_member(p_household);
  if p_source not in ('ai','user') then raise exception 'Invalid source'; end if;
  insert into public.recipes(title, description, meal_type, audiences, minutes, prep_minutes, cook_minutes, servings,
                             emoji, steps, household_id, source, source_id, skill_level, cuisine)
  values (
    p_recipe->>'title', p_recipe->>'description',
    coalesce(nullif(p_recipe->>'meal_type', ''), 'dinner'),
    coalesce(array(select a from jsonb_array_elements_text(p_recipe->'audiences') a
                   where a in ('adults','kids','toddlers','infants')), '{adults}'),
    coalesce((p_recipe->>'minutes')::int, 20),
    (p_recipe->>'prep_minutes')::int, (p_recipe->>'cook_minutes')::int,
    coalesce((p_recipe->>'servings')::int, 2),
    coalesce(nullif(p_recipe->>'emoji', ''), '✨'),
    coalesce(array(select jsonb_array_elements_text(p_recipe->'steps')), '{}'),
    p_household, p_source,
    case p_source when 'ai' then 'ai-generated' else 'household' end,
    case when p_recipe->>'skill_level' in ('beginner','easy','intermediate','advanced') then p_recipe->>'skill_level' else 'easy' end,
    (select c.slug from public.cuisines c where c.slug = p_recipe->>'cuisine')
  ) returning id into rid;

  for ing in select * from jsonb_array_elements(coalesce(p_recipe->'ingredients', '[]'::jsonb)) loop
    pos := pos + 1;
    iid := public.ensure_ingredient(ing->>'name');
    insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity, position)
      values (rid, iid, ing->>'quantity', pos) on conflict do nothing;
  end loop;

  insert into public.recipe_steps(recipe_id, position, instruction)
    select rid, s.ord, s.txt from jsonb_array_elements_text(coalesce(p_recipe->'steps', '[]')) with ordinality s(txt, ord);
  -- infants deliberately not mapped: infant recipes need a reviewed safety record
  insert into public.recipe_audiences(recipe_id, audience)
    select rid, m.slug from unnest((select r.audiences from public.recipes r where r.id = rid)) a(aud)
    join (values ('adults','adult_18_64'),('kids','child_6_12'),('toddlers','toddler_12_24')) m(aud, slug) on m.aud = a.aud;
  insert into public.recipe_meal_categories(recipe_id, category)
    select rid, meal_type from public.recipes where id = rid;
  return rid;
end $$;

-- Existing recipes get a category matching their plan slot
insert into public.recipe_meal_categories(recipe_id, category)
  select id, meal_type from public.recipes on conflict do nothing;

revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema private from anon, public;
grant execute on function private.is_member(uuid) to authenticated;
grant execute on function private.can_see_recipe(bigint) to authenticated;
