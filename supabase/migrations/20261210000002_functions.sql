-- Tote & Table RPCs (all check household membership explicitly)

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare hid uuid; nm text := coalesce(nullif(split_part(new.email, '@', 1), ''), 'Guest');
begin
  insert into public.households(name) values (nm || '''s Kitchen') returning id into hid;
  insert into public.household_members(household_id, user_id, display_name) values (hid, new.id, nm);
  return new;
end $$;

create or replace function private.assert_member(hid uuid)
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.is_member(hid) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
end $$;

-- Current household for the signed-in user (most recently joined)
create or replace function public.my_household()
returns uuid language sql stable security definer set search_path = ''
as $$
  select household_id from public.household_members
  where user_id = (select auth.uid())
  order by joined_at desc limit 1;
$$;

create or replace function public.join_household(p_code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare hid uuid;
begin
  select id into hid from public.households where invite_code = upper(trim(p_code));
  if hid is null then raise exception 'Invite code not found'; end if;
  insert into public.household_members(household_id, user_id, display_name)
    select hid, auth.uid(), split_part(coalesce(u.email, 'guest'), '@', 1) from auth.users u where u.id = auth.uid()
  on conflict (household_id, user_id) do update set joined_at = now();
  return hid;
end $$;

-- Find or create an ingredient by name, guessing shelf life for unknown items
create or replace function public.ensure_ingredient(p_name text, p_shelf_life_days int default null, p_category text default null)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare iid bigint; n text := lower(trim(p_name));
begin
  if n = '' or n is null then raise exception 'Ingredient name required'; end if;
  if (select auth.uid()) is null then raise exception 'Sign in first'; end if;
  select id into iid from public.ingredients where name = n;
  if iid is null and right(n, 1) = 's' then
    select id into iid from public.ingredients where name = left(n, -1);
  end if;
  if iid is null then
    select id into iid from public.ingredients where name = n || 's';
  end if;
  if iid is null then
    insert into public.ingredients(name, category, shelf_life_days, perishable)
      values (n, coalesce(p_category, 'other'), coalesce(p_shelf_life_days, 14), coalesce(p_shelf_life_days, 14) <= 10)
      on conflict (name) do update set name = excluded.name
      returning id into iid;
  end if;
  return iid;
end $$;

create or replace function public.add_to_pantry(p_household uuid, p_name text, p_quantity text default null, p_expires_on date default null, p_shelf_life_days int default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare iid bigint; pid uuid; shelf int;
begin
  perform private.assert_member(p_household);
  iid := public.ensure_ingredient(p_name, p_shelf_life_days);
  select shelf_life_days into shelf from public.ingredients where id = iid;
  insert into public.pantry_items(household_id, ingredient_id, quantity, expires_on, added_by)
    values (p_household, iid, p_quantity, coalesce(p_expires_on, current_date + coalesce(p_shelf_life_days, shelf)), auth.uid())
    returning id into pid;
  return pid;
end $$;

create or replace function public.add_to_list(p_household uuid, p_name text, p_quantity text default null, p_for_recipe text default null)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare iid bigint; sid uuid;
begin
  perform private.assert_member(p_household);
  iid := public.ensure_ingredient(p_name);
  select id into sid from public.shopping_items where household_id = p_household and ingredient_id = iid;
  if sid is not null then return sid; end if;
  insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
    values (p_household, iid, p_quantity, p_for_recipe, auth.uid())
    returning id into sid;
  return sid;
end $$;

-- Tick off a list item: it moves into the pantry with an auto expiry date
create or replace function public.mark_bought(p_item uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare s public.shopping_items; pid uuid;
begin
  select * into s from public.shopping_items where id = p_item;
  if s.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(s.household_id);
  insert into public.pantry_items(household_id, ingredient_id, quantity, expires_on, added_by)
    select s.household_id, s.ingredient_id, s.quantity, current_date + i.shelf_life_days, auth.uid()
    from public.ingredients i where i.id = s.ingredient_id
    returning id into pid;
  delete from public.shopping_items where id = p_item;
  return pid;
end $$;

-- The heart of the app: which recipes can we make from pantry + list?
create or replace function public.recipe_matches(p_household uuid, p_meal_type text default null, p_audience text default null)
returns table (
  id bigint, title text, description text, meal_type text, audiences text[], minutes int, servings int,
  emoji text, source text, needed int, in_pantry int, on_list int, coverage numeric,
  missing text[], uses_expiring text[], ready_now boolean
)
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
begin
  perform private.assert_member(p_household);
  return query
  with have as (
    select p.ingredient_id, min(p.expires_on) as exp
    from public.pantry_items p
    where p.household_id = p_household and (p.expires_on is null or p.expires_on >= current_date)
    group by p.ingredient_id
  ), listed as (
    select distinct s.ingredient_id from public.shopping_items s where s.household_id = p_household
  ), agg as (
    select r.id, r.title, r.description, r.meal_type, r.audiences, r.minutes, r.servings, r.emoji, r.source,
      (count(*) filter (where not i.staple))::int as needed,
      (count(*) filter (where not i.staple and h.ingredient_id is not null))::int as in_pantry,
      (count(*) filter (where not i.staple and h.ingredient_id is null and l.ingredient_id is not null))::int as on_list,
      coalesce(array_agg(i.name order by i.name) filter (where not i.staple and h.ingredient_id is null and l.ingredient_id is null), '{}') as missing,
      coalesce(array_agg(i.name order by h.exp) filter (where h.exp is not null and h.exp <= current_date + 3), '{}') as uses_expiring
    from public.recipes r
    join public.recipe_ingredients ri on ri.recipe_id = r.id
    join public.ingredients i on i.id = ri.ingredient_id
    left join have h on h.ingredient_id = ri.ingredient_id
    left join listed l on l.ingredient_id = ri.ingredient_id
    where (r.household_id is null or r.household_id = p_household)
      and (p_meal_type is null or r.meal_type = p_meal_type)
      and (p_audience is null or p_audience = any(r.audiences))
    group by r.id
  )
  select a.id, a.title, a.description, a.meal_type, a.audiences, a.minutes, a.servings, a.emoji, a.source,
    a.needed, a.in_pantry, a.on_list,
    round(case when a.needed = 0 then 1 else (a.in_pantry + a.on_list)::numeric / a.needed end, 2) as coverage,
    a.missing, a.uses_expiring,
    a.in_pantry = a.needed as ready_now
  from agg a
  order by 13 desc, cardinality(a.uses_expiring) desc, a.in_pantry desc, a.minutes;
end $$;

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
      and not exists (select 1 from public.pantry_items p where p.household_id = p_household and p.ingredient_id = ri.ingredient_id and (p.expires_on is null or p.expires_on >= current_date))
      and not exists (select 1 from public.shopping_items s where s.household_id = p_household and s.ingredient_id = ri.ingredient_id)
  loop
    insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
      values (p_household, rec.ingredient_id, rec.quantity, t, auth.uid());
    n := n + 1;
  end loop;
  return n;
end $$;

-- "Cook it": use up the earliest-expiring pantry item for each ingredient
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
    order by p.ingredient_id, p.expires_on nulls last
  )
  delete from public.pantry_items where id in (select used.id from used);
  get diagnostics n = row_count;
  return n;
end $$;

-- Save a recipe the AI chef invented into this household's cookbook
create or replace function public.save_recipe(p_household uuid, p_recipe jsonb, p_source text default 'ai')
returns bigint language plpgsql security definer set search_path = ''
as $$
declare rid bigint; ing jsonb; iid bigint;
begin
  perform private.assert_member(p_household);
  insert into public.recipes(title, description, meal_type, audiences, minutes, servings, emoji, steps, household_id, source)
  values (
    p_recipe->>'title', p_recipe->>'description',
    coalesce(nullif(p_recipe->>'meal_type', ''), 'dinner'),
    coalesce(array(select jsonb_array_elements_text(p_recipe->'audiences')), '{adults}'),
    coalesce((p_recipe->>'minutes')::int, 20), coalesce((p_recipe->>'servings')::int, 2),
    coalesce(nullif(p_recipe->>'emoji', ''), '✨'),
    coalesce(array(select jsonb_array_elements_text(p_recipe->'steps')), '{}'),
    p_household, p_source
  ) returning id into rid;
  for ing in select * from jsonb_array_elements(coalesce(p_recipe->'ingredients', '[]'::jsonb)) loop
    iid := public.ensure_ingredient(ing->>'name');
    insert into public.recipe_ingredients(recipe_id, ingredient_id, quantity)
      values (rid, iid, ing->>'quantity') on conflict do nothing;
  end loop;
  return rid;
end $$;

-- Nightly expiry sweep (scheduled with pg_cron below)
create or replace function private.generate_expiry_alerts()
returns int language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  insert into public.expiry_alerts(household_id, pantry_item_id, message)
  select p.household_id, p.id,
    initcap(i.name) || case
      when p.expires_on < current_date then ' has expired'
      when p.expires_on = current_date then ' expires today'
      when p.expires_on = current_date + 1 then ' expires tomorrow'
      else ' expires in ' || (p.expires_on - current_date) || ' days' end
  from public.pantry_items p join public.ingredients i on i.id = p.ingredient_id
  where p.expires_on <= current_date + 2
  on conflict (pantry_item_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Let the app trigger a sweep on demand for its own household (demo button)
create or replace function public.refresh_alerts(p_household uuid)
returns int language plpgsql security definer set search_path = ''
as $$
begin
  perform private.assert_member(p_household);
  return private.generate_expiry_alerts();
end $$;

revoke execute on all functions in schema public from anon, public;
grant execute on all functions in schema public to authenticated;
revoke execute on all functions in schema private from anon, public;
grant execute on function private.is_member(uuid) to authenticated;
