-- Barcode scanning for the pantry.
--
-- 1. barcode_products: a shared cache of product facts looked up by barcode (UPC/EAN) from Open Food Facts.
--    Written only by the product-lookup Edge Function (service role), so nobody can plant bad data for others.
--    Readable by signed-in people. Open Food Facts data is ODbL: the app credits it wherever it's shown.
-- 2. household_barcodes: what a household has said a barcode is: which pantry item it counts as, plus the
--    product name, brand, size and ingredient list. Filled from the lookup, or typed in when the product isn't
--    in Open Food Facts. The next scan of the same barcode is instant and needs no lookup.
-- 3. pantry_items.barcode: the barcode (SKU) of the package that was scanned in.
-- 4. add_scanned_item(): adds a scanned product to the pantry or the market list and remembers the barcode.

-- A barcode is 8 to 14 digits (EAN-8, UPC-E expanded, UPC-A, EAN-13, GTIN-14).
create or replace function private.valid_barcode(b text) returns boolean language sql immutable set search_path = ''
as $$ select b ~ '^[0-9]{8,14}$' $$;

-- ---------------------------------------------------------------------
-- 1. Shared lookup cache
-- ---------------------------------------------------------------------
create table if not exists public.barcode_products (
  barcode text primary key check (private.valid_barcode(barcode)),
  found boolean not null,                 -- false: Open Food Facts doesn't know it (cached so we don't keep asking)
  name text check (char_length(name) <= 200),
  brand text check (char_length(brand) <= 200),
  size text check (char_length(size) <= 80),            -- as printed, e.g. "16 oz (454 g)"
  ingredients_text text check (char_length(ingredients_text) <= 4000),
  allergens text[] not null default '{}',              -- Open Food Facts tags without the "en:" prefix
  categories text[] not null default '{}',             -- same, used to guess the pantry item
  image_url text check (image_url ~ '^https://'),
  source text not null default 'openfoodfacts' check (source in ('openfoodfacts')),
  fetched_at timestamptz not null default now()
);
alter table public.barcode_products enable row level security;
drop policy if exists "signed in read" on public.barcode_products;
create policy "signed in read" on public.barcode_products for select to authenticated
  using ((select private.is_permanent_user()));
revoke all on public.barcode_products from anon, authenticated;
grant select on public.barcode_products to authenticated;

-- ---------------------------------------------------------------------
-- 2. A household's own barcodes
-- ---------------------------------------------------------------------
create table if not exists public.household_barcodes (
  household_id uuid not null references public.households(id) on delete cascade,
  barcode text not null check (private.valid_barcode(barcode)),
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  product_name text check (char_length(product_name) between 1 and 200),
  brand text check (char_length(brand) between 1 and 200),
  size text check (char_length(size) between 1 and 80),
  ingredients_text text check (char_length(ingredients_text) between 1 and 4000),
  updated_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (household_id, barcode)
);
create index if not exists household_barcodes_ingredient_idx on public.household_barcodes(ingredient_id);
create index if not exists household_barcodes_updated_by_idx on public.household_barcodes(updated_by);
alter table public.household_barcodes enable row level security;

drop policy if exists "members select" on public.household_barcodes;
drop policy if exists "members delete" on public.household_barcodes;
drop policy if exists "no guest accounts" on public.household_barcodes;
create policy "members select" on public.household_barcodes for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members delete" on public.household_barcodes for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.household_barcodes as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
-- Inserts and updates go through add_scanned_item, which tidies the values and checks the item.
revoke all on public.household_barcodes from anon, authenticated;
grant select, delete on public.household_barcodes to authenticated;

-- ---------------------------------------------------------------------
-- 3. The scanned package's barcode on the pantry item
-- ---------------------------------------------------------------------
alter table public.pantry_items add column if not exists barcode text check (barcode is null or private.valid_barcode(barcode));

-- ---------------------------------------------------------------------
-- 4. Add a scanned product
-- ---------------------------------------------------------------------
-- p_name is the pantry item it counts as ("spaghetti"); the product fields describe the package
-- ("Barilla Spaghetti No. 5", "Barilla", "16 oz"). p_to is 'pantry' or 'list'.
-- When the household has no brand saved for the item yet, the product's brand is saved as its brand.
create or replace function public.add_scanned_item(p_household uuid, p_barcode text, p_name text,
  p_quantity text default null, p_product_name text default null, p_brand text default null,
  p_size text default null, p_ingredients_text text default null, p_to text default 'pantry')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  code text := btrim(coalesce(p_barcode, ''));
  pn text := nullif(left(btrim(coalesce(p_product_name, '')), 200), '');
  br text := nullif(left(btrim(coalesce(p_brand, '')), 200), '');
  sz text := nullif(left(btrim(coalesce(p_size, '')), 80), '');
  it text := nullif(left(btrim(coalesce(p_ingredients_text, '')), 4000), '');
  iid bigint; rid uuid;
begin
  if not private.is_permanent_user() then raise exception 'Sign in with an account first' using errcode = '42501'; end if;
  perform private.assert_member(p_household);
  if not private.valid_barcode(code) then raise exception 'That barcode doesn''t look right: it should be 8 to 14 digits'; end if;
  if nullif(btrim(coalesce(p_name, '')), '') is null then raise exception 'Say what this is, e.g. spaghetti'; end if;
  if char_length(btrim(p_name)) > 80 then raise exception 'Keep the item name short'; end if;
  if char_length(coalesce(p_quantity, '')) > 40 then raise exception 'Keep the amount short'; end if;
  if p_to not in ('pantry', 'list') then raise exception 'Add it to the pantry or the list'; end if;

  if p_to = 'pantry' then
    rid := public.add_to_pantry(p_household, btrim(p_name), nullif(btrim(coalesce(p_quantity, '')), ''));
    update public.pantry_items set barcode = code where id = rid returning ingredient_id into iid;
  else
    rid := public.add_to_list(p_household, btrim(p_name), nullif(btrim(coalesce(p_quantity, '')), ''), 'scanned');
    select ingredient_id into iid from public.shopping_items where id = rid;
  end if;

  insert into public.household_barcodes(household_id, barcode, ingredient_id, product_name, brand, size, ingredients_text, updated_by, updated_at)
    values (p_household, code, iid, pn, br, sz, it, auth.uid(), now())
  on conflict (household_id, barcode) do update set ingredient_id = excluded.ingredient_id,
    product_name = coalesce(excluded.product_name, public.household_barcodes.product_name),
    brand = coalesce(excluded.brand, public.household_barcodes.brand),
    size = coalesce(excluded.size, public.household_barcodes.size),
    ingredients_text = coalesce(excluded.ingredients_text, public.household_barcodes.ingredients_text),
    updated_by = excluded.updated_by, updated_at = excluded.updated_at;

  if br is not null and not exists (select 1 from public.household_item_prefs p where p.household_id = p_household and p.ingredient_id = iid) then
    insert into public.household_item_prefs(household_id, ingredient_id, brand) values (p_household, iid, left(br, 60));
  end if;
  return rid;
end $$;

revoke all on function public.add_scanned_item(uuid, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.add_scanned_item(uuid, text, text, text, text, text, text, text, text) to authenticated;
revoke all on function private.valid_barcode(text) from public, anon;
grant execute on function private.valid_barcode(text) to authenticated, service_role;
