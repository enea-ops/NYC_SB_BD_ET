-- Bottles: a wine and spirits directory plus each household's own bottle tracker with tasting notes and ratings.
--   * bottle_kinds: red wine, bourbon, scotch, tequila... grouped into wine, spirit, beer and cider, and other.
--   * bottle_sources: where directory rows come from and how to credit them (open data only).
--   * bottle_producers / bottle_products: the shared directory (wineries, distilleries, brands, and bottles with
--     size, proof, age and barcode where the source has them). Read-only from the app; seeded by migrations.
--   * household_bottles: what a household has, has opened, has finished or wants, with price, where bought and a label
--     photo. A scanned barcode is kept here, so the next scan of the same bottle is instant.
--   * bottle_tastings: each person's dated notes and rating (half stars, 0.5 to 5) for a bottle.
--   * search_bottle_directory(): one search over producers and bottles.
-- Bottles are for adults 21 and over; the app asks once before showing this section.

-- ---------------------------------------------------------------- kinds
create table public.bottle_kinds (
  slug text primary key,
  label text not null,
  family text not null check (family in ('wine','spirit','beer_cider','other')),
  sort int not null default 0
);
insert into public.bottle_kinds(slug, label, family, sort) values
  ('red_wine', 'Red wine', 'wine', 1),
  ('white_wine', 'White wine', 'wine', 2),
  ('rose_wine', 'Rosé', 'wine', 3),
  ('sparkling_wine', 'Sparkling wine', 'wine', 4),
  ('dessert_wine', 'Dessert and fortified wine', 'wine', 5),
  ('bourbon', 'Bourbon', 'spirit', 10),
  ('rye', 'Rye whiskey', 'spirit', 11),
  ('scotch', 'Scotch whisky', 'spirit', 12),
  ('irish_whiskey', 'Irish whiskey', 'spirit', 13),
  ('japanese_whisky', 'Japanese whisky', 'spirit', 14),
  ('other_whiskey', 'Other whiskey', 'spirit', 15),
  ('tequila', 'Tequila', 'spirit', 16),
  ('mezcal', 'Mezcal', 'spirit', 17),
  ('rum', 'Rum', 'spirit', 18),
  ('gin', 'Gin', 'spirit', 19),
  ('vodka', 'Vodka', 'spirit', 20),
  ('brandy', 'Brandy and cognac', 'spirit', 21),
  ('liqueur', 'Liqueur and amaro', 'spirit', 22),
  ('other_spirit', 'Other spirit', 'spirit', 23),
  ('beer', 'Beer', 'beer_cider', 30),
  ('cider', 'Cider', 'beer_cider', 31),
  ('sake', 'Sake', 'other', 40),
  ('other', 'Other', 'other', 41);

-- ---------------------------------------------------------------- sources
create table public.bottle_sources (
  id text primary key,
  name text not null,
  license text not null,
  url text,
  credit text not null
);
insert into public.bottle_sources(id, name, license, url, credit) values
  ('iowa-abd', 'Iowa Liquor Products', 'CC BY 4.0', 'https://data.iowa.gov/',
   'Spirits list from the Iowa Alcoholic Beverages Division, Iowa Liquor Products open data (CC BY 4.0).'),
  ('wikidata', 'Wikidata', 'CC0 1.0', 'https://www.wikidata.org/',
   'Wineries, distilleries and brands from Wikidata (CC0).'),
  ('open-food-facts', 'Open Food Facts', 'ODbL 1.0', 'https://world.openfoodfacts.org/',
   'Barcode details from Open Food Facts (Open Database License).'),
  ('tote-and-table', 'Tote & Table', 'Original', null, 'Added by Tote & Table.');

-- ---------------------------------------------------------------- directory
create table public.bottle_producers (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 200),
  family text not null check (family in ('wine','spirit','beer_cider','other')),
  country text check (char_length(country) <= 80),
  region text check (char_length(region) <= 120),
  wikidata_id text unique check (wikidata_id ~ '^Q[0-9]+$'),
  source_id text not null references public.bottle_sources(id),
  unique (family, name)
);
create index bottle_producers_name_idx on public.bottle_producers(lower(name) text_pattern_ops);
create index bottle_producers_source_idx on public.bottle_producers(source_id);

create table public.bottle_products (
  id bigint generated always as identity primary key,
  producer_id bigint references public.bottle_producers(id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  kind text not null references public.bottle_kinds(slug),
  size_ml int check (size_ml between 20 and 20000),
  proof numeric(5,1) check (proof between 0 and 200),
  age_years smallint check (age_years between 0 and 100),
  barcode text check (barcode is null or private.valid_barcode(barcode)),
  source_id text not null references public.bottle_sources(id),
  source_ref text not null check (char_length(source_ref) between 1 and 80),
  unique (source_id, source_ref)
);
create index bottle_products_name_idx on public.bottle_products(lower(name) text_pattern_ops);
create index bottle_products_barcode_idx on public.bottle_products(barcode) where barcode is not null;
create index bottle_products_producer_idx on public.bottle_products(producer_id);
create index bottle_products_kind_idx on public.bottle_products(kind);
create index bottle_products_source_idx on public.bottle_products(source_id);

do $$
declare t text;
begin
  foreach t in array array['bottle_kinds','bottle_sources','bottle_producers','bottle_products'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "readable" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "no guest accounts" on public.%I as restrictive for all to authenticated
                      using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- a household's bottles
create table public.household_bottles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  product_id bigint references public.bottle_products(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  producer text check (char_length(producer) <= 200),
  kind text not null references public.bottle_kinds(slug),
  style text check (char_length(style) <= 120),           -- grape, blend or mash bill: "Pinot Noir", "high-rye"
  vintage smallint check (vintage between 1800 and 2100),
  age_years smallint check (age_years between 0 and 100),
  region text check (char_length(region) <= 120),
  country text check (char_length(country) <= 80),
  size_ml int check (size_ml between 20 and 20000),
  abv numeric(4,1) check (abv between 0 and 100),
  barcode text check (barcode is null or private.valid_barcode(barcode)),
  status text not null default 'have' check (status in ('have','open','finished','wishlist')),
  quantity smallint not null default 1 check (quantity between 0 and 999),
  price_cents int check (price_cents between 0 and 100000000),
  bought_where text check (char_length(bought_where) <= 120),
  bought_on date,
  opened_on date,
  finished_on date,
  label_photo text check (label_photo is null or label_photo like household_id::text || '/%'),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index household_bottles_household_idx on public.household_bottles(household_id, status);
create index household_bottles_barcode_idx on public.household_bottles(household_id, barcode) where barcode is not null;
create index household_bottles_product_idx on public.household_bottles(product_id);
create index household_bottles_added_by_idx on public.household_bottles(added_by);
create index household_bottles_kind_idx on public.household_bottles(kind);

create table public.bottle_tastings (
  id uuid primary key default gen_random_uuid(),
  bottle_id uuid not null references public.household_bottles(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rating numeric(2,1) check (rating between 0.5 and 5 and rating * 2 = round(rating * 2)),
  notes text check (char_length(notes) <= 4000),
  nose text check (char_length(nose) <= 400),
  palate text check (char_length(palate) <= 400),
  finish text check (char_length(finish) <= 400),
  tasted_on date not null default current_date,
  created_at timestamptz not null default now(),
  check (rating is not null or coalesce(notes, nose, palate, finish) is not null)
);
create index bottle_tastings_bottle_idx on public.bottle_tastings(bottle_id, tasted_on desc);
create index bottle_tastings_household_idx on public.bottle_tastings(household_id);
create index bottle_tastings_user_idx on public.bottle_tastings(user_id);

-- A tasting always belongs to the bottle's household
create or replace function private.tasting_household() returns trigger
language plpgsql set search_path = ''
as $$
begin
  select b.household_id into new.household_id from public.household_bottles b where b.id = new.bottle_id;
  if new.household_id is null then raise exception 'Bottle not found'; end if;
  return new;
end $$;
create trigger bottle_tastings_household before insert or update of bottle_id on public.bottle_tastings
  for each row execute function private.tasting_household();

-- private.touch_updated_at() comes from the social migration
create trigger household_bottles_touch before update on public.household_bottles
  for each row execute function private.touch_updated_at();

alter table public.household_bottles enable row level security;
create policy "members select" on public.household_bottles for select to authenticated
  using ((select private.is_member(household_id)));
create policy "members insert" on public.household_bottles for insert to authenticated
  with check ((select private.is_member(household_id)) and added_by = (select auth.uid()));
create policy "members update" on public.household_bottles for update to authenticated
  using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)));
create policy "members delete" on public.household_bottles for delete to authenticated
  using ((select private.is_member(household_id)));
create policy "no guest accounts" on public.household_bottles as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.household_bottles from anon;
grant select, insert, update, delete on public.household_bottles to authenticated;

-- Everyone in the household sees every tasting; you can only write, change or delete your own.
alter table public.bottle_tastings enable row level security;
create policy "members select" on public.bottle_tastings for select to authenticated
  using ((select private.is_member(household_id)));
create policy "own insert" on public.bottle_tastings for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member(household_id)));
create policy "own update" on public.bottle_tastings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.is_member(household_id)));
create policy "own delete" on public.bottle_tastings for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "no guest accounts" on public.bottle_tastings as restrictive for all to authenticated
  using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()));
revoke all on public.bottle_tastings from anon;
grant select, insert, update, delete on public.bottle_tastings to authenticated;

-- ---------------------------------------------------------------- search
-- Bottles and producers whose name starts with, or contains, the words typed. Starts-with matches come first.
create or replace function public.search_bottle_directory(p_query text, p_family text default null, p_limit int default 30)
returns table (kind_of text, id bigint, name text, producer text, kind text, family text, size_ml int, proof numeric,
               age_years smallint, barcode text, country text, region text, source_id text)
language sql stable security invoker set search_path = ''
as $$
  with q as (select replace(replace(replace(lower(btrim(coalesce(p_query, ''))), '\', ''), '%', ''), '_', '') as s),
  hits as (
    select 'bottle'::text as kind_of, p.id, p.name, pr.name as producer, p.kind, k.family, p.size_ml, p.proof, p.age_years,
           p.barcode, pr.country, pr.region, p.source_id,
           case when lower(p.name) like q.s || '%' then 0 else 1 end as rank
    from public.bottle_products p
    join public.bottle_kinds k on k.slug = p.kind
    left join public.bottle_producers pr on pr.id = p.producer_id, q
    where char_length(q.s) >= 2 and (p_family is null or k.family = p_family)
      and (lower(p.name) like '%' || q.s || '%' or lower(coalesce(pr.name, '')) like '%' || q.s || '%')
    union all
    select 'producer', pr.id, pr.name, null, null, pr.family, null, null, null, null, pr.country, pr.region, pr.source_id,
           case when lower(pr.name) like q.s || '%' then 0 when lower(pr.name) like '%' || q.s || '%' then 1 else 2 end
    from public.bottle_producers pr, q
    where char_length(q.s) >= 2 and (p_family is null or pr.family = p_family)
      and (lower(pr.name) like '%' || q.s || '%'       -- or by place: "Islay", "Napa", "Kentucky"
           or lower(coalesce(pr.region, '')) like '%' || q.s || '%' or lower(coalesce(pr.country, '')) like q.s || '%')
  )
  select kind_of, id, name, producer, kind, family, size_ml, proof, age_years, barcode, country, region, source_id
  from hits order by rank, char_length(name), name
  limit greatest(1, least(coalesce(p_limit, 30), 100))
$$;
revoke execute on function public.search_bottle_directory(text, text, int) from public, anon;
grant execute on function public.search_bottle_directory(text, text, int) to authenticated;
