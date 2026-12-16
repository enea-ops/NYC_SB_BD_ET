-- Cooked and hidden recipes.
-- "Cooked it" used to delete one pantry row per non-staple ingredient and nothing else, so a recipe
-- made only from staples (or one whose ingredients were still in the pantry) stayed in "Ready to cook".
-- Now cooking records the recipe, which moves it off the ranked list for a week, and the cook says
-- what is left of each pantry item. People can also hide a recipe until they show it again.

-- ---------------------------------------------------------------------
-- 1. Recipes a household has cooked or hidden
-- ---------------------------------------------------------------------
create table if not exists public.recipe_hides (
  household_id uuid not null references public.households(id) on delete cascade,
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  cooked_at timestamptz,                       -- last time it was cooked; null = only hidden
  hidden_until timestamptz,                    -- null = hidden until someone shows it again
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (household_id, recipe_id)
);
create index if not exists recipe_hides_recipe_idx on public.recipe_hides(recipe_id);
create index if not exists recipe_hides_added_by_idx on public.recipe_hides(added_by);
alter table public.recipe_hides enable row level security;

drop policy if exists "members select" on public.recipe_hides;
drop policy if exists "members insert" on public.recipe_hides;
drop policy if exists "members update" on public.recipe_hides;
drop policy if exists "members delete" on public.recipe_hides;
drop policy if exists "no guest accounts" on public.recipe_hides;
create policy "members select" on public.recipe_hides for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members insert" on public.recipe_hides for insert to authenticated
  with check ((select private.is_member(household_id)));
create policy "members update" on public.recipe_hides for update to authenticated
  using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)));
create policy "members delete" on public.recipe_hides for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.recipe_hides as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));

grant select, insert, update, delete on public.recipe_hides to authenticated;

-- Other people in the household see a cooked recipe leave the list too
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'recipe_hides') then
    alter publication supabase_realtime add table public.recipe_hides;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 2. Cooking a recipe
-- ---------------------------------------------------------------------
-- p_used: what happened to each pantry item, as [{"id": "<pantry item>", "left": "<amount left>"}].
--   An empty or missing "left" means it was used up (a used-up staple goes back on the list, as in
--   use_pantry_item). Items not named are left alone. With no p_used, every non-staple pantry item
--   the recipe calls for is used up, as before.
-- Returns how many pantry items were used up.
drop function if exists public.cook_recipe(uuid, bigint);
create or replace function public.cook_recipe(p_household uuid, p_recipe bigint, p_used jsonb default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare n int := 0; u jsonb; item uuid;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  if not exists (select 1 from public.recipes r where r.id = p_recipe and (r.household_id is null or r.household_id = p_household)) then
    raise exception 'Recipe not found';
  end if;

  if p_used is null then
    for item in
      select distinct on (p.ingredient_id) p.id
      from public.pantry_items p
      join public.recipe_ingredients ri on ri.ingredient_id = p.ingredient_id and ri.recipe_id = p_recipe
      join public.ingredients i on i.id = p.ingredient_id
      where p.household_id = p_household and not i.staple
      order by p.ingredient_id, p.created_at
    loop
      perform public.use_pantry_item(item, null);
      n := n + 1;
    end loop;
  else
    if jsonb_typeof(p_used) <> 'array' then raise exception 'p_used must be a list'; end if;
    for u in select * from jsonb_array_elements(p_used) loop
      item := (u->>'id')::uuid;
      if not exists (select 1 from public.pantry_items p where p.id = item and p.household_id = p_household) then
        raise exception 'Pantry item not found';
      end if;
      if public.use_pantry_item(item, u->>'left') <> 'kept' then n := n + 1; end if;
    end loop;
  end if;

  -- Off the ranked list for a week; it comes back sooner if someone shows it again
  insert into public.recipe_hides(household_id, recipe_id, cooked_at, hidden_until)
  values (p_household, p_recipe, now(), now() + interval '7 days')
  on conflict (household_id, recipe_id) do update
    set cooked_at = excluded.cooked_at,
        hidden_until = case when public.recipe_hides.hidden_until is null then null  -- keep a "hide for good"
                            else excluded.hidden_until end;
  return n;
end $$;

revoke all on function public.cook_recipe(uuid, bigint, jsonb) from public, anon;
grant execute on function public.cook_recipe(uuid, bigint, jsonb) to authenticated;
