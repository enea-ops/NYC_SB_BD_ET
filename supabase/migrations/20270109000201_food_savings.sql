-- Money and food saved: "You used up $38 of food this month."
--
-- 1. Every pantry item has a value: what the household paid (from a receipt, or typed in Edit), else what it
--    paid for that item last time, else a typical US store price for one package of it, else a typical price
--    for its store aisle. Typical prices come from the BLS average retail food prices (U.S. city average,
--    Nov. 2026) where BLS has the item, rounded to a usual package size, and from round aisle averages otherwise.
-- 2. pantry_uses logs every use: used up or tossed, how much it was worth, whether the price was paid or
--    estimated, and whether it was rescued (used from the Use soon shelf, on or near its use-by date).
--    A partial use ("2 of 6 eggs") counts its share when both amounts are plain numbers; the rest counts later.
-- 3. food_savings(household) adds it up for this month, last month and all time.
--
-- Nothing changes for callers: use_pantry_item and add_receipt_items keep their signatures.

-- ---------------------------------------------------------------------
-- 1. Prices
-- ---------------------------------------------------------------------
alter table public.pantry_items
  add column if not exists value_cents int check (value_cents between 0 and 1000000),
  add column if not exists value_paid boolean not null default false;
comment on column public.pantry_items.value_cents is
  'What the food still in this row is worth, in cents. Null = use the estimate. Shrinks as part of it is used.';
comment on column public.pantry_items.value_paid is 'True when value_cents came from what the household paid.';

-- What a household last paid for one of an item, so the next one is valued the same way.
create table if not exists public.household_item_prices (
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  last_paid_cents int not null check (last_paid_cents between 1 and 100000),
  updated_at timestamptz not null default now(),
  primary key (household_id, ingredient_id)
);
create index if not exists household_item_prices_ingredient_idx on public.household_item_prices(ingredient_id);
alter table public.household_item_prices enable row level security;
drop policy if exists "members select" on public.household_item_prices;
drop policy if exists "no guest accounts" on public.household_item_prices;
-- Written only by set_pantry_price.
create policy "members select" on public.household_item_prices for select to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.household_item_prices as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.household_item_prices from anon, authenticated;
grant select on public.household_item_prices to authenticated;

-- Typical price for one usual package of common foods, by catalog name.
create table if not exists private.typical_prices (
  name text primary key,
  cents int not null check (cents > 0),
  package text not null
);
revoke all on private.typical_prices from public, anon, authenticated;

insert into private.typical_prices(name, cents, package) values
  -- BLS average prices, Nov. 2026 (U.S. city average), times a usual package
  ('eggs', 230, '1 dozen'), ('milk', 420, '1 gallon'), ('whole milk', 420, '1 gallon'),
  ('chicken breast', 600, '1.5 lb'), ('chicken thighs', 450, '2 lb'), ('chicken drumsticks', 340, '2 lb'),
  ('whole chicken', 1000, '5 lb'), ('ground beef', 680, '1 lb'), ('lean ground beef', 830, '1 lb'),
  ('stew beef', 880, '1 lb'), ('sirloin steak', 1390, '1 lb'), ('chuck roast', 1900, '2 lb'),
  ('bacon', 640, '1 lb'), ('pork chops', 690, '1.5 lb'), ('ham', 1030, '2 lb'),
  ('bread', 280, '1.5 lb loaf'), ('whole wheat bread', 400, '1.5 lb loaf'),
  ('flour', 265, '5 lb'), ('rice', 225, '2 lb'), ('white rice', 225, '2 lb'), ('jasmine rice', 400, '2 lb'),
  ('brown rice', 300, '2 lb'), ('pasta', 140, '1 lb'), ('spaghetti', 140, '1 lb'), ('sugar', 375, '4 lb'),
  ('cheddar cheese', 290, '8 oz'), ('american cheese', 240, '8 oz'), ('ice cream', 575, '1/2 gallon'),
  ('bananas', 160, '2.5 lb bunch'), ('lemon', 70, '1'), ('lemons', 215, '1 lb'), ('strawberries', 355, '12 oz'),
  ('potatoes', 480, '5 lb bag'), ('lettuce', 200, '1 head'), ('romaine', 375, '1 lb'), ('tomatoes', 255, '1 lb'),
  ('dried beans', 160, '1 lb'), ('coffee', 700, '12 oz'), ('potato chips', 550, '13 oz'),
  ('cookies', 410, '12 oz'), ('beer', 1130, '6 pack'), ('wine', 1050, '750 ml'),
  -- No BLS average: usual supermarket shelf prices, rounded
  ('butter', 500, '1 lb'), ('olive oil', 900, '500 ml'), ('extra virgin olive oil', 1000, '500 ml'),
  ('neutral oil', 450, '48 oz'), ('vegetable oil', 450, '48 oz'), ('onion', 100, '1'), ('red onion', 120, '1'),
  ('garlic', 75, '1 head'), ('carrots', 150, '1 lb'), ('celery', 230, '1 bunch'), ('scallions', 130, '1 bunch'),
  ('ginger', 100, 'a knob'), ('lime', 50, '1'), ('cilantro', 130, '1 bunch'), ('parsley', 150, '1 bunch'),
  ('basil', 300, '1 pack'), ('mint', 300, '1 pack'), ('dill', 250, '1 pack'), ('spinach', 350, '1 bag'),
  ('kale', 300, '1 bunch'), ('broccoli', 300, '1 head'), ('cucumber', 100, '1'), ('zucchini', 150, '1 lb'),
  ('bell pepper', 150, '1'), ('red bell pepper', 170, '1'), ('green bell pepper', 120, '1'),
  ('avocado', 150, '1'), ('sweet potato', 150, '1 lb'), ('mushrooms', 300, '8 oz'), ('green beans', 300, '1 lb'),
  ('cabbage', 250, '1 head'), ('cherry tomatoes', 350, '1 pint'), ('apples', 450, '3 lb bag'),
  ('oranges', 450, '3 lb bag'), ('blueberries', 450, '1 pint'), ('mango', 130, '1'), ('jalapeno', 40, '1'),
  ('greek yogurt', 600, '32 oz'), ('plain yogurt', 400, '32 oz'), ('sour cream', 250, '16 oz'),
  ('cream cheese', 300, '8 oz'), ('heavy cream', 450, '1 pint'), ('buttermilk', 300, '1 quart'),
  ('parmesan', 550, '6 oz'), ('mozzarella', 450, '8 oz'), ('shredded mozzarella', 350, '8 oz'),
  ('feta', 450, '6 oz'), ('ricotta', 450, '15 oz'), ('orange juice', 450, '52 oz'),
  ('salmon', 1200, '1 lb'), ('cod', 1100, '1 lb'), ('shrimp', 1000, '1 lb'), ('ground turkey', 600, '1 lb'),
  ('rotisserie chicken', 700, '1'), ('tortillas', 350, '10 pack'), ('flour tortillas', 350, '10 pack'),
  ('pita', 300, '6 pack'), ('peas', 250, '1 lb frozen'), ('frozen corn', 250, '1 lb frozen'),
  ('rolled oats', 450, '42 oz'), ('quinoa', 600, '1 lb'), ('lentils', 200, '1 lb'), ('black beans', 120, '15 oz can'),
  ('canned chickpeas', 130, '15 oz can'), ('canned tomatoes', 200, '28 oz can'), ('diced tomatoes', 150, '14 oz can'),
  ('crushed tomatoes', 220, '28 oz can'), ('tomato paste', 120, '6 oz can'), ('tomato sauce', 120, '15 oz can'),
  ('marinara sauce', 450, '24 oz jar'), ('coconut milk', 250, '13.5 oz can'), ('chicken stock', 350, '32 oz'),
  ('low-sodium chicken broth', 350, '32 oz'), ('vegetable stock', 350, '32 oz'), ('beef broth', 350, '32 oz'),
  ('peanut butter', 400, '16 oz'), ('honey', 700, '12 oz'), ('maple syrup', 900, '12 oz'),
  ('mayonnaise', 500, '30 oz'), ('ketchup', 350, '20 oz'), ('salsa', 400, '16 oz'), ('soy sauce', 350, '15 oz'),
  ('low-sodium soy sauce', 350, '15 oz'), ('hot sauce', 300, '5 oz'), ('sriracha', 450, '17 oz'),
  ('walnuts', 700, '8 oz'), ('salt', 150, '26 oz'), ('black pepper', 450, '3 oz'), ('cinnamon', 400, '2 oz')
on conflict (name) do update set cents = excluded.cents, package = excluded.package;

-- Round averages for anything not listed, by store aisle, then by category.
create or replace function private.aisle_price(p_aisle text, p_category text)
returns int language sql immutable set search_path = ''
as $$
  select coalesce(
    case p_aisle
      when 'produce' then 250 when 'meat' then 900 when 'seafood' then 1100 when 'deli' then 700
      when 'cheese' then 500 when 'dairy' then 400 when 'fridge' then 400 when 'bakery' then 400
      when 'frozen' then 450 when 'canned' then 200 when 'grains' then 300 when 'baking' then 350
      when 'spices' then 400 when 'condiments' then 400 when 'snacks' then 400 when 'breakfast' then 450
      when 'drinks' then 450 when 'international' then 400 when 'baby' then 300 when 'bulk' then 400
    end,
    case p_category
      when 'produce' then 250 when 'fruit' then 300 when 'meat' then 900 when 'seafood' then 1100
      when 'deli' then 700 when 'dairy' then 400 when 'bakery' then 400 when 'frozen' then 450
      when 'pantry' then 350 when 'drinks' then 450
    end,
    400)
$$;

-- What one of this item is worth to this household when nobody typed a price:
-- what they paid last time, else the typical package price, else the aisle average.
create or replace function private.estimate_value(p_household uuid, p_ingredient bigint)
returns table(cents int, basis text) language sql stable security definer set search_path = ''
as $$
  select coalesce(hp.last_paid_cents, tp.cents, private.aisle_price(i.aisle, i.category)),
         case when hp.last_paid_cents is not null then 'last_paid' when tp.cents is not null then 'typical' else 'aisle' end
  from public.ingredients i
  left join private.typical_prices tp on tp.name = lower(i.name)
  left join public.household_item_prices hp on hp.household_id = p_household and hp.ingredient_id = i.id
  where i.id = p_ingredient
$$;
revoke all on function private.aisle_price(text, text) from public, anon, authenticated;
revoke all on function private.estimate_value(uuid, bigint) from public, anon, authenticated;

-- The leading amount of a quantity: "2 lb" -> 2, "1 1/2 cups" -> 1.5, "1/2 bag" -> 0.5, "a bag" -> null.
create or replace function private.qty_number(q text)
returns numeric language plpgsql immutable set search_path = ''
as $$
declare m text[];
begin
  if q is null then return null; end if;
  m := regexp_match(q, '^\s*(\d+)\s+(\d+)/(\d+)');
  if m is not null and m[3]::int > 0 then return m[1]::numeric + m[2]::numeric / m[3]::numeric; end if;
  m := regexp_match(q, '^\s*(\d+)/(\d+)');
  if m is not null and m[2]::int > 0 then return m[1]::numeric / m[2]::numeric; end if;
  m := regexp_match(q, '^\s*(\d*\.\d+|\d+)');
  if m is not null then return m[1]::numeric; end if;
  return null;
end $$;
revoke all on function private.qty_number(text) from public, anon, authenticated;

-- Set (or clear, with null) what was paid for a pantry item. Also remembered as the household's last price.
create or replace function public.set_pantry_price(p_item uuid, p_cents int)
returns void language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);
  if p_cents is not null and (p_cents < 0 or p_cents > 100000) then raise exception 'That price looks off'; end if;
  update public.pantry_items set value_cents = p_cents, value_paid = p_cents is not null where id = p_item;
  if p_cents is not null and p_cents > 0 then
    insert into public.household_item_prices(household_id, ingredient_id, last_paid_cents)
    values (p.household_id, p.ingredient_id, p_cents)
    on conflict (household_id, ingredient_id) do update set last_paid_cents = excluded.last_paid_cents, updated_at = now();
  end if;
end $$;
revoke all on function public.set_pantry_price(uuid, int) from public, anon;
grant execute on function public.set_pantry_price(uuid, int) to authenticated;

-- Price shown on each pantry item: paid, or the estimate and where it came from.
create or replace function public.pantry_values(p_household uuid)
returns table(item_id uuid, cents int, basis text) language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.assert_member(p_household);
  return query
    select p.id, coalesce(p.value_cents, e.cents), case when p.value_paid then 'paid' else coalesce(e.basis, 'aisle') end
    from public.pantry_items p
    cross join lateral private.estimate_value(p.household_id, p.ingredient_id) e
    where p.household_id = p_household;
end $$;
revoke all on function public.pantry_values(uuid) from public, anon;
grant execute on function public.pantry_values(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 2. The log
-- ---------------------------------------------------------------------
create table if not exists public.pantry_uses (
  id bigint generated always as identity primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  how text not null check (how in ('used', 'tossed')),
  value_cents int not null check (value_cents >= 0),
  paid boolean not null default false,       -- price from what was paid, not an estimate
  rescued boolean not null default false,    -- used within SOON_DAYS (3) of its use-by date, or after it, not on the day it was added
  partial boolean not null default false,    -- some of it; the rest stayed in the pantry
  used_by uuid references auth.users(id) on delete set null default auth.uid(),
  used_at timestamptz not null default now()
);
create index if not exists pantry_uses_household_idx on public.pantry_uses(household_id, used_at);
create index if not exists pantry_uses_ingredient_idx on public.pantry_uses(ingredient_id);
create index if not exists pantry_uses_used_by_idx on public.pantry_uses(used_by);
alter table public.pantry_uses enable row level security;
drop policy if exists "members select" on public.pantry_uses;
drop policy if exists "no guest accounts" on public.pantry_uses;
-- Written only by use_pantry_item; members can read their household's log.
create policy "members select" on public.pantry_uses for select to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.pantry_uses as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.pantry_uses from anon, authenticated;
grant select on public.pantry_uses to authenticated;

-- Use an item: same results as before ('kept', 'used' or 'restocked'), now logged with its value.
create or replace function public.use_pantry_item(p_item uuid, p_left text default null, p_how text default 'used')
returns text language plpgsql security definer set search_path = ''
as $$
declare p public.pantry_items; is_staple boolean; v int; was_paid boolean; old_n numeric; new_n numeric; share int;
  is_rescue boolean; how text := case when p_how = 'tossed' then 'tossed' else 'used' end;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  select * into p from public.pantry_items where id = p_item;
  if p.id is null then raise exception 'Item not found'; end if;
  perform private.assert_member(p.household_id);

  if p.value_cents is not null then v := p.value_cents; was_paid := p.value_paid;
  else select e.cents into v from private.estimate_value(p.household_id, p.ingredient_id) e; was_paid := false;
  end if;
  v := coalesce(v, 0);
  -- On the Use soon shelf (due within 3 days, or past its date) when it was used: saved from the bin.
  -- Not counted on the day it came home, so fresh fish or chicken cooked the day it's bought isn't a "rescue".
  is_rescue := how = 'used' and p.expires_on is not null and p.expires_on <= current_date + 3
               and coalesce(p.expiry_basis, 'estimate') <> 'frozen' and p.created_at < date_trunc('day', now());

  if nullif(btrim(coalesce(p_left, '')), '') is not null then
    if char_length(p_left) > 40 then raise exception 'Keep the amount short'; end if;
    old_n := private.qty_number(p.quantity);
    new_n := private.qty_number(p_left);
    if old_n > 0 and new_n is not null and new_n < old_n then
      share := round(v * (old_n - new_n) / old_n);
      insert into public.pantry_uses(household_id, ingredient_id, how, value_cents, paid, rescued, partial)
        values (p.household_id, p.ingredient_id, how, share, was_paid, is_rescue, true);
      update public.pantry_items set quantity = btrim(p_left), value_cents = greatest(0, v - share), value_paid = was_paid
        where id = p_item;
    else
      update public.pantry_items set quantity = btrim(p_left) where id = p_item;
    end if;
    return 'kept';
  end if;

  insert into public.pantry_uses(household_id, ingredient_id, how, value_cents, paid, rescued)
    values (p.household_id, p.ingredient_id, how, v, was_paid, is_rescue);
  delete from public.pantry_items where id = p_item;
  if how = 'tossed' then
    update public.pantry_runouts set how = 'tossed' where household_id = p.household_id and ingredient_id = p.ingredient_id;
  end if;
  select exists (select 1 from public.household_staples s where s.household_id = p.household_id and s.ingredient_id = p.ingredient_id)
    into is_staple;
  if is_staple
     and not exists (select 1 from public.pantry_items o where o.household_id = p.household_id and o.ingredient_id = p.ingredient_id)
     and not exists (select 1 from public.shopping_items l where l.household_id = p.household_id and l.ingredient_id = p.ingredient_id) then
    insert into public.shopping_items(household_id, ingredient_id, quantity, for_recipe, added_by)
    select p.household_id, p.ingredient_id, s.quantity, 'staple', auth.uid()
    from public.household_staples s where s.household_id = p.household_id and s.ingredient_id = p.ingredient_id;
    return 'restocked';
  end if;
  return 'used';
end $$;
revoke all on function public.use_pantry_item(uuid, text, text) from public, anon;
grant execute on function public.use_pantry_item(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Receipts carry prices
-- ---------------------------------------------------------------------
-- p_items: [{ name, quantity, wrote, brand, shelf_life_days, price_cents }]; price_cents is optional.
create or replace function public.add_receipt_items(p_household uuid, p_store text, p_items jsonb, p_inbox uuid default null)
returns int language plpgsql security definer set search_path = ''
as $$
declare it jsonb; v_name text; v_wrote text; v_brand text; v_store text := nullif(btrim(coalesce(p_store, '')), ''); pid uuid; iid bigint; n int := 0;
  v_cents int;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 150 then raise exception 'Too many items on one receipt'; end if;
  v_store := left(v_store, 60);
  for it in select * from jsonb_array_elements(p_items) loop
    v_name := lower(btrim(coalesce(it->>'name', '')));
    continue when v_name = '';
    pid := public.add_to_pantry(p_household, v_name, nullif(btrim(coalesce(it->>'quantity', '')), ''), null,
                                nullif(it->>'shelf_life_days', '')::int);
    select ingredient_id into iid from public.pantry_items where id = pid;
    v_wrote := left(btrim(coalesce(it->>'wrote', '')), 120);
    if v_wrote <> '' and lower(v_wrote) <> v_name then
      insert into public.receipt_names(household_id, store, wrote, name)
      values (p_household, lower(coalesce(v_store, '')), lower(v_wrote), left(v_name, 120))
      on conflict (household_id, store, wrote) do update set name = excluded.name, updated_at = now();
    end if;
    v_brand := left(nullif(btrim(coalesce(it->>'brand', '')), ''), 60);
    if v_store is not null or v_brand is not null then
      insert into public.household_item_prefs(household_id, ingredient_id, brand, store)
      values (p_household, iid, v_brand, v_store)
      on conflict (household_id, ingredient_id) do update
        set brand = coalesce(household_item_prefs.brand, excluded.brand),
            store = coalesce(household_item_prefs.store, excluded.store);
    end if;
    v_cents := case when jsonb_typeof(it->'price_cents') = 'number' then round((it->>'price_cents')::numeric)::int end;
    if v_cents between 1 and 100000 then perform public.set_pantry_price(pid, v_cents); end if;
    n := n + 1;
  end loop;
  if p_inbox is not null then
    update public.receipt_inbox set status = 'added', done_at = now() where id = p_inbox and household_id = p_household;
  end if;
  return n;
end $$;
revoke execute on function public.add_receipt_items(uuid, text, jsonb, uuid) from public, anon;
grant execute on function public.add_receipt_items(uuid, text, jsonb, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. The totals
-- ---------------------------------------------------------------------
-- Months are New York months (the database runs on America/New_York).
create or replace function public.food_savings(p_household uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare m0 timestamptz := date_trunc('month', now()); m1 timestamptz := date_trunc('month', now()) - interval '1 month';
  r jsonb;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  select jsonb_build_object(
    'month', to_char(m0, 'YYYY-MM'),
    'used_cents',     coalesce(sum(value_cents) filter (where used_at >= m0 and how = 'used'), 0),
    'used_items',     count(*) filter (where used_at >= m0 and how = 'used' and not partial),
    'rescued_cents',  coalesce(sum(value_cents) filter (where used_at >= m0 and rescued), 0),
    'rescued_items',  count(*) filter (where used_at >= m0 and rescued and not partial),
    'tossed_cents',   coalesce(sum(value_cents) filter (where used_at >= m0 and how = 'tossed'), 0),
    'tossed_items',   count(*) filter (where used_at >= m0 and how = 'tossed' and not partial),
    'paid_cents',     coalesce(sum(value_cents) filter (where used_at >= m0 and how = 'used' and paid), 0),
    'today_cents',    coalesce(sum(value_cents) filter (where used_at >= date_trunc('day', now()) and how = 'used'), 0),
    'last_month_used_cents',   coalesce(sum(value_cents) filter (where used_at >= m1 and used_at < m0 and how = 'used'), 0),
    'last_month_tossed_cents', coalesce(sum(value_cents) filter (where used_at >= m1 and used_at < m0 and how = 'tossed'), 0),
    'all_used_cents',    coalesce(sum(value_cents) filter (where how = 'used'), 0),
    'all_rescued_cents', coalesce(sum(value_cents) filter (where rescued), 0),
    'since', min(used_at))
  into r
  from public.pantry_uses where household_id = p_household;
  return r;
end $$;
revoke all on function public.food_savings(uuid) from public, anon;
grant execute on function public.food_savings(uuid) to authenticated;

-- Other people in the household see the total move
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pantry_uses') then
    alter publication supabase_realtime add table public.pantry_uses;
  end if;
end $$;
