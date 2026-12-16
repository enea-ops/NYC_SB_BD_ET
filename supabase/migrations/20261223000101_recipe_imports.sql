-- Import a recipe from a website or a PDF into your household's recipes.
--
-- The recipe-import Edge Function reads the page or file and returns a draft in the editor's shape;
-- nothing is stored until the person checks it and saves. Saving goes through import_my_recipe.
--
-- Imported recipes are someone else's work, so:
--   * they stay private to the household (like every household recipe),
--   * they keep where they came from (site or book name, author, link) and show it as the source,
--   * they can't be shared to the Community feed or submitted to the catalog, unless the person
--     says it is their own recipe (set_my_recipe_source with p_own = true). That is recorded with a time.

insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes)
values ('imported', 'Imported recipe', null, null,
  'Saved from a website or file for one household''s own use', null, false, true, false,
  'Private to the household that imported it. Not shared to the Community or the catalog unless the household marks it as their own recipe.')
on conflict (id) do nothing;

alter table public.recipes
  add column own_work_confirmed_at timestamptz;
comment on column public.recipes.own_work_confirmed_at is
  'When a household member said an imported recipe is their own work, which lets it be shared or submitted.';

-- Source details for an imported recipe: {"url", "name", "author"}. At least a name or a link.
create or replace function private.apply_recipe_source(rid bigint, p_source jsonb, p_own boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_url text := private.jtext(coalesce(p_source, '{}'), 'url', 500);
  v_name text := private.jtext(coalesce(p_source, '{}'), 'name', 120);
  v_author text := private.jtext(coalesce(p_source, '{}'), 'author', 120);
begin
  if v_url is not null and v_url !~* '^https?://[^\s/]+' then
    raise exception 'The source link must start with http:// or https://';
  end if;
  if not coalesce(p_own, false) and v_url is null and v_name is null then
    raise exception 'Say where the recipe is from (a website, book or person), or mark it as your own recipe';
  end if;
  update public.recipes set
    source_id = case when coalesce(p_own, false) then 'household' else 'imported' end,
    source_url = v_url,
    source_author = v_author,
    attribution = v_name,
    collected_on = coalesce(collected_on, current_date),
    own_work_confirmed_at = case when coalesce(p_own, false) then coalesce(own_work_confirmed_at, now()) end
  where id = rid;
end $$;

-- Save an imported recipe to your household. Returns the recipe id.
create or replace function public.import_my_recipe(p_household uuid, p_recipe jsonb, p_source jsonb)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare rid bigint;
begin
  perform private.assert_member(p_household);
  insert into public.recipes(title, meal_type, household_id, source, source_id, author_id)
  values (coalesce(private.jtext(p_recipe, 'title', 120), 'Untitled'),
          case when p_recipe->>'meal_type' in ('breakfast','lunch','dinner','snack') then p_recipe->>'meal_type' else 'dinner' end,
          p_household, 'user', 'imported', auth.uid())
  returning id into rid;
  perform private.write_recipe(rid, p_recipe, false);
  perform private.apply_recipe_source(rid, p_source, false);
  return rid;
end $$;

-- Change where a household recipe is from, or say it is your own (p_own = true) so it can be shared.
-- Marking a recipe as your own again keeps the first time it was confirmed.
create or replace function public.set_my_recipe_source(p_recipe bigint, p_source jsonb, p_own boolean default false)
returns void language plpgsql security definer set search_path = ''
as $$
declare r public.recipes;
begin
  if not private.is_permanent_user() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into r from public.recipes where id = p_recipe;
  if r.id is null or r.household_id is null or not private.is_member(r.household_id) then
    raise exception 'You can only change your household''s own recipes';
  end if;
  if r.source = 'ai' then raise exception 'AI chef recipes don''t have a source to change'; end if;
  perform private.apply_recipe_source(r.id, p_source, p_own);
end $$;

-- ---------------------------------------------------------------------
-- Imported recipes can't leave the household
-- ---------------------------------------------------------------------
-- Every path that copies a household recipe out (Community posts, catalog submissions) checks this.
create or replace function private.assert_shareable(rid bigint)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.recipes where id = rid and source_id = 'imported') then
    raise exception 'This recipe was imported from somewhere else, so it stays in your household. If it''s your own recipe, mark it as yours first';
  end if;
end $$;

-- publish_post: same as before, plus the imported check.
create or replace function public.publish_post(
  p_kind text, p_title text, p_body text default null, p_tags text[] default '{}',
  p_neighborhood text default null, p_market text default null, p_audience text default 'followers',
  p_household uuid default null, p_recipe bigint default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); snap jsonb := '{}'::jsonb; r public.recipes; pid uuid;
begin
  if p_kind = 'recipe' then
    select * into r from public.recipes where id = p_recipe;
    if r.id is null or r.household_id is null or not private.is_member(r.household_id) then
      raise exception 'Pick one of your own recipes to publish';
    end if;
    perform private.assert_shareable(r.id);
    snap := jsonb_build_object(
      'title', r.title, 'description', r.description, 'meal_type', r.meal_type,
      'minutes', r.minutes, 'servings', r.servings, 'cuisine', r.cuisine,
      'ingredients', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', ri.quantity) order by ri.position nulls last, i.name)
                      from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
                      where ri.recipe_id = r.id), '[]'::jsonb),
      'steps', to_jsonb(r.steps));
  elsif p_kind = 'list' then
    perform private.assert_member(p_household);
    snap := jsonb_build_object('items', coalesce((
      select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', s.quantity, 'category', i.category) order by i.category, i.name)
      from public.shopping_items s join public.ingredients i on i.id = s.ingredient_id
      where s.household_id = p_household), '[]'::jsonb));
    if jsonb_array_length(snap->'items') = 0 then raise exception 'Your market list is empty'; end if;
  elsif p_kind <> 'note' then
    raise exception 'Unknown post type';
  end if;

  insert into public.posts(author_id, kind, title, body, payload, tags, neighborhood, market, audience)
  values (me, p_kind, btrim(p_title), nullif(btrim(p_body), ''), snap,
          coalesce(array(select distinct lower(btrim(t)) from unnest(p_tags) t where btrim(t) <> ''), '{}'),
          nullif(p_neighborhood, ''), nullif(btrim(p_market), ''), coalesce(p_audience, 'followers'))
  returning id into pid;
  return pid;
end $$;

-- Catalog submissions: refuse imported recipes before anything else.
create or replace function private.submissions_guard_imported()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.recipe_id is not null then perform private.assert_shareable(new.recipe_id); end if;
  return new;
end $$;
create trigger recipe_submissions_guard_imported before insert on public.recipe_submissions
  for each row execute function private.submissions_guard_imported();

-- my_recipes: also say where each recipe is from.
drop function public.my_recipes(uuid);
create function public.my_recipes(p_household uuid)
returns table (id bigint, title text, meal_type text, skill_level text, total_minutes int, overnight boolean,
               source text, author_is_me boolean, updated_at timestamptz,
               submission_id bigint, submission_status text, review_note text, submitted_at timestamptz,
               catalog_recipe_id bigint, edited_since_submission boolean,
               imported boolean, source_name text, source_url text, source_author text)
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
         r.source_id = 'imported', r.attribution, r.source_url, r.source_author
  from public.recipes r
  left join lateral (select x.* from public.recipe_submissions x where x.recipe_id = r.id
                     order by x.created_at desc limit 1) s on true
  where r.household_id = p_household
  order by r.updated_at desc;
end $$;

-- Grants: private helpers stay private; the public functions are for signed-in people only.
revoke execute on function private.apply_recipe_source(bigint, jsonb, boolean) from public, anon, authenticated;
revoke execute on function private.assert_shareable(bigint) from public, anon, authenticated;
revoke execute on function private.submissions_guard_imported() from public, anon, authenticated;
revoke execute on function public.import_my_recipe(uuid, jsonb, jsonb) from public, anon;
revoke execute on function public.set_my_recipe_source(bigint, jsonb, boolean) from public, anon;
revoke execute on function public.my_recipes(uuid) from public, anon;
grant execute on function public.import_my_recipe(uuid, jsonb, jsonb) to authenticated;
grant execute on function public.set_my_recipe_source(bigint, jsonb, boolean) to authenticated;
grant execute on function public.my_recipes(uuid) to authenticated;
