-- Eating out: not every day is a cooking day.
--
--  * spots: a household's own guide to good local places (name, NYC neighborhood,
--    cuisine, price, favorite dishes, notes). Only members of that household can see
--    or change them. There is no address or GPS column: location is a neighborhood
--    from public.neighborhoods, like the rest of the app.
--  * meals_out: a log of meals eaten out, picked up or delivered. Amounts are optional
--    and only shown to people who switch on spending tracking (cooking_profiles.track_spending).
--    A receipt photo can live in the existing private receipts bucket under the
--    household's folder; receipt_path is checked against that folder.
--  * meal_plan: a slot can now be an "eating out" block (dine out, takeout, delivery or
--    leftovers) instead of a recipe, optionally pointing at one of the household's spots.
--  * Sharing a spot outside the household is a Community post of kind 'spot': a snapshot
--    made by publish_spot(), visible under the existing post privacy rules. Private notes,
--    ratings and the visit log are never copied into it.

-- ---------------------------------------------------------------------
-- The guide
-- ---------------------------------------------------------------------
create table public.spots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null default auth.uid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  neighborhood text references public.neighborhoods(slug),
  cuisine text check (char_length(btrim(cuisine)) between 1 and 40),
  kind text not null default 'restaurant'
    check (kind in ('restaurant','takeout','cafe','bakery','bar','deli','food_truck','market')),
  price smallint check (price between 1 and 4),
  status text not null default 'been' check (status in ('been','want_to_try')),
  favorite boolean not null default false,
  rating smallint check (rating between 1 and 5),
  dishes text[] not null default '{}' check (private.valid_labels(dishes, 12)),
  good_for text[] not null default '{}'
    check (good_for <@ array['kids','groups','date_night','quick_bite','late_night','outdoor','vegetarian','budget']::text[]),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);
create index spots_household_idx on public.spots(household_id, name);
create index spots_added_by_idx on public.spots(added_by);
create index spots_neighborhood_idx on public.spots(neighborhood);
create trigger spots_touch before update on public.spots
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
-- The log
-- ---------------------------------------------------------------------
create table public.meals_out (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  logged_by uuid references auth.users(id) on delete set null default auth.uid(),
  spot_id uuid,
  place text not null check (char_length(btrim(place)) between 1 and 80),
  day date not null default current_date,
  meal_type text not null default 'dinner' check (meal_type in ('breakfast','lunch','dinner','snack')),
  kind text not null default 'dine_in' check (kind in ('dine_in','takeout','delivery')),
  people smallint not null default 1 check (people between 1 and 50),
  -- [{name, quantity, price}] from a receipt or typed in; names and numbers only
  items jsonb not null default '[]'::jsonb
    check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60 and pg_column_size(items) <= 16000),
  subtotal numeric(10,2) check (subtotal >= 0),
  tax numeric(10,2) check (tax >= 0),
  tip numeric(10,2) check (tip >= 0),
  total numeric(10,2) check (total >= 0 and total < 100000),
  rating smallint check (rating between 1 and 5),
  notes text check (char_length(notes) <= 1000),
  receipt_path text check (receipt_path is null or receipt_path like household_id::text || '/%'),
  plan_id uuid unique references public.meal_plan(id) on delete set null,
  created_at timestamptz not null default now(),
  -- A spot from another household can't be linked. Deleting the spot keeps the log entry.
  foreign key (spot_id, household_id) references public.spots(id, household_id) on delete set null (spot_id)
);
create index meals_out_household_idx on public.meals_out(household_id, day desc);
create index meals_out_spot_idx on public.meals_out(spot_id);
create index meals_out_logged_by_idx on public.meals_out(logged_by);

-- ---------------------------------------------------------------------
-- Eating-out blocks in the meal planner
-- ---------------------------------------------------------------------
alter table public.meal_plan alter column recipe_id drop not null;
alter table public.meal_plan
  add column out_kind text check (out_kind in ('dine_out','takeout','delivery','leftovers')),
  add column spot_id uuid,
  add column note text check (char_length(note) <= 120),
  add constraint meal_plan_recipe_or_out check ((recipe_id is null) <> (out_kind is null)),
  add constraint meal_plan_spot_fk foreign key (spot_id, household_id)
    references public.spots(id, household_id) on delete set null (spot_id);
create index meal_plan_spot_idx on public.meal_plan(spot_id);

-- Linking a log entry to a plan slot: same household only.
create or replace function private.check_meal_out_plan()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.plan_id is not null and not exists (
    select 1 from public.meal_plan p where p.id = new.plan_id and p.household_id = new.household_id) then
    raise exception 'That plan slot belongs to another household';
  end if;
  return new;
end $$;
create trigger meals_out_plan_check before insert or update of plan_id, household_id on public.meals_out
  for each row execute function private.check_meal_out_plan();

-- ---------------------------------------------------------------------
-- Spending tracking is opt-in, per person
-- ---------------------------------------------------------------------
alter table public.cooking_profiles add column track_spending boolean not null default false;

-- ---------------------------------------------------------------------
-- RLS: household members only
-- ---------------------------------------------------------------------
alter table public.spots enable row level security;
alter table public.meals_out enable row level security;
do $$
declare t text;
begin
  foreach t in array array['spots','meals_out'] loop
    execute format('create policy "members select" on public.%I for select to authenticated using ((select private.is_member(household_id)))', t);
    execute format('create policy "members insert" on public.%I for insert to authenticated with check ((select private.is_member(household_id)))', t);
    execute format('create policy "members update" on public.%I for update to authenticated using ((select private.is_member(household_id))) with check ((select private.is_member(household_id)))', t);
    execute format('create policy "members delete" on public.%I for delete to authenticated using ((select private.is_member(household_id)))', t);
    execute format('create policy "no guest accounts" on public.%I as restrictive for all to authenticated '
                   'using ((select private.is_permanent_user())) with check ((select private.is_permanent_user()))', t);
  end loop;
end $$;
revoke all on public.spots, public.meals_out from anon;

-- Who logged a meal or added a spot stays fixed.
revoke update on public.spots, public.meals_out from authenticated;
grant update (name, neighborhood, cuisine, kind, price, status, favorite, rating, dishes, good_for, notes)
  on public.spots to authenticated;
grant update (spot_id, place, day, meal_type, kind, people, items, subtotal, tax, tip, total, rating, notes, receipt_path, plan_id)
  on public.meals_out to authenticated;

alter publication supabase_realtime add table public.spots, public.meals_out;

-- ---------------------------------------------------------------------
-- Sharing a spot to Community, and saving one you saw there
-- ---------------------------------------------------------------------
alter table public.posts drop constraint posts_kind_check;
alter table public.posts add constraint posts_kind_check check (kind in ('recipe','list','note','spot'));

-- Copies only the public facts about a place (no notes, rating or visit history).
create or replace function public.publish_spot(
  p_spot uuid, p_body text default null, p_tags text[] default '{}', p_audience text default 'followers')
returns uuid language plpgsql security definer set search_path = ''
as $$
declare me uuid := private.assert_profile(); s public.spots; nb text; pid uuid;
begin
  select * into s from public.spots where id = p_spot;
  if s.id is null or not private.is_member(s.household_id) then
    raise exception 'Pick one of your own spots to share';
  end if;
  select label into nb from public.neighborhoods where slug = s.neighborhood;
  insert into public.posts(author_id, kind, title, body, payload, tags, neighborhood, audience)
  values (me, 'spot', s.name, nullif(btrim(p_body), ''),
          jsonb_build_object('name', s.name, 'cuisine', s.cuisine, 'kind', s.kind, 'price', s.price,
                             'neighborhood', s.neighborhood, 'neighborhood_label', nb,
                             'dishes', to_jsonb(s.dishes), 'good_for', to_jsonb(s.good_for)),
          coalesce(array(select distinct lower(btrim(t)) from unnest(p_tags) t where btrim(t) <> ''), '{}'),
          s.neighborhood, coalesce(p_audience, 'followers'))
  returning id into pid;
  return pid;
end $$;
revoke execute on function public.publish_spot(uuid, text, text[], text) from public, anon;
grant execute on function public.publish_spot(uuid, text, text[], text) to authenticated;

-- Runs as the caller, so the post must be one they can see and the spot lands in their household.
create or replace function public.save_shared_spot(p_post uuid, p_household uuid)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare p jsonb; sid uuid;
begin
  select payload into p from public.posts where id = p_post and kind = 'spot';
  if p is null then raise exception 'That spot is not available'; end if;
  insert into public.spots(household_id, name, neighborhood, cuisine, kind, price, status, dishes, good_for)
  values (p_household, p->>'name', p->>'neighborhood', p->>'cuisine', coalesce(p->>'kind', 'restaurant'),
          (p->>'price')::smallint, 'want_to_try',
          coalesce(array(select jsonb_array_elements_text(p->'dishes')), '{}'),
          coalesce(array(select jsonb_array_elements_text(p->'good_for')), '{}'))
  returning id into sid;
  return sid;
end $$;
revoke execute on function public.save_shared_spot(uuid, uuid) from public, anon;
grant execute on function public.save_shared_spot(uuid, uuid) to authenticated;
