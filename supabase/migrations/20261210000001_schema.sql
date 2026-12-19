-- Tote & Table core schema: households, pantry, market list, recipes, meal plan, alerts
create schema if not exists private;

-- ---------- Households ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My Household',
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text,
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members(user_id);

-- Membership check used by every RLS policy (security definer avoids RLS recursion)
create or replace function private.is_member(hid uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hid and m.user_id = (select auth.uid())
  );
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;

-- ---------- Ingredient catalog ----------
create table public.ingredients (
  id bigint generated always as identity primary key,
  name text not null unique check (name = lower(trim(name))),
  category text not null default 'other',
  shelf_life_days int not null default 14,
  perishable boolean not null default false,
  staple boolean not null default false,   -- salt, oil... never required
  emoji text not null default '🥫'
);

-- ---------- Pantry ----------
create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id),
  quantity text,
  expires_on date,
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index pantry_household_idx on public.pantry_items(household_id, expires_on);
create index pantry_ingredient_idx on public.pantry_items(ingredient_id);
create index pantry_added_by_idx on public.pantry_items(added_by);

-- ---------- Market list ----------
create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id),
  quantity text,
  for_recipe text,
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index shopping_household_idx on public.shopping_items(household_id);
create index shopping_ingredient_idx on public.shopping_items(ingredient_id);
create index shopping_added_by_idx on public.shopping_items(added_by);

-- ---------- Recipes ----------
create table public.recipes (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  audiences text[] not null default '{adults}'
    check (audiences <@ array['adults','kids','toddlers','infants']),
  minutes int not null default 20,
  servings int not null default 2,
  emoji text not null default '🍽️',
  steps text[] not null default '{}',
  household_id uuid references public.households(id) on delete cascade, -- null = public catalog
  source text not null default 'catalog' check (source in ('catalog','ai','user')),
  created_at timestamptz not null default now()
);
create index recipes_household_idx on public.recipes(household_id);

create table public.recipe_ingredients (
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id),
  quantity text,
  primary key (recipe_id, ingredient_id)
);
create index recipe_ingredients_ing_idx on public.recipe_ingredients(ingredient_id);

-- ---------- Meal plan ----------
create table public.meal_plan (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  day date not null,
  meal_type text not null check (meal_type in ('breakfast','lunch','dinner','snack')),
  audience text not null default 'adults' check (audience in ('adults','kids','toddlers','infants')),
  recipe_id bigint not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index meal_plan_household_idx on public.meal_plan(household_id, day);
create index meal_plan_recipe_idx on public.meal_plan(recipe_id);

-- ---------- Expiry alerts (filled nightly by pg_cron) ----------
create table public.expiry_alerts (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  pantry_item_id uuid not null references public.pantry_items(id) on delete cascade unique,
  message text not null,
  created_at timestamptz not null default now()
);
create index expiry_alerts_household_idx on public.expiry_alerts(household_id);

-- ---------- RLS ----------
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.ingredients enable row level security;
alter table public.pantry_items enable row level security;
alter table public.shopping_items enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.meal_plan enable row level security;
alter table public.expiry_alerts enable row level security;

create policy "members read household" on public.households for select to authenticated
  using ((select private.is_member(id)));
create policy "members rename household" on public.households for update to authenticated
  using ((select private.is_member(id))) with check ((select private.is_member(id)));

create policy "members see members" on public.household_members for select to authenticated
  using ((select private.is_member(household_id)));
create policy "update own membership" on public.household_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "catalog readable" on public.ingredients for select to authenticated using (true);

-- household-scoped tables: full CRUD for members
do $$
declare t text;
begin
  foreach t in array array['pantry_items','shopping_items','meal_plan'] loop
    execute format('create policy "members select" on public.%I for select to authenticated using ((select private.is_member(household_id)))', t);
    execute format('create policy "members insert" on public.%I for insert to authenticated with check ((select private.is_member(household_id)))', t);
    execute format('create policy "members update" on public.%I for update to authenticated using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)))', t);
    execute format('create policy "members delete" on public.%I for delete to authenticated using ((select private.is_member(household_id)))', t);
  end loop;
end $$;

create policy "members read alerts" on public.expiry_alerts for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members dismiss alerts" on public.expiry_alerts for delete to authenticated
  using ((select private.is_member(household_id)));

create policy "read catalog or own recipes" on public.recipes for select to authenticated
  using (household_id is null or (select private.is_member(household_id)));
create policy "delete own recipes" on public.recipes for delete to authenticated
  using (household_id is not null and (select private.is_member(household_id)));

create policy "read recipe ingredients" on public.recipe_ingredients for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id
                 and (r.household_id is null or (select private.is_member(r.household_id)))));

-- ---------- New user => personal household ----------
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare hid uuid;
begin
  insert into public.households(name)
    values (coalesce(nullif(split_part(new.email, '@', 1), ''), 'Guest') || '''s Kitchen')
    returning id into hid;
  insert into public.household_members(household_id, user_id, display_name)
    values (hid, new.id, coalesce(nullif(split_part(new.email, '@', 1), ''), 'Guest'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------- Realtime: live shared list, pantry, alerts ----------
alter publication supabase_realtime add table public.shopping_items, public.pantry_items, public.meal_plan, public.expiry_alerts;
