-- Store product finder: named products a market sells, each linked to the generic catalog item it stands for.
--
-- Recipes keep using generic items ("frozen soup dumplings"). This table says which product at a given store
-- fits that item, in the plain factual sense of "made with": the product name and a short description in our
-- own words. Nothing here is copied from a store's website or packaging, there are no store photos or logos,
-- and Tote & Table isn't affiliated with any store. Lineups change, so the app tells people to check the shelf.
-- Rows are seeded by supabase/library/build.mjs (batch 8).

create table public.market_products (
  id bigint generated always as identity primary key,
  market text not null references public.markets(slug),
  product_name text not null check (length(product_name) between 2 and 120),
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  section text not null check (section in ('frozen', 'fresh_prepared', 'bakery', 'cheese', 'dairy_eggs', 'dips_sauces',
    'produce', 'meat_seafood_plant', 'pantry', 'snacks_sweets', 'beverages')),
  note text check (note is null or length(note) <= 300),
  seasonal boolean not null default false,
  sort int not null default 0,
  unique (market, product_name)
);
create index market_products_ingredient_idx on public.market_products(ingredient_id);

alter table public.market_products enable row level security;
create policy "readable" on public.market_products for select to authenticated using (true);
create policy "no guest accounts" on public.market_products as restrictive for all to authenticated
  using (private.is_permanent_user()) with check (private.is_permanent_user());
revoke insert, update, delete on public.market_products from anon, authenticated;
grant select on public.market_products to authenticated;

-- Add one store product to the household's market list as its generic item, noting the product name.
-- Returns 1 when added, 0 when the item is already on the list.
create or replace function public.add_market_product_to_list(p_household uuid, p_product bigint)
returns int language plpgsql security definer set search_path = ''
as $$
declare p record; n int := 0;
begin
  perform private.assert_member(p_household);
  select mp.ingredient_id, mp.product_name, m.name as market into p
    from public.market_products mp join public.markets m on m.slug = mp.market
   where mp.id = p_product;
  if p.ingredient_id is null then raise exception 'Product not found'; end if;
  insert into public.shopping_items(household_id, ingredient_id, for_recipe, added_by)
  select p_household, p.ingredient_id, left(p.market || ': ' || p.product_name, 200), auth.uid()
  where not exists (select 1 from public.shopping_items s where s.household_id = p_household and s.ingredient_id = p.ingredient_id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.add_market_product_to_list(uuid, bigint) from public, anon;
grant execute on function public.add_market_product_to_list(uuid, bigint) to authenticated;

-- "Ready to cook" now also covers pre-marinated meats from the meat case, not only oven-ready pans.
update public.hack_bases set label = 'Ready to cook',
  blurb = 'Oven-ready pans and pre-marinated meats: the seasoning is done, you just cook it and add a side.'
where slug = 'ready_to_cook';

-- Meals are now listed under a store only when it carries every store-bought item (see supabase/library/markets.mjs),
-- and the general option is a filter of its own, so name it for what it is.
update public.markets set name = 'Most supermarkets',
  note = 'Typical full-service supermarkets with a deli and hot case; most sell whole rotisserie chickens.'
where slug = 'any_supermarket';
update public.markets set note = 'Its own frozen and refrigerated lineup, no deli counter and no hot rotisserie chickens; items come and go.'
where slug = 'trader_joes';
update public.markets set note = 'Hot rotisserie chickens are sold at most locations, and the prepared foods case has oven-ready Gold Pan meals in their own pans (a Wegmans line).'
where slug = 'wegmans';
update public.markets set note = 'Rotating store-brand frozen and refrigerated meals at low prices; no hot case, so no hot rotisserie chickens.'
where slug = 'aldi';
