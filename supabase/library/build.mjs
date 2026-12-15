// Builds the recipe library seed migrations.
// Usage: node supabase/library/build.mjs [output-dir/]
// Every recipe goes through private.upsert_catalog_recipe, so re-running is idempotent
// (recipes are matched by title). The last part of each batch ends with private.library_issues() checks.
//
// Batch 1 (migrations 20261215000007-10, already applied): ingredients.mjs + recipes.mjs.
// Batch 2 (migrations 20261216000011-15): ingredients2.mjs + recipes_usda.mjs + recipes_more*.mjs.
// Batch 1 output must stay byte-for-byte identical, so add new data to batch 2 files only.
import { writeFileSync } from "node:fs";
import { ingredients as ingredients1 } from "./ingredients.mjs";
import { recipes as recipes1 } from "./recipes.mjs";
import { ingredients as ingredients2 } from "./ingredients2.mjs";
import { recipes as usdaRecipes } from "./recipes_usda.mjs";
import { recipes as more1 } from "./recipes_more1.mjs";
import { recipes as more2 } from "./recipes_more2.mjs";
import { recipes as more3 } from "./recipes_more3.mjs";

const recipes2 = [...usdaRecipes, ...more1, ...more2, ...more3];
const allIngredients = [...ingredients1, ...ingredients2];
const allRecipes = [...recipes1, ...recipes2];

// Output is split into several migrations so each stays small enough to apply through the Supabase API.
const outDir = process.argv[2] ?? new URL("../migrations/", import.meta.url).pathname;
const PARTS = ["20261215000007_recipe_library_ingredients", "20261215000008_recipe_library_recipes_1",
  "20261215000009_recipe_library_recipes_2", "20261215000010_recipe_library_recipes_3"];
const PARTS2 = ["20261216000011_recipe_library_more_ingredients", "20261216000012_recipe_library_more_recipes_1",
  "20261216000013_recipe_library_more_recipes_2", "20261216000014_recipe_library_more_recipes_3",
  "20261216000015_recipe_library_more_recipes_4"];
const COLLECTED = "2026-12-15";
const CDC = "CDC Infant & Toddler Nutrition: foods and drinks to avoid or limit, choking hazards, and introducing solid foods (https://www.cdc.gov/infant-toddler-nutrition/), checked 2026-12-15";
const BABY_EXCLUDE = ["honey", "added salt", "added sugar", "cow's milk as a drink", "whole nuts", "whole grapes or berries"];

const q = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const errors = [];

// ---- validate ----
const names = new Set();
for (const [name] of allIngredients) {
  if (name !== name.toLowerCase().trim()) errors.push(`ingredient name not lowercase: ${name}`);
  if (names.has(name)) errors.push(`duplicate ingredient: ${name}`);
  names.add(name);
}
const titles = new Set();
const SLUGS = {
  cat: "breakfast lunch dinner snack drink dessert appetizer side soup_stew salad meal_prep batch_freezer sauce_condiment baking_bread holiday_seasonal special_occasion",
  aud: "infant_6_8 infant_9_11 toddler_12_24 preschool_2_5 child_6_12 teen_13_17 adult_18_64 older_65 family_friendly picky_eaters pregnant breastfeeding athletes busy_professionals students seniors cooking_for_one large_families",
  m: "air_fryer slow_cooker pressure_cooker oven_baked stovetop grilled roasted steamed boiled no_cook microwave one_pot sheet_pan",
  eq: "knife_board saucepan skillet stockpot sheet_pan baking_dish mixing_bowl whisk grater jar microwave blender food_processor steamer_basket dutch_oven loaf_pan cake_pan muffin_tin hand_mixer rolling_pin grill_pan air_fryer slow_cooker pressure_cooker wok",
  sea: "spring summer autumn winter",
  occ: "birthday christmas thanksgiving picnic lunchbox game_day date_night holiday",
  diets: "flexitarian mediterranean reduced_sodium",
};
const CUISINES = "american italian mexican chinese japanese indian thai mediterranean greek french caribbean african middle_eastern korean vietnamese british australian global".split(" ");
for (const r of allRecipes) {
  for (const [k, list] of Object.entries(SLUGS))
    for (const v of r[k] ?? []) if (!list.split(" ").includes(v)) errors.push(`${r.t}: unknown ${k} "${v}"`);
  if (!CUISINES.includes(r.cu)) errors.push(`${r.t}: unknown cuisine "${r.cu}"`);
  if (!["beginner", "easy", "intermediate", "advanced"].includes(r.sk)) errors.push(`${r.t}: unknown skill "${r.sk}"`);
  if (!r.aud.some((a) => !SLUGS.aud.split(" ").slice(8).includes(a))) errors.push(`${r.t}: needs a life-stage audience`);
}
for (const r of allRecipes) {
  if (titles.has(r.t.toLowerCase())) errors.push(`duplicate recipe: ${r.t}`);
  titles.add(r.t.toLowerCase());
  for (const [n] of r.ing) if (!names.has(n)) errors.push(`${r.t}: unknown ingredient "${n}"`);
  for (const k of ["cat", "aud", "cu", "sk", "prep", "cook", "sv", "cost", "m", "steps", "n"])
    if (r[k] === undefined) errors.push(`${r.t}: missing ${k}`);
  if (r.n && r.n.length !== 7) errors.push(`${r.t}: nutrition needs 7 values`);
  const infantAud = r.aud.some((a) => a.startsWith("infant_"));
  if (infantAud !== !!r.inf) errors.push(`${r.t}: infant audience and safety record must go together`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

// ---- SQL ----
const header = (what, batch = 1) => [
  batch === 1
    ? `-- Recipe library seed (${what}). GENERATED by supabase/library/build.mjs from ingredients.mjs and recipes.mjs.`
    : `-- Recipe library seed, batch 2 (${what}). GENERATED by supabase/library/build.mjs from ingredients2.mjs, recipes_usda.mjs and recipes_more*.mjs.`,
  "-- Do not edit by hand: change the .mjs files and rebuild. Recipes are upserted by title, so re-running is safe.",
  batch === 1
    ? "-- All recipes are originals written for Pantry Pal. Nutrition and cost are per-serving estimates."
    : "-- Originals written for Pantry Pal, plus recipes adapted from USDA Team Nutrition (credited per recipe). Nutrition and cost are per-serving estimates.",
  "",
];
const ingredientSQL = (ingredients, batch, preamble = []) => {
  const lines = [
    ...header("ingredients", batch),
    ...preamble,
    "-- Ingredients: insert new ones; refresh allergen/diet attributes on all of them (marks them reviewed)",
    "insert into public.ingredients(name, category, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
    ingredients
      .map(([n, cat, shelf, per, staple, emoji, a]) =>
        `  (${[q(n), q(cat), shelf, per, staple, q(emoji), q(a.a ?? null), !!a.sugar, !!a.alcohol, a.inf ?? "null", q(a.note ?? null), true].join(", ")})`)
      .join(",\n"),
    "on conflict (name) do update set",
    "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
    "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
    "",
    `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where name in (${ingredients.map(([n]) => q(n)).join(", ")}));`,
  ];
  const alg = [];
  for (const [n, , , , , , a] of ingredients) {
    for (const s of a.c ?? []) alg.push(`  (${q(n)}, ${q(s)}, 'contains')`);
    for (const s of a.m ?? []) alg.push(`  (${q(n)}, ${q(s)}, 'may_contain')`);
  }
  lines.push(
    "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
    "select i.id, v.allergen, v.level from (values",
    alg.join(",\n"),
    ") v(name, allergen, level) join public.ingredients i on i.name = v.name;",
    "",
  );
  return lines.join("\n");
};

const recipeLine = (r) => {
  const j = {
    title: r.t, description: r.d, emoji: r.e,
    categories: r.cat, audiences: [...new Set(r.aud)], cuisine: r.cu, skill: r.sk,
    prep: r.prep, cook: r.cook, rest: r.rest ?? 0, active: r.act ?? null, overnight: !!r.on,
    servings: r.sv, cost: r.cost, methods: r.m, equipment: r.eq ?? [],
    freezer: !!r.fz, make_ahead: !!r.ma, keeps_days: r.kd ?? null, storage: r.st ?? null,
    seasons: r.sea ?? [], occasions: r.occ ?? [], diets: r.diets ?? [], allergy_note: r.allergy_note ?? null,
    ingredients: r.ing.map(([n, qty = "", note = "", opt = false]) =>
      opt ? [n, qty, note, true] : note ? [n, qty, note] : qty ? [n, qty] : [n]),
    steps: r.steps, nutrition: r.n,
    source_id: r.source_id ?? "pantry-pal-original", source_url: r.source_url ?? null,
    source_author: r.source_author ?? null, attribution: r.attribution ?? null,
    modified: !!r.modified, collected_on: r.collected_on ?? COLLECTED,
  };
  if (r.inf) {
    j.infant = {
      min_age: r.inf.min, texture: r.inf.tex, choking: r.inf.choke, allergens: r.inf.alg,
      exclude: r.inf.exclude ?? BABY_EXCLUDE, storage: r.inf.store, reviewed_against: CDC,
    };
  }
  // Drop null / false / empty values (the upsert treats missing keys as defaults) to keep the seed small
  for (const k of Object.keys(j)) {
    const v = j[k];
    if (v === null || v === false || (Array.isArray(v) && v.length === 0) || (k === "rest" && v === 0)) delete j[k];
  }
  if (j.source_id === "pantry-pal-original") delete j.source_id;
  const body = JSON.stringify(j);
  if (body.includes("$r$")) throw new Error(`${r.t}: contains $r$`);
  return `select private.upsert_catalog_recipe($r$${body}$r$::jsonb);`;
};

const tail = [
  "",
  "-- Fail the migration if the library has data-quality or infant-safety problems",
  "do $$",
  "declare msg text;",
  "begin",
  "  select string_agg(title || ': ' || issue, E'\\n') into msg from private.library_issues();",
  "  if msg is not null then raise exception 'Recipe library issues:%', E'\\n' || msg; end if;",
  "end $$;",
  "",
];

const writeRecipes = (recipes, parts, batch) => {
  const lines = recipes.map(recipeLine);
  const n = parts.length;
  const per = Math.ceil(lines.length / n);
  for (let i = 0; i < n; i++) {
    const chunk = lines.slice(i * per, (i + 1) * per);
    writeFileSync(`${outDir}${parts[i]}.sql`,
      [...header(`recipes, part ${i + 1} of ${n}`, batch), ...chunk, ...(i === n - 1 ? tail : [""])].join("\n"));
  }
};

// ---- batch 1 (already applied; must not change) ----
writeFileSync(`${outDir}${PARTS[0]}.sql`, ingredientSQL(ingredients1, 1));
writeRecipes(recipes1, PARTS.slice(1), 1);

// ---- batch 2 ----
const SOURCE = [
  "-- Source for recipes adapted from USDA Team Nutrition",
  "insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values",
  "  ('usda-team-nutrition', 'USDA Team Nutrition: Recipes for Healthy Kids', 'U.S. Department of Agriculture, Food and Nutrition Service',",
  "   'https://www.fns.usda.gov/tn/recipes-healthy-kids-cookbook-homes', 'U.S. government publication. USDA: \"All are welcome to download these materials and make copies.\"', null, true, true, false,",
  "   'Credit the cookbook and recipe title. Directions are rewritten and ingredients mapped to the Pantry Pal catalog, so recipes are marked modified.')",
  "on conflict (id) do nothing;",
  "",
];
writeFileSync(`${outDir}${PARTS2[0]}.sql`, ingredientSQL(ingredients2, 2, SOURCE));
writeRecipes(recipes2, PARTS2.slice(1), 2);

console.log(`Batch 1: ${recipes1.length} recipes, ${ingredients1.length} ingredients. Batch 2: ${recipes2.length} recipes (${usdaRecipes.length} USDA), ${ingredients2.length} ingredients. Total ${allRecipes.length} recipes.`);
