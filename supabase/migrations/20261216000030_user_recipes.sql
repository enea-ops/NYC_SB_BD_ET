-- User recipes: write your own recipes in the library's structure, keep them in your household,
-- share them with your community, or submit them to the main catalog.
--
-- How the catalog stays clean:
--   * The public catalog is every recipe with household_id null. Nobody can insert or update
--     public.recipes or its detail tables directly (no insert/update policies); every write goes
--     through a security definer function below.
--   * A user's recipe always lives in their household (household_id set), so only that household
--     can read it. Submitting freezes a snapshot in recipe_submissions.
--   * Only an app admin (private.app_admins) can approve a submission. Approval writes a separate
--     catalog copy from the reviewed snapshot, credited to the author, under the 'community' source.
--     Edits the author makes afterwards stay in their household copy until they submit again.
--   * Infant recipes need the same safety record as the seeded infant recipes, and the admin must
--     record what guidance they checked it against before it can be approved.

-- ---------------------------------------------------------------------
-- 1. App admins
-- ---------------------------------------------------------------------
create table private.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now(),
  note text
);
comment on table private.app_admins is
  'People who review catalog submissions. Add one in the SQL editor: insert into private.app_admins(user_id) values (''<auth user id>'').';
revoke all on private.app_admins from public, anon, authenticated;

create or replace function private.is_app_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_permanent_user()
     and exists (select 1 from private.app_admins a where a.user_id = (select auth.uid()));
$$;

create or replace function public.am_i_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select private.is_app_admin(); $$;

-- ---------------------------------------------------------------------
-- 2. Recipe columns and the community source
-- ---------------------------------------------------------------------
alter table public.recipes
  add column author_id uuid references auth.users(id) on delete set null,
  add column updated_at timestamptz not null default now();
create index recipes_author_idx on public.recipes(author_id) where author_id is not null;

insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes)
values ('community', 'Tote & Table community', 'Tote & Table members', null,
  'Contributed by a member, who keeps ownership and gave Tote & Table a non-exclusive license to publish it in the app',
  null, true, true, false,
  'Each recipe was submitted by its author with the contributor agreement (see recipe_submissions) and approved by an app admin.')
on conflict (id) do nothing;

-- Notification types for the review flow
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'follow','follow_request','follow_accepted','like','invite','rsvp','dish_claimed','event_message','event_updated',
  'recipe_submitted','recipe_approved','recipe_rejected'));

-- ---------------------------------------------------------------------
-- 3. Submissions
-- ---------------------------------------------------------------------
create table public.recipe_submissions (
  id bigint generated always as identity primary key,
  recipe_id bigint references public.recipes(id) on delete set null,          -- the author's household copy
  household_id uuid references public.households(id) on delete set null,
  submitted_by uuid references auth.users(id) on delete set null,
  title text not null,
  snapshot jsonb not null check (pg_column_size(snapshot) <= 64000),          -- exactly what the admin reviews
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  credit_name text not null check (char_length(btrim(credit_name)) between 1 and 60),
  original_work boolean not null check (original_work),                        -- "this is my own recipe"
  license_granted boolean not null check (license_granted),                    -- contributor agreement accepted
  consent_version text not null,
  consent_text text not null,
  consented_at timestamptz not null default now(),
  review_note text check (char_length(review_note) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  catalog_recipe_id bigint references public.recipes(id) on delete set null,  -- set on approval
  created_at timestamptz not null default now()
);
create unique index recipe_submissions_one_pending on public.recipe_submissions(recipe_id) where status = 'pending';
create index recipe_submissions_status_idx on public.recipe_submissions(status, created_at);
create index recipe_submissions_submitter_idx on public.recipe_submissions(submitted_by);
create index recipe_submissions_household_idx on public.recipe_submissions(household_id);
create index recipe_submissions_catalog_idx on public.recipe_submissions(catalog_recipe_id);
create index recipe_submissions_reviewer_idx on public.recipe_submissions(reviewed_by);
alter table public.recipe_submissions enable row level security;
-- Read only: written through submit_recipe / withdraw_submission / review_submission.
create policy "submitter or admin reads" on public.recipe_submissions for select to authenticated
  using (submitted_by = (select auth.uid()) or (select private.is_app_admin()));
create policy "no guest accounts" on public.recipe_submissions as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

-- ---------------------------------------------------------------------
-- 4. Reading a recipe in the editor's shape
-- ---------------------------------------------------------------------
create or replace function private.recipe_payload(rid bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'title', r.title, 'description', r.description, 'meal_type', r.meal_type, 'servings', r.servings,
    'prep', r.prep_minutes, 'cook', r.cook_minutes, 'rest', r.rest_minutes, 'active', r.active_minutes,
    'overnight', r.overnight, 'skill', r.skill_level, 'cuisine', r.cuisine, 'cost', r.cost_per_serving,
    'freezer', r.freezer_friendly, 'make_ahead', r.make_ahead, 'keeps_days', r.keeps_days, 'storage', r.storage_notes,
    'allergy_note', r.allergy_note,
    'categories', coalesce((select jsonb_agg(c.category order by c.category) from public.recipe_meal_categories c where c.recipe_id = r.id), '[]'),
    'stages', coalesce((select jsonb_agg(a.audience order by a.audience) from public.recipe_audiences a where a.recipe_id = r.id), '[]'),
    'diets', coalesce((select jsonb_agg(d.tag order by d.tag) from public.recipe_diet_tags d where d.recipe_id = r.id), '[]'),
    'methods', coalesce((select jsonb_agg(m.method order by m.method) from public.recipe_methods m where m.recipe_id = r.id), '[]'),
    'equipment', coalesce((select jsonb_agg(e.equipment order by e.equipment) from public.recipe_equipment e where e.recipe_id = r.id), '[]'),
    'extra_allergens', coalesce((select jsonb_agg(jsonb_build_object('allergen', x.allergen, 'level', x.level, 'note', x.note) order by x.allergen)
                                 from public.recipe_allergens x where x.recipe_id = r.id), '[]'),
    'ingredients', coalesce((select jsonb_agg(jsonb_build_object('ingredient_id', i.id, 'name', i.name, 'quantity', ri.quantity,
                                                                 'note', ri.note, 'optional', ri.optional) order by ri.position, i.name)
                             from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
                             where ri.recipe_id = r.id), '[]'),
    'steps', coalesce((select jsonb_agg(jsonb_build_object('text', s.instruction, 'timer', s.timer_minutes) order by s.position)
                       from public.recipe_steps s where s.recipe_id = r.id), '[]'),
    'nutrition', (select jsonb_build_object('calories', n.calories, 'protein_g', n.protein_g, 'carbs_g', n.carbs_g, 'fat_g', n.fat_g,
                                            'fiber_g', n.fiber_g, 'sugar_g', n.sugar_g, 'sodium_mg', n.sodium_mg)
                  from public.recipe_nutrition n where n.recipe_id = r.id),
    'infant', (select jsonb_build_object('min_age', f.min_age_months, 'texture', f.texture, 'choking', f.choking_notes,
                                         'allergens', f.allergen_notes, 'storage', f.prep_storage, 'exclude', to_jsonb(f.excluded_foods))
               from public.recipe_infant_safety f where f.recipe_id = r.id))
  from public.recipes r where r.id = rid;
$$;

-- ---------------------------------------------------------------------
-- 5. Writing a recipe (household copy or approved catalog copy)
-- ---------------------------------------------------------------------
create or replace function private.jtext(j jsonb, k text, maxlen int)
returns text language sql immutable set search_path = ''
as $$ select nullif(left(btrim(j->>k), maxlen), ''); $$;

create or replace function private.jint(j jsonb, k text, lo int, hi int, label text)
returns int language plpgsql immutable set search_path = ''
as $$
declare v int;
begin
  if j->>k is null or btrim(j->>k) = '' then return null; end if;
  v := round((j->>k)::numeric);
  if v < lo or v > hi then raise exception '% must be between % and %', label, lo, hi; end if;
  return v;
exception when invalid_text_representation then
  raise exception '% must be a number', label;
end $$;

create or replace function private.jnum(j jsonb, k text, lo numeric, hi numeric, label text)
returns numeric language plpgsql immutable set search_path = ''
as $$
declare v numeric;
begin
  if j->>k is null or btrim(j->>k) = '' then return null; end if;
  v := (j->>k)::numeric;
  if v < lo or v > hi then raise exception '% must be between % and %', label, lo, hi; end if;
  return round(v, 1);
exception when invalid_text_representation then
  raise exception '% must be a number', label;
end $$;

create or replace function private.step_text(j jsonb)
returns text language sql immutable set search_path = ''
as $$ select case jsonb_typeof(j) when 'string' then j #>> '{}' when 'object' then j->>'text' end; $$;

-- p_catalog = false: household copy; names not in the catalog become the household's own items.
-- p_catalog = true: approved catalog copy; every ingredient must already be a shared catalog item.
create or replace function private.write_recipe(rid bigint, p jsonb, p_catalog boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  hid uuid;
  stages text[];
  legacy text[];
  infant_stages text[];
  ing jsonb;
  iid bigint;
  pos int := 0;
  n_ings int;
  n_steps int;
  steps_arr text[];
  inf jsonb := nullif(p->'infant', 'null'::jsonb);
  inf_min int;
  inf_tex text;
  bad text;
  v_title text := private.jtext(p, 'title', 120);
  nut jsonb := nullif(p->'nutrition', 'null'::jsonb);
begin
  select household_id into hid from public.recipes where id = rid;

  -- Basic shape
  if v_title is null then raise exception 'Give your recipe a name'; end if;
  if coalesce(p->>'meal_type', '') not in ('breakfast','lunch','dinner','snack') then
    raise exception 'Pick breakfast, lunch, dinner or snack';
  end if;
  n_ings := jsonb_array_length(coalesce(p->'ingredients', '[]'));
  if n_ings = 0 then raise exception 'Add at least one ingredient'; end if;
  if n_ings > 60 then raise exception 'Keep it to 60 ingredients or fewer'; end if;
  steps_arr := array(select left(btrim(private.step_text(s.j)), 1000)
                     from jsonb_array_elements(coalesce(p->'steps', '[]')) with ordinality s(j, o)
                     where btrim(coalesce(private.step_text(s.j), '')) <> '' order by s.o);
  n_steps := cardinality(steps_arr);
  if n_steps = 0 then raise exception 'Add at least one step'; end if;
  if n_steps > 40 then raise exception 'Keep it to 40 steps or fewer'; end if;

  stages := coalesce(array(select distinct a.slug from jsonb_array_elements_text(coalesce(p->'stages', '[]')) s
                            join public.audiences a on a.slug = s), '{}');
  infant_stages := array(select unnest(stages) intersect select unnest(array['infant_6_8','infant_9_11']));
  if 'infant_0_5' = any(stages) then raise exception 'Babies under 6 months have breast milk or formula only, so recipes can''t be tagged for 0–5 months'; end if;
  legacy := coalesce(array(select distinct m.aud from unnest(stages) s join (values
      ('adult_18_64','adults'),('older_65','adults'),('preschool_2_5','kids'),('child_6_12','kids'),('teen_13_17','kids'),
      ('toddler_12_24','toddlers'),('infant_6_8','infants'),('infant_9_11','infants')) m(slug, aud) on m.slug = s), '{}');
  if cardinality(legacy) = 0 then legacy := '{adults}'; end if;

  -- Infant safety: same record and rules as the reviewed seed recipes
  if cardinality(infant_stages) > 0 and inf is null then
    raise exception 'Recipes for babies need the infant safety section: youngest age, texture, choking notes and storage';
  end if;
  if inf is not null then
    if cardinality(infant_stages) = 0 then
      raise exception 'You filled in infant safety notes: also tag the recipe for 6–8 or 9–11 months, or clear the notes';
    end if;
    inf_min := private.jint(inf, 'min_age', 6, 24, 'Youngest age (months)');
    inf_tex := inf->>'texture';
    if inf_min is null then raise exception 'Say the youngest age this is for (6 to 24 months)'; end if;
    if inf_tex is null or inf_tex not in ('puree','mashed','soft','lumpy','finger_food') then raise exception 'Pick a texture for babies'; end if;
    if private.jtext(inf, 'choking', 1000) is null then raise exception 'Add choking notes: how to cut or mash it for a baby'; end if;
    if private.jtext(inf, 'storage', 1000) is null then raise exception 'Add how to store it and how long it keeps'; end if;
    if 'infant_6_8' = any(infant_stages) and inf_min > 8 then
      raise exception 'Tagged for 6–8 months but the youngest age is % months', inf_min;
    end if;
    if not ('infant_6_8' = any(infant_stages)) and 'infant_9_11' = any(infant_stages) and inf_min > 11 then
      raise exception 'Tagged for 9–11 months but the youngest age is % months', inf_min;
    end if;
  end if;

  update public.recipes set
    title = v_title,
    description = private.jtext(p, 'description', 600),
    meal_type = p->>'meal_type',
    audiences = legacy,
    servings = coalesce(private.jint(p, 'servings', 1, 50, 'Servings'), 2),
    prep_minutes = coalesce(private.jint(p, 'prep', 0, 2880, 'Prep time'), 0),
    cook_minutes = coalesce(private.jint(p, 'cook', 0, 2880, 'Cook time'), 0),
    rest_minutes = coalesce(private.jint(p, 'rest', 0, 4320, 'Waiting time'), 0),
    active_minutes = private.jint(p, 'active', 0, 2880, 'Hands-on time'),
    overnight = coalesce((p->>'overnight')::boolean, false),
    skill_level = case when p->>'skill' in ('beginner','easy','intermediate','advanced') then p->>'skill' else 'easy' end,
    cuisine = (select c.slug from public.cuisines c where c.slug = p->>'cuisine'),
    cost_per_serving = private.jnum(p, 'cost', 0, 100, 'Cost per serving'),
    freezer_friendly = coalesce((p->>'freezer')::boolean, false),
    make_ahead = coalesce((p->>'make_ahead')::boolean, false),
    keeps_days = private.jint(p, 'keeps_days', 0, 30, 'Keeps for (days)'),
    storage_notes = private.jtext(p, 'storage', 600),
    allergy_note = private.jtext(p, 'allergy_note', 600),
    steps = steps_arr,
    updated_at = clock_timestamp()
  where id = rid;

  -- Ingredients
  delete from public.recipe_ingredients where recipe_id = rid;
  for ing in select * from jsonb_array_elements(p->'ingredients') loop
    iid := null;
    if ing ? 'ingredient_id' and ing->>'ingredient_id' is not null then
      -- reuse the id only if it is a catalog item, or (household copies) one of this household's items
      select i.id into iid from public.ingredients i
       where i.id = (ing->>'ingredient_id')::bigint
         and ((to_jsonb(i)->>'household_id') is null
              or (not p_catalog and (to_jsonb(i)->>'household_id')::uuid = hid));
    end if;
    if iid is null then
      if p_catalog then
        raise exception 'Ingredient "%" is not in the shared catalog yet. Add it to the catalog or ask the author to pick a catalog item', ing->>'name';
      end if;
      if coalesce(btrim(ing->>'name'), '') = '' then continue; end if;
      iid := public.ensure_ingredient(ing->>'name');
    end if;
    pos := pos + 1;
    insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity, note, optional, position)
      values (rid, iid, nullif(left(btrim(ing->>'quantity'), 40), ''), nullif(left(btrim(ing->>'note'), 120), ''),
              coalesce((ing->>'optional')::boolean, false), pos)
      on conflict (recipe_id, ingredient_id) do nothing;
  end loop;

  delete from public.recipe_steps where recipe_id = rid;
  insert into public.recipe_steps(recipe_id, position, instruction, timer_minutes)
    select rid, row_number() over (order by s.o), left(btrim(private.step_text(s.j)), 1000),
           case when jsonb_typeof(s.j) = 'object' and (s.j->>'timer') ~ '^\d{1,4}$' and (s.j->>'timer')::int between 1 and 2880
                then (s.j->>'timer')::int end
    from jsonb_array_elements(p->'steps') with ordinality s(j, o)
    where btrim(coalesce(private.step_text(s.j), '')) <> '';

  -- Tags. Categories always include the meal slot. Only hand-picked diet tags are stored;
  -- vegetarian, gluten-free and the rest are worked out from the ingredients.
  delete from public.recipe_meal_categories where recipe_id = rid;
  insert into public.recipe_meal_categories(recipe_id, category)
    select distinct rid, c.slug from public.meal_categories c
    where c.slug in (select jsonb_array_elements_text(coalesce(p->'categories', '[]'))) or c.slug = p->>'meal_type';
  delete from public.recipe_audiences where recipe_id = rid;
  insert into public.recipe_audiences(recipe_id, audience) select rid, unnest(stages);
  delete from public.recipe_diet_tags where recipe_id = rid;
  insert into public.recipe_diet_tags(recipe_id, tag)
    select distinct rid, d.slug from public.dietary_tags d
    where not d.derived and d.slug in (select jsonb_array_elements_text(coalesce(p->'diets', '[]')));
  delete from public.recipe_methods where recipe_id = rid;
  insert into public.recipe_methods(recipe_id, method)
    select distinct rid, m.slug from public.cooking_methods m where m.slug in (select jsonb_array_elements_text(coalesce(p->'methods', '[]')));
  delete from public.recipe_equipment where recipe_id = rid;
  insert into public.recipe_equipment(recipe_id, equipment)
    select distinct rid, e.slug from public.equipment e where e.slug in (select jsonb_array_elements_text(coalesce(p->'equipment', '[]')));
  delete from public.recipe_allergens where recipe_id = rid;
  insert into public.recipe_allergens(recipe_id, allergen, level, note)
    select distinct on (al.slug) rid, al.slug,
           case when x->>'level' = 'contains' then 'contains' else 'may_contain' end, nullif(left(btrim(x->>'note'), 200), '')
    from jsonb_array_elements(coalesce(p->'extra_allergens', '[]')) x join public.allergens al on al.slug = x->>'allergen';

  -- Nutrition per serving (author's estimate)
  delete from public.recipe_nutrition where recipe_id = rid;
  if nut is not null and exists (select 1 from jsonb_each_text(nut) e where coalesce(btrim(e.value), '') <> '') then
    insert into public.recipe_nutrition(recipe_id, calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg, is_estimate, basis)
    values (rid, private.jint(nut, 'calories', 0, 5000, 'Calories'),
            private.jnum(nut, 'protein_g', 0, 500, 'Protein'), private.jnum(nut, 'carbs_g', 0, 1000, 'Carbohydrates'),
            private.jnum(nut, 'fat_g', 0, 500, 'Fat'), private.jnum(nut, 'fiber_g', 0, 200, 'Fiber'),
            private.jnum(nut, 'sugar_g', 0, 500, 'Sugar'), private.jint(nut, 'sodium_mg', 0, 20000, 'Sodium'),
            true, 'Entered by the recipe author per serving; an estimate, not lab-tested.');
  end if;

  -- Infant safety record. Ingredients that are unsafe before a given age (honey, salt, whole nuts...)
  -- are checked against the youngest age, and so are added salt and sugar.
  delete from public.recipe_infant_safety where recipe_id = rid;
  if inf is not null then
    select string_agg(format('%s (from %s months)', i.name, i.infant_min_months), ', ' order by i.name) into bad
    from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
    where ri.recipe_id = rid and (i.infant_min_months > inf_min or (i.added_sugar and inf_min < 24));
    if bad is not null then
      raise exception 'Not suitable for babies of % months: %. Remove them or raise the youngest age', inf_min, bad;
    end if;
    insert into public.recipe_infant_safety(recipe_id, min_age_months, texture, choking_notes, allergen_notes,
        added_salt, added_sugar, excluded_foods, prep_storage, reviewed_against)
    values (rid, inf_min, inf_tex, private.jtext(inf, 'choking', 1000), private.jtext(inf, 'allergens', 1000),
            false, false,
            coalesce(array(select left(btrim(x), 60) from jsonb_array_elements_text(coalesce(inf->'exclude', '[]')) x where btrim(x) <> ''), '{}'),
            private.jtext(inf, 'storage', 1000),
            case when p_catalog then 'pending admin review' else 'Author''s notes; not reviewed by Tote & Table' end);
  end if;
end $$;

-- Create or edit one of your household's recipes. Returns the recipe id.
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
  return rid;
end $$;

-- A recipe your household can see, in the editor's shape (catalog recipes too, for "copy and edit").
create or replace function public.get_recipe_for_edit(p_id bigint)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_see_recipe(p_id) or not private.is_permanent_user() then
    raise exception 'Recipe not found';
  end if;
  return private.recipe_payload(p_id);
end $$;

-- Your household's recipes with their latest catalog submission.
create or replace function public.my_recipes(p_household uuid)
returns table (id bigint, title text, meal_type text, skill_level text, total_minutes int, overnight boolean,
               source text, author_is_me boolean, updated_at timestamptz,
               submission_id bigint, submission_status text, review_note text, submitted_at timestamptz,
               catalog_recipe_id bigint, edited_since_submission boolean)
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
         s.id is not null and r.updated_at > s.created_at
  from public.recipes r
  left join lateral (select x.* from public.recipe_submissions x where x.recipe_id = r.id
                     order by x.created_at desc limit 1) s on true
  where r.household_id = p_household
  order by r.updated_at desc;
end $$;

-- ---------------------------------------------------------------------
-- 6. Submitting to the catalog
-- ---------------------------------------------------------------------
create or replace function public.submit_recipe(p_recipe bigint, p_credit_name text, p_original boolean, p_license boolean,
                                                p_consent_version text, p_consent_text text)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare r public.recipes; snap jsonb; sid bigint; prev bigint; a record;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into r from public.recipes where id = p_recipe;
  if r.id is null or r.household_id is null or not private.is_member(r.household_id) then
    raise exception 'Pick one of your own recipes';
  end if;
  if r.source = 'ai' then
    raise exception 'AI chef recipes can''t go in the catalog. Write the recipe in your own words as a new recipe first';
  end if;
  if not coalesce(p_original, false) then
    raise exception 'Only recipes you wrote yourself (or your family''s) can go in the catalog';
  end if;
  if not coalesce(p_license, false) then raise exception 'Agree to the contributor terms to submit'; end if;
  if coalesce(btrim(p_credit_name), '') = '' then raise exception 'Say how you''d like to be credited'; end if;
  if coalesce(btrim(p_consent_text), '') = '' or coalesce(btrim(p_consent_version), '') = '' then
    raise exception 'Missing contributor terms';
  end if;
  if exists (select 1 from public.recipe_submissions where recipe_id = r.id and status = 'pending') then
    raise exception 'This recipe is already waiting for review';
  end if;
  -- Catalog recipes need a fuller record than a private one
  if r.description is null then raise exception 'Add a short description before submitting'; end if;
  if r.prep_minutes + r.cook_minutes + r.rest_minutes = 0 then raise exception 'Add prep and cook times before submitting'; end if;
  if not exists (select 1 from public.recipe_audiences where recipe_id = r.id) then
    raise exception 'Say who the recipe is for before submitting';
  end if;

  snap := private.recipe_payload(r.id);
  select max(catalog_recipe_id) into prev from public.recipe_submissions where recipe_id = r.id and status = 'approved';

  insert into public.recipe_submissions(recipe_id, household_id, submitted_by, title, snapshot, credit_name,
      original_work, license_granted, consent_version, consent_text, catalog_recipe_id)
  values (r.id, r.household_id, auth.uid(), r.title, snap, btrim(p_credit_name), true, true,
          left(btrim(p_consent_version), 40), left(p_consent_text, 4000), prev)
  returning id into sid;

  for a in select user_id from private.app_admins loop
    perform private.notify(a.user_id, auth.uid(), 'recipe_submitted', null, null, r.title);
  end loop;
  return sid;
end $$;

create or replace function public.withdraw_submission(p_id bigint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.recipe_submissions set status = 'withdrawn'
   where id = p_id and submitted_by = auth.uid() and status = 'pending' and private.is_permanent_user();
  if not found then raise exception 'Only your own pending submissions can be withdrawn'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 7. Admin review
-- ---------------------------------------------------------------------
create or replace function private.assert_admin()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_app_admin() then raise exception 'Only app admins can do that' using errcode = '42501'; end if;
end $$;

create or replace function public.review_queue(p_status text default 'pending')
returns table (id bigint, title text, status text, created_at timestamptz, credit_name text, submitter_handle text,
               snapshot jsonb, warnings text[], blockers text[], catalog_recipe_id bigint, review_note text,
               reviewed_at timestamptz, consent_version text)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.assert_admin();
  return query
  select s.id, s.title, s.status, s.created_at, s.credit_name, pr.handle, s.snapshot,
    array_remove(array[
      case when exists (select 1 from jsonb_array_elements(s.snapshot->'ingredients') j
                        join public.ingredients i on i.id = (j->>'ingredient_id')::bigint where not i.reviewed)
           then 'Some ingredients have unchecked allergen data, so this recipe won''t show under diet or "free from" filters until they''re reviewed' end,
      case when s.snapshot->'nutrition' is null or s.snapshot->'nutrition' = 'null'::jsonb then 'No nutrition entered' end,
      case when s.catalog_recipe_id is not null then 'Approving updates the recipe already in the catalog' end
    ], null),
    array_remove(array[
      (select 'Not in the shared catalog: ' || string_agg(j->>'name', ', ')
         from jsonb_array_elements(s.snapshot->'ingredients') j
         left join public.ingredients i on i.id = (j->>'ingredient_id')::bigint
        where i.id is null or (to_jsonb(i)->>'household_id') is not null),
      case when exists (select 1 from public.recipes c where c.household_id is null and lower(c.title) = lower(s.title)
                        and c.id is distinct from s.catalog_recipe_id)
           then 'A catalog recipe already has this name' end
    ], null),
    s.catalog_recipe_id, s.review_note, s.reviewed_at, s.consent_version
  from public.recipe_submissions s
  left join public.profiles pr on pr.user_id = s.submitted_by
  where p_status is null or s.status = p_status
  order by s.created_at;
end $$;

create or replace function public.review_submission(p_id bigint, p_approve boolean, p_note text default null,
                                                    p_reviewed_against text default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare s public.recipe_submissions; rid bigint;
begin
  perform private.assert_admin();
  select * into s from public.recipe_submissions where id = p_id for update;
  if s.id is null then raise exception 'Submission not found'; end if;
  if s.status <> 'pending' then raise exception 'This submission was already %', s.status; end if;

  if not coalesce(p_approve, false) then
    if coalesce(btrim(p_note), '') = '' then raise exception 'Tell the author why, so they can fix it'; end if;
    update public.recipe_submissions set status = 'rejected', review_note = left(btrim(p_note), 1000),
           reviewed_by = auth.uid(), reviewed_at = now() where id = p_id;
    perform private.notify(s.submitted_by, auth.uid(), 'recipe_rejected', null, null, s.title);
    return null;
  end if;

  if s.snapshot->'infant' is not null and s.snapshot->'infant' <> 'null'::jsonb and coalesce(btrim(p_reviewed_against), '') = '' then
    raise exception 'Infant recipe: say which guidance you checked it against (for example CDC and AAP infant feeding guidance)';
  end if;

  rid := (select c.id from public.recipes c where c.id = s.catalog_recipe_id and c.household_id is null);
  begin
    if rid is null then
      insert into public.recipes(title, meal_type, household_id, source, source_id, author_id)
      values (s.snapshot->>'title', s.snapshot->>'meal_type', null, 'catalog', 'community', s.submitted_by)
      returning id into rid;
    end if;
    perform private.write_recipe(rid, s.snapshot, true);
  exception when unique_violation then
    raise exception 'A catalog recipe is already called "%". Ask the author to rename it', s.snapshot->>'title';
  end;

  update public.recipes set
    source = 'catalog', source_id = 'community', source_author = s.credit_name,
    attribution = 'Recipe by ' || s.credit_name || ', shared with the Tote & Table community',
    collected_on = current_date, modified_from_source = false
  where id = rid;
  update public.recipe_infant_safety set reviewed_against = left(btrim(p_reviewed_against), 300), reviewed_on = current_date
   where recipe_id = rid;

  update public.recipe_submissions set status = 'approved', review_note = nullif(left(btrim(p_note), 1000), ''),
         reviewed_by = auth.uid(), reviewed_at = now(), catalog_recipe_id = rid where id = p_id;
  perform private.notify(s.submitted_by, auth.uid(), 'recipe_approved', null, null, s.title);
  return rid;
end $$;

-- Take a community recipe back out of the catalog (moderation). The author's own copy is untouched.
create or replace function public.unpublish_catalog_recipe(p_recipe bigint, p_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_admin();
  if coalesce(btrim(p_note), '') = '' then raise exception 'Add a reason'; end if;
  update public.recipe_submissions set review_note = left('Removed from the catalog: ' || btrim(p_note), 1000), status = 'rejected'
   where catalog_recipe_id = p_recipe and status = 'approved';
  delete from public.recipes where id = p_recipe and household_id is null and source_id = 'community';
  if not found then raise exception 'Only community recipes can be removed here'; end if;
end $$;

-- ---------------------------------------------------------------------
-- 8. Grants
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  -- New private helpers: callable only from the functions above, except is_app_admin, which RLS uses.
  foreach f in array array[
    'private.is_app_admin()', 'private.recipe_payload(bigint)', 'private.jtext(jsonb,text,int)',
    'private.jint(jsonb,text,int,int,text)', 'private.jnum(jsonb,text,numeric,numeric,text)', 'private.step_text(jsonb)',
    'private.write_recipe(bigint,jsonb,boolean)', 'private.assert_admin()'] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  grant execute on function private.is_app_admin() to authenticated;
  foreach f in array array[
    'public.am_i_admin()', 'public.upsert_my_recipe(uuid,jsonb,bigint)', 'public.get_recipe_for_edit(bigint)',
    'public.my_recipes(uuid)', 'public.submit_recipe(bigint,text,boolean,boolean,text,text)',
    'public.withdraw_submission(bigint)', 'public.review_queue(text)', 'public.review_submission(bigint,boolean,text,text)',
    'public.unpublish_catalog_recipe(bigint,text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
