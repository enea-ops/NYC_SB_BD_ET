-- Community: share what you bought, what you cooked, and your meal plan.
--
-- Three new post kinds, all snapshots built here from rows the author's household can read
-- (like 'recipe' and 'list'), never from text the client sends:
--   haul    p_pick = {"pantry": [pantry_items.id, ...]}   names, amounts, aisle; never who added what
--   cooked  p_pick = {"recipes": [recipes.id, ...]}       catalog or own-household recipes
--   plan    p_pick = {"meals": [meal_plan.id, ...]}       scheduled meals only (not the tray)
--
-- Republish rule: an imported recipe (source_id 'imported') never has its ingredients or steps
-- copied into a post. In 'cooked' and 'plan' posts it appears by title only, with its source
-- credited. A household's own recipe (not imported) carries its ingredients and steps in a
-- 'cooked' post so followers can save it, same as a 'recipe' post.

alter table public.posts drop constraint if exists posts_kind_check;
alter table public.posts add constraint posts_kind_check
  check (kind in ('recipe','list','note','spot','haul','cooked','plan'));

-- One dish as it appears in a 'cooked' or 'plan' post.
create or replace function private.post_dish(r public.recipes, p_full boolean)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'title', r.title, 'minutes', r.minutes, 'meal_type', r.meal_type,
    -- catalog recipes can be opened and planned by anyone
    'recipe_id', case when r.household_id is null then r.id end,
    'credit', case when r.source_id = 'imported' then coalesce(r.attribution, 'another source') end,
    'servings', case when p_full and r.household_id is not null and r.source_id is distinct from 'imported' then r.servings end,
    'ingredients', case when p_full and r.household_id is not null and r.source_id is distinct from 'imported' then
      coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', ri.quantity) order by ri.position nulls last, i.name)
                from public.recipe_ingredients ri join public.ingredients i on i.id = ri.ingredient_id
                where ri.recipe_id = r.id), '[]'::jsonb) end,
    'steps', case when p_full and r.household_id is not null and r.source_id is distinct from 'imported' then to_jsonb(r.steps) end));
$$;

drop function if exists public.publish_post(text, text, text, text[], text, text, text, uuid, bigint);
create function public.publish_post(
  p_kind text, p_title text, p_body text default null, p_tags text[] default '{}',
  p_neighborhood text default null, p_market text default null, p_audience text default 'followers',
  p_household uuid default null, p_recipe bigint default null, p_pick jsonb default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); snap jsonb := '{}'::jsonb; r public.recipes; pid uuid; n int;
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
  elsif p_kind = 'haul' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'pantry') is distinct from 'array' or jsonb_array_length(p_pick->'pantry') > 80 then
      raise exception 'Pick up to 80 things you bought';
    end if;
    snap := jsonb_build_object('items', coalesce((
      select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', p.quantity, 'category', i.category) order by i.category, i.name)
      from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
      where p.household_id = p_household
        and p.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'pantry') x)), '[]'::jsonb));
    if jsonb_array_length(snap->'items') = 0 then raise exception 'Pick at least one thing you bought'; end if;
  elsif p_kind = 'cooked' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'recipes') is distinct from 'array' or jsonb_array_length(p_pick->'recipes') > 10 then
      raise exception 'Pick up to 10 dishes';
    end if;
    snap := jsonb_build_object('dishes', coalesce((
      select jsonb_agg(private.post_dish(x, true) order by x.title)
      from public.recipes x
      where x.id in (select (e #>> '{}')::bigint from jsonb_array_elements(p_pick->'recipes') e)
        and (x.household_id is null or x.household_id = p_household)), '[]'::jsonb));
    if jsonb_array_length(snap->'dishes') = 0 then raise exception 'Pick at least one dish you cooked'; end if;
  elsif p_kind = 'plan' then
    perform private.assert_member(p_household);
    if jsonb_typeof(p_pick->'meals') is distinct from 'array' or jsonb_array_length(p_pick->'meals') > 60 then
      raise exception 'Pick up to 60 meals';
    end if;
    select count(*) into n from public.meal_plan m
      where m.household_id = p_household and m.day is not null
        and m.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'meals') x);
    if n = 0 then raise exception 'Pick at least one meal from your plan'; end if;
    snap := jsonb_build_object('meals', (
      select jsonb_agg(
               jsonb_build_object('day', m.day, 'meal', m.meal_type)
               || case when m.out_kind is not null then jsonb_build_object('out', m.out_kind)
                       else private.post_dish(rx, false) end
               order by m.day, array_position(array['breakfast','lunch','dinner','snack'], m.meal_type), m.created_at)
      from public.meal_plan m
      left join public.recipes rx on rx.id = m.recipe_id
      where m.household_id = p_household and m.day is not null
        and m.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_pick->'meals') x)));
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

-- Copy the catalog recipes from someone's shared plan or cooked post into your meal plan tray.
-- Only catalog recipes travel: other households' own recipes stay theirs.
create or replace function public.plan_from_post(p_post uuid, p_household uuid)
returns int language plpgsql security definer set search_path = ''
as $$
declare p public.posts; n int;
begin
  perform private.assert_member(p_household);
  select * into p from public.posts where id = p_post and kind in ('plan','cooked');
  if p.id is null or not private.can_view_post(p.author_id, p.audience) then raise exception 'Post not found'; end if;
  insert into public.meal_plan(household_id, recipe_id)
  select distinct p_household, r.id
  from jsonb_array_elements(coalesce(p.payload->'meals', p.payload->'dishes', '[]'::jsonb)) d
  join public.recipes r on r.id = (d->>'recipe_id')::bigint and r.household_id is null
  where not exists (select 1 from public.meal_plan t where t.household_id = p_household and t.day is null and t.recipe_id = r.id);
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function private.post_dish(public.recipes, boolean) from public, anon, authenticated;
revoke execute on function public.publish_post(text,text,text,text[],text,text,text,uuid,bigint,jsonb) from public, anon;
grant execute on function public.publish_post(text,text,text,text[],text,text,text,uuid,bigint,jsonb) to authenticated;
revoke execute on function public.plan_from_post(uuid, uuid) from public, anon;
grant execute on function public.plan_from_post(uuid, uuid) to authenticated;
