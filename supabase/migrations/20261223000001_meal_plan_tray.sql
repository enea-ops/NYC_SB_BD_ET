-- Meal plan tray: "Plan" on a recipe now drops it into an unscheduled tray on the meal plan,
-- and people drag it (or tap it, then tap a slot) onto a day and meal.
--
-- A tray entry is a meal_plan row with no day and no meal yet. Eating-out blocks are always
-- made for a specific slot, so only recipes can sit in the tray. RLS is unchanged: the
-- existing household member policies already cover reads, inserts, moves (updates) and deletes.
alter table public.meal_plan
  alter column day drop not null,
  alter column meal_type drop not null;

alter table public.meal_plan
  add constraint meal_plan_day_and_meal_together check ((day is null) = (meal_type is null)),
  add constraint meal_plan_tray_recipes_only check (day is not null or recipe_id is not null);

create index meal_plan_tray_idx on public.meal_plan(household_id, created_at) where day is null;
