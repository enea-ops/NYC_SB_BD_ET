-- What's in season (batch 9 schema). Rows are seeded by supabase/library/build.mjs from seasonal.mjs.
--
-- seasonal_produce says when a catalog item is in season in a region (the Northeast, around New York City, for now):
-- the months it's around, the months it's at its best, and which of those months it comes out of storage rather
-- than the field. Citrus and a few other fruit aren't grown here but are at their best shipped in from warmer
-- states in winter (grown = 'shipped'). Everyday basics like onions and potatoes get an in-season tag but don't
-- make a recipe count as seasonal (basic = true).
--
-- recipe_in_season lists, for each recipe the caller can see and each season, the produce in it that peaks that
-- season, and whether the recipe is tagged for that season. A recipe shows under a season when it is tagged for it
-- or uses at least one non-basic, non-optional ingredient whose peak season it is.

create table public.seasonal_produce (
  ingredient_id bigint not null references public.ingredients(id) on delete cascade,
  region text not null default 'northeast' check (region in ('northeast')),
  months smallint[] not null check (cardinality(months) between 1 and 12 and months <@ array[1,2,3,4,5,6,7,8,9,10,11,12]::smallint[]),
  peak_months smallint[] not null check (cardinality(peak_months) >= 1 and peak_months <@ months),
  -- the season it counts toward for recipes: the one holding most of its peak months
  peak_season text not null check (peak_season in ('winter', 'spring', 'summer', 'autumn')),
  stored_months smallint[] not null default '{}' check (stored_months <@ months),
  grown text not null default 'local' check (grown in ('local', 'shipped')),
  basic boolean not null default false,
  note text check (note is null or length(note) <= 300),
  source text,
  primary key (ingredient_id, region)
);

alter table public.seasonal_produce enable row level security;
create policy "readable" on public.seasonal_produce for select to authenticated using (true);
create policy "no guest accounts" on public.seasonal_produce as restrictive for all to authenticated
  using (private.is_permanent_user()) with check (private.is_permanent_user());
revoke all on public.seasonal_produce from anon;
revoke insert, update, delete on public.seasonal_produce from authenticated;
grant select on public.seasonal_produce to authenticated;

create view public.recipe_in_season with (security_invoker = true) as
with s(season) as (values ('winter'), ('spring'), ('summer'), ('autumn'))
select r.id as recipe_id, s.season,
  s.season = any(r.seasons) as tagged,
  coalesce(array_agg(distinct i.name) filter (where p.ingredient_id is not null), '{}') as produce
from public.recipes r
cross join s
left join public.recipe_ingredients ri on ri.recipe_id = r.id and not ri.optional
left join public.seasonal_produce p on p.ingredient_id = ri.ingredient_id and p.region = 'northeast'
  and not p.basic and p.peak_season = s.season
left join public.ingredients i on i.id = p.ingredient_id
group by r.id, r.seasons, s.season
having s.season = any(r.seasons) or count(p.ingredient_id) > 0;

revoke all on public.recipe_in_season from anon;
grant select on public.recipe_in_season to authenticated;
