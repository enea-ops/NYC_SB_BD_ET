-- Remove the old "Pantry Pal" name from the database: the app is Tote & Table.
-- Safe on a fresh database too, where the earlier migrations already use the new names.

-- 1. The source for recipes written for the app gets a new id and credit line.
insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes)
values ('tote-and-table-original','Tote & Table Kitchen','Tote & Table',null,'Original recipe written for Tote & Table',null,true,false,false,
        'Written for this app, not copied from any website. Nutrition and cost are estimates.')
on conflict (id) do update set name = excluded.name, publisher = excluded.publisher, license = excluded.license;

update public.recipes set source_id = 'tote-and-table-original' where source_id = 'pantry-pal-original';
delete from public.recipe_sources where id = 'pantry-pal-original';

update public.recipe_sources set name = 'Tote & Table AI chef' where id = 'ai-generated';
update public.recipe_sources set notes = replace(notes, 'Pantry Pal', 'Tote & Table') where notes like '%Pantry Pal%';

-- 2. The catalog loader defaults to the new source id (keeps the live function body, swaps only the id).
do $$
declare def text;
begin
  def := pg_get_functiondef('private.upsert_catalog_recipe(jsonb)'::regprocedure);
  if def like '%pantry-pal-original%' then
    execute replace(def, 'pantry-pal-original', 'tote-and-table-original');
  end if;
end $$;
revoke execute on function private.upsert_catalog_recipe(jsonb) from public, anon, authenticated;
