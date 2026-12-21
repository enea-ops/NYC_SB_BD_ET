// Builds the recipe library seed migrations.
// Usage: node supabase/library/build.mjs [output-dir/]
// Every recipe goes through private.upsert_catalog_recipe, so re-running is idempotent
// (recipes are matched by title). The last part of each batch ends with private.library_issues() checks.
//
// Batch 1 (migrations 20261215000007-10, already applied): ingredients.mjs + recipes.mjs.
// Batch 2 (migrations 20261216000011-15): ingredients2.mjs + recipes_usda.mjs + recipes_more*.mjs.
// Batch 3 (migration 20261216000020): ingredients3.mjs (bigger everyday catalog, aisles, aliases) and storage.mjs (storage tips).
// Batch 4 (migration 20261218000041): storehacks.mjs (Prepped & quick meals: store-bought shortcut recipes).
// Batch 6 (migrations 20261219000001-6): recipes_nhlbi.mjs (NHLBI Keep the Beat, public domain) + recipes_more4-6.mjs.
// Batch 7 (migrations 20261220000001-4): recipes_nhlbi_latino.mjs + recipes_nhlbi_aa.mjs (two more NHLBI cookbooks,
// public domain) + recipes_inspired.mjs (originals for currently popular dish styles).
// Batch 9 (migrations 20261227000002-4): seasonal.mjs (what's in season around NYC) + recipes_weeknight.mjs
// (weeknight chicken and ground beef dinners and meals for each season). Schema is migration 20261227000001.
// Batch 10 (migrations 20261230000101-103): recipes_more7.mjs (spring, thinner world cuisines, pressure cooker /
// air fryer / slow cooker, cooking for one, babies and toddlers, sauces and drinks).
// Batch 11 (migrations 20270101000002-4): recipes_party.mjs (boards & platters, finger foods, appetizers) plus a
// few new board items (soppressata, cornichons, fig jam...). The categories are migration 20270101000001.
// Batch 12 (migrations 20270102000101-103 + 20270102000201): recipes_drinks.mjs (drinks with a drink kind, new bar
// items) + pairings.mjs (wine/beer/alcohol-free styles and drink-food pairing rules). Schema is 20270102000002.
// Batch 13 (migrations 20270103000002-3): recipes_picky.mjs (meals for picky eaters, toddlers and kids). Migration
// 20270103000001 tags existing kid favorites as picky-eater friendly.
// Batch 14 (migrations 20270106000001-3): recipes_nhlbi_dinners.mjs (NHLBI Keep the Beat Recipes: Deliciously Healthy
// Dinners plus NHLBI Healthy Eating Recipes pages from its community cookbooks; public domain, credited per recipe).
// Batch 15 (migrations 20270110000001-2): recipes_open.mjs (Foodista, CC BY 4.0, and Opensource.com, CC BY-SA 4.0;
// every recipe credits its author and links to the original).
// Batch 1 and 2 output must stay byte-for-byte identical (already applied), so add new data to batch 3 files.
import { writeFileSync } from "node:fs";
import { ingredients as ingredients1 } from "./ingredients.mjs";
import { recipes as recipes1 } from "./recipes.mjs";
import { ingredients as ingredients2 } from "./ingredients2.mjs";
import { recipes as usdaRecipes } from "./recipes_usda.mjs";
import { recipes as more1 } from "./recipes_more1.mjs";
import { recipes as more2 } from "./recipes_more2.mjs";
import { recipes as more3 } from "./recipes_more3.mjs";
import { ingredients as ingredients3, aliases } from "./ingredients3.mjs";
import { guides, existingGuides, SOURCE as STORAGE_SOURCE } from "./storage.mjs";
import { ingredients as ingredients4, aliases as aliases4 } from "./ingredients4.mjs";
import { freezer, keepLonger, SOURCE as FREEZER_SOURCE } from "./freezer.mjs";
import { ingredients as ingredients5, recipes as hackRecipes, preparedExisting, PREPARED_GUIDE } from "./storehacks.mjs";
import { recipes as nhlbiRecipes } from "./recipes_nhlbi.mjs";
import { recipes as more4 } from "./recipes_more4.mjs";
import { recipes as more5 } from "./recipes_more5.mjs";
import { recipes as more6 } from "./recipes_more6.mjs";
import { recipes as nhlbiLatino } from "./recipes_nhlbi_latino.mjs";
import { recipes as nhlbiHome } from "./recipes_nhlbi_aa.mjs";
import { recipes as inspired } from "./recipes_inspired.mjs";
import { STOCKED, marketsFor } from "./markets.mjs";
import { recipes as weeknight } from "./recipes_weeknight.mjs";
import { recipes as more7 } from "./recipes_more7.mjs";
import { ingredients as ingredientsParty, recipes as party } from "./recipes_party.mjs";
import { recipes as picky } from "./recipes_picky.mjs";
import { recipes as nhlbiDinners } from "./recipes_nhlbi_dinners.mjs";
import { ingredients as ingredientsOpen, recipes as openRecipes } from "./recipes_open.mjs";
import { ingredients as wikiItems1, recipes as wiki1 } from "./recipes_wikibooks1.mjs";
import { ingredients as wikiItems2, recipes as wiki2 } from "./recipes_wikibooks2.mjs";
import { recipes as wiki3 } from "./recipes_wikibooks3.mjs";
import { ingredients as wikiItems4, recipes as wiki4 } from "./recipes_wikibooks4.mjs";
import { recipes as wiki5 } from "./recipes_wikibooks5.mjs";
import { recipes as wiki6 } from "./recipes_wikibooks6.mjs";
import { recipes as wiki7 } from "./recipes_wikibooks7.mjs";
import { recipes as wiki8 } from "./recipes_wikibooks8.mjs";
import { ingredients as wikiItems9, recipes as wiki9 } from "./recipes_wikibooks9.mjs";
import { recipes as wiki10 } from "./recipes_wikibooks10.mjs";
import { recipes as wiki11 } from "./recipes_wikibooks11.mjs";
import { recipes as wiki12 } from "./recipes_wikibooks12.mjs";
import { recipes as wiki13 } from "./recipes_wikibooks13.mjs";
import { recipes as wiki14 } from "./recipes_wikibooks14.mjs";
import { recipes as wiki15 } from "./recipes_wikibooks15.mjs";
import { recipes as wiki16 } from "./recipes_wikibooks16.mjs";
import { recipes as wiki17 } from "./recipes_wikibooks17.mjs";
import { produce as seasonalProduce, peakSeason, REGION as SEASON_REGION, SOURCE as SEASON_SOURCE } from "./seasonal.mjs";
import { ingredients as ingredientsTJ, products as tjProducts, recipes as tjRecipes, tjTips, MARKET as TJ_MARKET } from "./storehacks_tj.mjs";
import { ingredients as drinkItems, aliases as drinkAliases, existingKinds, recipes as drinks } from "./recipes_drinks.mjs";
import { styles as drinkStyles, rules as pairingRules } from "./pairings.mjs";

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
  cat: "breakfast lunch dinner snack drink dessert appetizer board finger_food side soup_stew salad meal_prep batch_freezer sauce_condiment baking_bread holiday_seasonal special_occasion store_shortcut",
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
// batch 3: names, guides and aliases
const guideSlugs = new Set(guides.map(([slug]) => slug));
const AISLES = "produce bulk bakery deli cheese meat seafood dairy fridge frozen grains canned condiments baking spices snacks breakfast drinks international baby other".split(" ");
const ALLERGENS = "peanut tree_nut milk egg soy wheat fish shellfish sesame gluten".split(" ");
const ANIMAL = "meat poultry pork fish shellfish dairy egg honey gelatin".split(" ");
for (const i of ingredients3) {
  if (i.name !== i.name.toLowerCase().trim()) errors.push(`ingredient name not lowercase: ${i.name}`);
  if (names.has(i.name)) errors.push(`duplicate ingredient: ${i.name}`);
  names.add(i.name);
  if (!guideSlugs.has(i.guide)) errors.push(`${i.name}: unknown storage guide ${i.guide}`);
  if (!AISLES.includes(i.aisle)) errors.push(`${i.name}: unknown aisle ${i.aisle}`);
  for (const a of [...(i.attrs.c ?? []), ...(i.attrs.m ?? [])]) if (!ALLERGENS.includes(a)) errors.push(`${i.name}: unknown allergen ${a}`);
  if (i.attrs.a && !ANIMAL.includes(i.attrs.a)) errors.push(`${i.name}: unknown animal product ${i.attrs.a}`);
}
for (const [slug, names_] of Object.entries(existingGuides)) {
  if (!guideSlugs.has(slug)) errors.push(`unknown storage guide ${slug}`);
  for (const n of names_) if (!names.has(n)) errors.push(`storage guide ${slug}: unknown ingredient ${n}`);
}
for (const [alias, target] of Object.entries(aliases)) {
  if (names.has(alias)) errors.push(`alias is already an ingredient: ${alias}`);
  if (!names.has(target)) errors.push(`alias ${alias}: unknown ingredient ${target}`);
}
// batch 4: more cans and frozen food, freezer guidance
for (const i of ingredients4) {
  if (i.name !== i.name.toLowerCase().trim()) errors.push(`ingredient name not lowercase: ${i.name}`);
  if (names.has(i.name)) errors.push(`duplicate ingredient: ${i.name}`);
  names.add(i.name);
  if (!guideSlugs.has(i.guide)) errors.push(`${i.name}: unknown storage guide ${i.guide}`);
  if (!AISLES.includes(i.aisle)) errors.push(`${i.name}: unknown aisle ${i.aisle}`);
  for (const a of [...(i.attrs.c ?? []), ...(i.attrs.m ?? [])]) if (!ALLERGENS.includes(a)) errors.push(`${i.name}: unknown allergen ${a}`);
  if (i.attrs.a && !ANIMAL.includes(i.attrs.a)) errors.push(`${i.name}: unknown animal product ${i.attrs.a}`);
}
for (const [alias, target] of Object.entries(aliases4)) {
  if (names.has(alias)) errors.push(`alias is already an ingredient: ${alias}`);
  if (!names.has(target)) errors.push(`alias ${alias}: unknown ingredient ${target}`);
  if (alias in aliases && aliases[alias] !== target) errors.push(`alias ${alias} already points to ${aliases[alias]}`);
}
for (const slug of guideSlugs) if (!freezer[slug]) errors.push(`no freezer guidance for ${slug}`);
for (const slug of Object.keys(freezer)) if (!guideSlugs.has(slug)) errors.push(`freezer guidance for unknown guide ${slug}`);
// batch 5: store hacks (the prepared-foods guide carries its own freezer guidance)
const MARKETS = "any_supermarket costco trader_joes wegmans whole_foods aldi".split(" ");
const BASES = "rotisserie_chicken frozen_aisle ready_to_cook deli_prepared fresh_shortcuts jars_pouches".split(" ");
guideSlugs.add(PREPARED_GUIDE[0]);
if (!PREPARED_GUIDE[6] || !PREPARED_GUIDE[7]) errors.push("prepared guide needs freezer guidance");
const checkItem = (i) => {
  if (i.name !== i.name.toLowerCase().trim()) errors.push(`ingredient name not lowercase: ${i.name}`);
  if (names.has(i.name)) errors.push(`duplicate ingredient: ${i.name}`);
  names.add(i.name);
  if (!guideSlugs.has(i.guide)) errors.push(`${i.name}: unknown storage guide ${i.guide}`);
  if (!AISLES.includes(i.aisle)) errors.push(`${i.name}: unknown aisle ${i.aisle}`);
  for (const a of [...(i.attrs.c ?? []), ...(i.attrs.m ?? [])]) if (!ALLERGENS.includes(a)) errors.push(`${i.name}: unknown allergen ${a}`);
  if (i.attrs.a && !ANIMAL.includes(i.attrs.a)) errors.push(`${i.name}: unknown animal product ${i.attrs.a}`);
};
for (const i of ingredients5) checkItem(i);
for (const n of preparedExisting) if (!names.has(n)) errors.push(`prepared guide: unknown ingredient ${n}`);
const checkHack = (r) => {
  for (const [k, list] of Object.entries(SLUGS))
    for (const v of r[k] ?? []) if (!list.split(" ").includes(v)) errors.push(`${r.t}: unknown ${k} "${v}"`);
  if (!CUISINES.includes(r.cu)) errors.push(`${r.t}: unknown cuisine "${r.cu}"`);
  if (!["beginner", "easy", "intermediate", "advanced"].includes(r.sk)) errors.push(`${r.t}: unknown skill "${r.sk}"`);
  if (!r.aud.some((a) => !SLUGS.aud.split(" ").slice(8).includes(a))) errors.push(`${r.t}: needs a life-stage audience`);
  if (titles.has(r.t.toLowerCase())) errors.push(`duplicate recipe: ${r.t}`);
  titles.add(r.t.toLowerCase());
  for (const [n] of r.ing) if (!names.has(n)) errors.push(`${r.t}: unknown ingredient "${n}"`);
  for (const k of ["cat", "aud", "cu", "sk", "prep", "cook", "sv", "cost", "m", "steps", "n", "hack"])
    if (r[k] === undefined) errors.push(`${r.t}: missing ${k}`);
  if (r.n && r.n.length !== 7) errors.push(`${r.t}: nutrition needs 7 values`);
  if (r.inf || r.aud.some((a) => a.startsWith("infant_"))) errors.push(`${r.t}: store hacks are not infant recipes`);
  if (!r.cat.includes("store_shortcut")) errors.push(`${r.t}: store hacks need the store_shortcut category`);
  const h = r.hack ?? {};
  if (!BASES.includes(h.base)) errors.push(`${r.t}: unknown hack base ${h.base}`);
  for (const m of h.mk ?? []) if (!MARKETS.includes(m)) errors.push(`${r.t}: unknown market ${m}`);
  for (const m of Object.keys(h.tips ?? {})) if (!(h.mk ?? []).includes(m)) errors.push(`${r.t}: tip for a market not listed: ${m}`);
  for (const it of h.items ?? []) if (!r.ing.some(([n]) => n === it)) errors.push(`${r.t}: store item is not an ingredient: ${it}`);
  if (!(h.items ?? []).length) errors.push(`${r.t}: no store items`);
};
for (const r of hackRecipes) checkHack(r);
// batch 6: more recipes (catalog names from every batch are allowed)
const recipes5 = [...nhlbiRecipes, ...more4, ...more5, ...more6];
// batch 7: two more NHLBI cookbooks + inspired-by originals (same checks)
const recipes7 = [...nhlbiLatino, ...nhlbiHome, ...inspired];
const INF_TEX = ["puree", "mashed", "lumpy", "finger_food"];
// batch 8 and 15: new items first, so the shared recipe checks below know them
for (const i of ingredientsTJ) checkItem(i);
for (const i of ingredientsOpen) checkItem(i);
// batch 16 on: Wikibooks Cookbook, same order. Each batch becomes `parts` migrations dated `day`
const WIKI_BATCHES = [
  { batch: 16, day: "20270111", parts: 4, items: [...wikiItems1, ...wikiItems2], recipes: [...wiki1, ...wiki2, ...wiki3] },
  { batch: 17, day: "20270112", parts: 4, items: wikiItems4, recipes: [...wiki4, ...wiki5, ...wiki6, ...wiki7] },
  { batch: 18, day: "20270113", parts: 4, items: wikiItems9, recipes: [...wiki8, ...wiki9, ...wiki10, ...wiki11] },
  { batch: 19, day: "20270114", parts: 5, items: [], recipes: [...wiki12, ...wiki13, ...wiki14, ...wiki15] },
  { batch: 20, day: "20270115", parts: 2, items: [], recipes: [...wiki16, ...wiki17] },
];
const wikiItems = WIKI_BATCHES.flatMap((b) => b.items);
const wikiRecipes = WIKI_BATCHES.flatMap((b) => b.recipes);
for (const i of wikiItems) checkItem(i);
// batch 11: new board items, then party recipes (same checks)
for (const i of ingredientsParty) checkItem(i);
for (const r of party) {
  if (!r.cat.some((c) => ["board", "finger_food", "appetizer"].includes(c))) errors.push(`${r.t}: party recipes need board, finger_food or appetizer`);
  if (r.pair && !Array.isArray(r.pair)) errors.push(`${r.t}: pair must be a list`);
}
// batch 13: picky eaters (every recipe is tagged, kid-friendly and ends with a picky-eater trick)
for (const r of picky) {
  if (!r.aud.includes("picky_eaters")) errors.push(`${r.t}: picky batch recipe without the picky_eaters audience`);
  if (!r.aud.some((a) => ["toddler_12_24", "preschool_2_5", "child_6_12"].includes(a))) errors.push(`${r.t}: picky batch recipe needs a kid age`);
  if (!r.steps.at(-1).startsWith("Picky-eater trick: ")) errors.push(`${r.t}: last step must be the picky-eater trick`);
}
for (const r of [...recipes5, ...recipes7, ...weeknight, ...more7, ...party, ...picky, ...nhlbiDinners, ...openRecipes, ...wikiRecipes]) {
  for (const [k, list] of Object.entries(SLUGS))
    for (const v of r[k] ?? []) if (!list.split(" ").includes(v)) errors.push(`${r.t}: unknown ${k} "${v}"`);
  if (!CUISINES.includes(r.cu)) errors.push(`${r.t}: unknown cuisine "${r.cu}"`);
  if (!["beginner", "easy", "intermediate", "advanced"].includes(r.sk)) errors.push(`${r.t}: unknown skill "${r.sk}"`);
  if (!r.aud.some((a) => !SLUGS.aud.split(" ").slice(8).includes(a))) errors.push(`${r.t}: needs a life-stage audience`);
  if (titles.has(r.t.toLowerCase())) errors.push(`duplicate recipe: ${r.t}`);
  titles.add(r.t.toLowerCase());
  for (const [n] of r.ing) if (!names.has(n)) errors.push(`${r.t}: unknown ingredient "${n}"`);
  if (new Set(r.ing.map(([n]) => n)).size !== r.ing.length) errors.push(`${r.t}: an ingredient is listed twice`);
  for (const k of ["cat", "aud", "cu", "sk", "prep", "cook", "sv", "cost", "m", "steps", "n"])
    if (r[k] === undefined) errors.push(`${r.t}: missing ${k}`);
  if (r.n && (r.n.length !== 7 || r.n.some((x) => typeof x !== "number"))) errors.push(`${r.t}: nutrition needs 7 numbers`);
  const infantAud = r.aud.some((a) => a.startsWith("infant_"));
  if (infantAud !== !!r.inf) errors.push(`${r.t}: infant audience and safety record must go together`);
  if (r.inf) {
    if (!INF_TEX.includes(r.inf.tex)) errors.push(`${r.t}: unknown infant texture ${r.inf.tex}`);
    if (r.aud.includes("infant_6_8") && r.inf.min > 8) errors.push(`${r.t}: infant_6_8 but minimum age ${r.inf.min}`);
    for (const [n] of r.ing) if (["honey", "salt", "sugar", "milk", "whole milk"].includes(n)) errors.push(`${r.t}: infant recipe uses ${n}`);
  }
  if (r.source_id && !r.attribution) errors.push(`${r.t}: sourced recipe needs attribution`);
}
// batch 8: Trader Joe's finds (new items, product finder, more shortcut meals)
const SECTIONS = "frozen fresh_prepared bakery cheese dairy_eggs dips_sauces produce meat_seafood_plant pantry snacks_sweets beverages".split(" ");
const productNames = new Set();
const aliasTaken = new Set([...Object.keys(aliases), ...Object.keys(aliases4)]);
const productAliases = {};
for (const [name, ing, section, note] of tjProducts) {
  if (productNames.has(name)) errors.push(`duplicate product: ${name}`);
  productNames.add(name);
  if (!names.has(ing)) errors.push(`product ${name}: unknown ingredient ${ing}`);
  if (!SECTIONS.includes(section)) errors.push(`product ${name}: unknown section ${section}`);
  if (!note || note.length > 300) errors.push(`product ${name}: note missing or too long`);
  // People who type the product name find the generic item. Skip names with a parenthesis (several products)
  // and anything that is already an item or an alias.
  const a = name.toLowerCase().trim();
  if (!a.includes("(") && a !== ing && !names.has(a) && !aliasTaken.has(a)) { productAliases[a] = ing; aliasTaken.add(a); }
}
// Stores come from what each store actually carries (markets.mjs), not from a hand-written list.
for (const [item, mk] of Object.entries(STOCKED)) {
  if (!names.has(item)) errors.push(`markets.mjs: unknown item ${item}`);
  for (const m of mk) if (!MARKETS.includes(m)) errors.push(`markets.mjs: ${item}: unknown market ${m}`);
}
const restock = (r) => {
  const mk = marketsFor(r.hack.items);
  const tips = Object.fromEntries(Object.entries({ ...(r.hack.tips ?? {}), ...(tjTips[r.t] ? { [TJ_MARKET]: tjTips[r.t] } : {}) })
    .filter(([m]) => mk.includes(m)));
  if (!mk.length) errors.push(`${r.t}: no store carries all of ${r.hack.items.join(", ")}`);
  return { ...r, hack: { ...r.hack, mk, tips } };
};
const restocked = hackRecipes.map(restock);
for (let i = 0; i < tjRecipes.length; i++) tjRecipes[i] = restock(tjRecipes[i]);
for (const r of tjRecipes) {
  checkHack(r);
  if (!r.hack.mk.includes(TJ_MARKET)) errors.push(`${r.t}: Trader Joe's batch recipe without the trader_joes market`);
  if (!r.hack.items.some((it) => tjProducts.some(([, ing]) => ing === it))) errors.push(`${r.t}: no store item has a Trader Joe's product`);
}
for (const t of Object.keys(tjTips)) {
  const r = hackRecipes.find((x) => x.t === t);
  if (!r) errors.push(`tjTips: unknown shortcut meal ${t}`);
  else if (r.hack.tips?.[TJ_MARKET]) errors.push(`tjTips: ${t} already has a Trader Joe's tip`);
  else if (!marketsFor(r.hack.items).includes(TJ_MARKET)) errors.push(`tjTips: Trader Joe's doesn't carry the items for ${t}`);
}
// batch 9: seasonal produce (catalog items only, months 1-12, peak and storage months inside the season)
const seasonalNames = new Set();
for (const [name, months, peak, opt = {}] of seasonalProduce) {
  if (!names.has(name)) errors.push(`seasonal.mjs: unknown item ${name}`);
  if (seasonalNames.has(name)) errors.push(`seasonal.mjs: ${name} listed twice`);
  seasonalNames.add(name);
  const ok = (a) => Array.isArray(a) && a.every((m) => Number.isInteger(m) && m >= 1 && m <= 12) && new Set(a).size === a.length;
  if (!ok(months) || !months.length) errors.push(`seasonal.mjs: ${name}: bad months`);
  if (!ok(peak) || !peak.length || peak.some((m) => !months.includes(m))) errors.push(`seasonal.mjs: ${name}: peak months must be in season`);
  if (opt.stored && (!ok(opt.stored) || opt.stored.some((m) => !months.includes(m)))) errors.push(`seasonal.mjs: ${name}: storage months must be in season`);
  if (opt.grown && opt.grown !== "shipped") errors.push(`seasonal.mjs: ${name}: unknown grown ${opt.grown}`);
  if (opt.note && opt.note.length > 300) errors.push(`seasonal.mjs: ${name}: note too long`);
  for (const k of Object.keys(opt)) if (!["stored", "grown", "basic", "note"].includes(k)) errors.push(`seasonal.mjs: ${name}: unknown option ${k}`);
}
// batch 12: drinks and pairings
const DRINK_KINDS = { cocktail: true, wine_drink: true, beer_drink: true, mocktail: false, smoothie: false, shake: false, coffee_tea: false, hot_drink: false, juice_soda: false };
const ADULT_ONLY = ["adult_18_64", "older_65", "busy_professionals", "cooking_for_one", "large_families", "athletes"];
const EXTRACTS = ["vanilla extract", "almond extract", "peppermint extract"];
const alcoholItems = new Set([...allIngredients.filter(([, , , , , , a = {}]) => a.alcohol).map(([n]) => n),
  ...[...ingredients3, ...ingredients4, ...ingredients5, ...ingredientsTJ, ...ingredientsParty, ...drinkItems].filter((i) => i.attrs?.alcohol).map((i) => i.name)]);
for (const i of drinkItems) checkItem(i);
for (const [alias, target] of Object.entries(drinkAliases)) {
  if (alias !== alias.toLowerCase()) errors.push(`alias not lowercase: ${alias}`);
  if (names.has(alias)) errors.push(`alias is already an ingredient: ${alias}`);
  if (!names.has(target)) errors.push(`alias ${alias}: unknown ingredient ${target}`);
  if (aliasTaken.has(alias) && (aliases[alias] ?? aliases4[alias] ?? productAliases[alias]) !== target) errors.push(`alias ${alias} already taken`);
}
const drinkTitles = new Set();
for (const r of drinks) {
  for (const [k, list] of Object.entries(SLUGS))
    for (const v of r[k] ?? []) if (!list.split(" ").includes(v)) errors.push(`${r.t}: unknown ${k} "${v}"`);
  if (!CUISINES.includes(r.cu)) errors.push(`${r.t}: unknown cuisine "${r.cu}"`);
  if (!["beginner", "easy", "intermediate", "advanced"].includes(r.sk)) errors.push(`${r.t}: unknown skill "${r.sk}"`);
  if (!r.aud.some((a) => !SLUGS.aud.split(" ").slice(8).includes(a))) errors.push(`${r.t}: needs a life-stage audience`);
  if (titles.has(r.t.toLowerCase())) errors.push(`duplicate recipe: ${r.t}`);
  titles.add(r.t.toLowerCase());
  for (const [n] of r.ing) if (!names.has(n)) errors.push(`${r.t}: unknown ingredient "${n}"`);
  if (new Set(r.ing.map(([n]) => n)).size !== r.ing.length) errors.push(`${r.t}: an ingredient is listed twice`);
  for (const k of ["cat", "aud", "cu", "sk", "prep", "cook", "sv", "cost", "m", "steps", "n"])
    if (r[k] === undefined) errors.push(`${r.t}: missing ${k}`);
  if (r.n && (r.n.length !== 7 || r.n.some((x) => typeof x !== "number"))) errors.push(`${r.t}: nutrition needs 7 numbers`);
  if (r.inf || r.aud.some((a) => a.startsWith("infant_") || a === "toddler_12_24")) errors.push(`${r.t}: drinks here are not for babies or toddlers`);
  const isDrink = r.cat.includes("drink");
  if (isDrink !== (r.k !== undefined)) errors.push(`${r.t}: drink category and drink kind must go together`);
  if (r.k !== undefined && !(r.k in DRINK_KINDS)) errors.push(`${r.t}: unknown drink kind ${r.k}`);
  if (isDrink) drinkTitles.add(r.t);
  const boozy = r.ing.some(([n, , , opt]) => !opt && alcoholItems.has(n) && !EXTRACTS.includes(n));
  const anyBooze = r.ing.some(([n]) => alcoholItems.has(n) && !EXTRACTS.includes(n));
  if (DRINK_KINDS[r.k]) {
    if (!boozy) errors.push(`${r.t}: alcoholic drink kind without alcohol`);
    for (const a of r.aud) if (!ADULT_ONLY.includes(a)) errors.push(`${r.t}: alcoholic drink for ${a}`);
  } else if (anyBooze) errors.push(`${r.t}: contains alcohol but isn't an alcoholic drink kind`);
}
for (const [kind, list] of Object.entries(existingKinds)) {
  if (!(kind in DRINK_KINDS) || DRINK_KINDS[kind]) errors.push(`existingKinds: ${kind} must be an alcohol-free kind`);
  for (const t of list) {
    if (!titles.has(t.toLowerCase())) errors.push(`existingKinds: unknown recipe ${t}`);
    if (drinkTitles.has(t)) errors.push(`existingKinds: ${t} listed twice`);
    drinkTitles.add(t);
  }
}
for (const r of [...allRecipes, ...recipes5, ...recipes7, ...weeknight, ...more7, ...hackRecipes, ...tjRecipes, ...party])
  if (r.cat.includes("drink") && !drinkTitles.has(r.t)) errors.push(`${r.t}: drink without a drink kind (add it to existingKinds)`);
const styleSlugs = new Set();
for (const s of drinkStyles) {
  if (s.length !== 8 || s.slice(0, 7).some((x) => x === undefined || x === "")) errors.push(`style ${s[0]}: needs 8 fields`);
  if (styleSlugs.has(s[0])) errors.push(`duplicate style ${s[0]}`);
  styleSlugs.add(s[0]);
  if (!["wine", "beer_cider", "alcohol_free"].includes(s[2])) errors.push(`style ${s[0]}: unknown family ${s[2]}`);
  if ((s[2] === "alcohol_free") === s[3]) errors.push(`style ${s[0]}: alcohol flag doesn't match family`);
}
// Categories named by later batches (boards and finger foods) are fine in pairing rules even before they exist
const PAIR_CATS = [...SLUGS.cat.split(" "), "board", "finger_food"];
const PROTEINS = ["meat", "poultry", "pork", "fish", "shellfish", "plant"];
const drinkRef = (d) => (d.startsWith("r:") ? { recipe: d.slice(2) } : { style: d });
const checkDrink = (where, d) => {
  const x = drinkRef(d);
  if (x.style && !styleSlugs.has(x.style)) errors.push(`${where}: unknown drink style ${x.style}`);
  if (x.recipe && !drinkTitles.has(x.recipe)) errors.push(`${where}: unknown drink recipe ${x.recipe}`);
};
const checkFood = (where, match, value, note, weight) => {
  const vals = Array.isArray(value) ? value : [value];
  if (!vals.length) errors.push(`${where}: no food values`);
  for (const v of vals) {
    if (match === "cu" && !CUISINES.includes(v)) errors.push(`${where}: unknown cuisine ${v}`);
    else if (match === "cat" && !PAIR_CATS.includes(v)) errors.push(`${where}: unknown category ${v}`);
    else if (match === "ing" && !names.has(v)) errors.push(`${where}: unknown item ${v}`);
    else if (match === "pro" && !PROTEINS.includes(v)) errors.push(`${where}: unknown protein ${v}`);
    else if (match === "rec" && !titles.has(String(v).toLowerCase())) errors.push(`${where}: unknown recipe ${v}`);
    else if (!["cu", "cat", "ing", "pro", "rec"].includes(match)) errors.push(`${where}: unknown match ${match}`);
  }
  if (!note || note.length > 240) errors.push(`${where}: note missing or too long`);
  if (![1, 2, 3].includes(weight)) errors.push(`${where}: weight must be 1-3`);
};
for (const [d, match, value, note, weight] of pairingRules) { checkDrink(`pairing ${d}`, d); checkFood(`pairing ${d}`, match, value, note, weight); }
for (const r of drinks) for (const [match, value, note, weight] of r.go ?? []) checkFood(`${r.t} goes with`, match, value, note, weight);
// pair: hand-picked drinks on any food recipe, from any batch (batch 11 boards and appetizers use it)
const pairedFoods = [...allRecipes, ...recipes5, ...recipes7, ...weeknight, ...more7, ...hackRecipes, ...tjRecipes, ...party, ...drinks].filter((r) => r.pair);
for (const r of pairedFoods) {
  if (r.cat.includes("drink")) errors.push(`${r.t}: drinks don't take pair`);
  for (const p of r.pair) checkDrink(`${r.t} pair`, Array.isArray(p) ? p[0] : p);
}

// batch 14: every NHLBI recipe carries its source and page
for (const r of nhlbiDinners) if (!r.source_id || !r.source_url || !r.modified) errors.push(`${r.t}: batch 14 recipes need a source, URL and modified flag`);
// batch 15: openly licensed recipes need the full credit (author, page, credit line naming the author, modified flag)
for (const r of openRecipes) {
  if (!["foodista", "opensource-com"].includes(r.source_id)) errors.push(`${r.t}: unknown open source ${r.source_id}`);
  if (!r.source_author || !r.source_url?.startsWith("https://") || !r.modified || !r.attribution?.includes(r.source_author))
    errors.push(`${r.t}: batch 15 recipes need an author, URL, credit line and modified flag`);
  if (r.cat.includes("drink") !== (r.k !== undefined) || (r.k && DRINK_KINDS[r.k] !== false)) errors.push(`${r.t}: batch 15 drinks need an alcohol-free drink kind`);
}
// batch 16 on: Wikibooks recipes stay share-alike, so the credit line has to say so; no page is used twice
const wikiPages = new Set();
for (const r of wikiRecipes) {
  if (r.source_id !== "wikibooks-cookbook" || !r.modified || !r.attribution.includes("CC BY-SA 4.0") || !r.source_url.startsWith("https://en.wikibooks.org/wiki/Cookbook:"))
    errors.push(`${r.t}: Wikibooks recipes come from wiki() with a page, credit line and modified flag`);
  if (wikiPages.has(r.source_url)) errors.push(`${r.t}: Wikibooks page used twice: ${r.source_url}`);
  wikiPages.add(r.source_url);
  if (r.cat.includes("drink") !== (r.k !== undefined) || (r.k && DRINK_KINDS[r.k] !== false)) errors.push(`${r.t}: Wikibooks drinks need an alcohol-free drink kind`);
  const kcal = r.n[1] * 4 + r.n[2] * 4 + r.n[3] * 9;
  if (Math.abs(kcal - r.n[0]) > Math.max(10, r.n[0] * 0.13)) errors.push(`${r.t}: calories ${r.n[0]} don't match the macros (${Math.round(kcal)})`);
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
    ? "-- All recipes are originals written for Tote & Table. Nutrition and cost are per-serving estimates."
    : "-- Originals written for Tote & Table, plus recipes adapted from USDA Team Nutrition (credited per recipe). Nutrition and cost are per-serving estimates.",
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
    source_id: r.source_id ?? "tote-and-table-original", source_url: r.source_url ?? null,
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
  if (j.source_id === "tote-and-table-original") delete j.source_id;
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
  "   'Credit the cookbook and recipe title. Directions are rewritten and ingredients mapped to the Tote & Table catalog, so recipes are marked modified.')",
  "on conflict (id) do nothing;",
  "",
];
writeFileSync(`${outDir}${PARTS2[0]}.sql`, ingredientSQL(ingredients2, 2, SOURCE));
writeRecipes(recipes2, PARTS2.slice(1), 2);

// ---- batch 3 ----
const PART3 = "20261216000020_catalog_expansion_storage_tips";
const b3 = [
  "-- Ingredient catalog expansion and storage tips (batch 3). GENERATED by supabase/library/build.mjs",
  "-- from ingredients3.mjs and storage.mjs. Do not edit by hand: change the .mjs files and rebuild. Safe to re-run.",
  `-- Storage guidance: ${STORAGE_SOURCE}, rewritten in our own words.`,
  "",
  "insert into public.storage_guides(slug, label, store_in, keeps, tip, default_for, source) values",
  guides.map(([slug, label, where, keeps, tip, dflt]) =>
    `  (${[q(slug), q(label), q(where), q(keeps), q(tip), `array[${dflt.map(q).join(", ")}]::text[]`, q(STORAGE_SOURCE)].join(", ")})`).join(",\n"),
  "on conflict (slug) do update set label = excluded.label, store_in = excluded.store_in, keeps = excluded.keeps,",
  "  tip = excluded.tip, default_for = excluded.default_for, source = excluded.source;",
  "",
  "-- New catalog items",
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  ingredients3.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where household_id is null and name in (${ingredients3.map((i) => q(i.name)).join(", ")}));`,
  "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
  "select i.id, v.allergen, v.level from (values",
  ingredients3.flatMap((i) => [
    ...(i.attrs.c ?? []).map((s) => `  (${q(i.name)}, ${q(s)}, 'contains')`),
    ...(i.attrs.m ?? []).filter((s) => !(i.attrs.c ?? []).includes(s)).map((s) => `  (${q(i.name)}, ${q(s)}, 'may_contain')`),
  ]).join(",\n"),
  ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null;",
  "",
  "-- Storage guides for items already in the catalog",
  "update public.ingredients i set storage_guide = v.guide from (values",
  Object.entries(existingGuides).flatMap(([slug, ns]) => ns.map((n) => `  (${q(n)}, ${q(slug)})`)).join(",\n"),
  ") v(name, guide) where i.name = v.name and i.household_id is null;",
  "",
  "-- Anything left falls back to the guide for its category",
  "update public.ingredients i set storage_guide = g.slug from public.storage_guides g",
  "where i.storage_guide is null and i.category = any(g.default_for);",
  "",
  "-- Other names people type",
  "insert into public.ingredient_aliases(alias, ingredient_id)",
  "select v.alias, i.id from (values",
  Object.entries(aliases).map(([a, t]) => `  (${q(a)}, ${q(t)})`).join(",\n"),
  ") v(alias, name) join public.ingredients i on i.name = v.name and i.household_id is null",
  "on conflict (alias) do update set ingredient_id = excluded.ingredient_id;",
  "",
];
writeFileSync(`${outDir}${PART3}.sql`, b3.join("\n"));

// ---- batch 4 ----
const PART4 = "20261217000003_pantry_catalog_freezer_seed";
const b4 = [
  "-- Cans, jars and frozen backups (batch 4) and freezer guidance. GENERATED by supabase/library/build.mjs",
  "-- from ingredients4.mjs and freezer.mjs. Do not edit by hand: change the .mjs files and rebuild. Safe to re-run.",
  `-- Freezer guidance: ${FREEZER_SOURCE}, rewritten in our own words.`,
  "",
  "update public.storage_guides g set freezer_keeps = v.keeps, freezer_tip = v.tip from (values",
  Object.entries(freezer).map(([slug, [keeps, tip]]) => `  (${q(slug)}, ${q(keeps)}, ${q(tip)})`).join(",\n"),
  ") v(slug, keeps, tip) where g.slug = v.slug;",
  "",
  "insert into public.keep_longer_tips(position, title, tip, source) values",
  keepLonger.map(([t, tip], n) => `  (${n + 1}, ${q(t)}, ${q(tip)}, ${q(FREEZER_SOURCE)})`).join(",\n"),
  "on conflict (position) do update set title = excluded.title, tip = excluded.tip, source = excluded.source;",
  "",
  "-- New catalog items",
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  ingredients4.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
  "select i.id, v.allergen, v.level from (values",
  ingredients4.flatMap((i) => [
    ...(i.attrs.c ?? []).map((s) => `  (${q(i.name)}, ${q(s)}, 'contains')`),
    ...(i.attrs.m ?? []).filter((s) => !(i.attrs.c ?? []).includes(s)).map((s) => `  (${q(i.name)}, ${q(s)}, 'may_contain')`),
  ]).join(",\n"),
  ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null",
  "on conflict do nothing;",
  "",
  "-- Other names people type",
  "insert into public.ingredient_aliases(alias, ingredient_id)",
  "select v.alias, i.id from (values",
  Object.entries(aliases4).map(([a, t]) => `  (${q(a)}, ${q(t)})`).join(",\n"),
  ") v(alias, name) join public.ingredients i on i.name = v.name and i.household_id is null",
  "on conflict (alias) do update set ingredient_id = excluded.ingredient_id;",
  "",
];
writeFileSync(`${outDir}${PART4}.sql`, b4.join("\n"));
console.log(`Batch 4: ${ingredients4.length} ingredients, ${Object.keys(aliases4).length} aliases, freezer guidance for ${Object.keys(freezer).length} guides.`);

// ---- batch 6 ----
const NHLBI_SOURCE = [
  "-- Source for recipes adapted from NHLBI Keep the Beat",
  "insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values",
  "  ('nhlbi-keep-the-beat', 'Keep the Beat Recipes: Deliciously Healthy Family Meals', 'National Heart, Lung, and Blood Institute (NHLBI), NIH, HHS',",
  "   'https://www.nhlbi.nih.gov/resources/keep-beat-recipes-deliciously-healthy-family-meals', 'U.S. government publication. NHLBI: \"Unless noted otherwise, information posted on the NHLBI website within the nhlbi.nih.gov domain is in the public domain.\"',",
  "   'https://www.nhlbi.nih.gov/about/contact/trademark-branding-and-logo', true, true, false,",
  "   'Credit NHLBI, NIH and HHS. Photos and logos are not used. Directions are rewritten and ingredients mapped to the Tote & Table catalog, so recipes are marked modified.')",
  "on conflict (id) do nothing;",
  "",
];
const PARTS5 = ["20261219000001_recipe_library_batch6_1", "20261219000002_recipe_library_batch6_2",
  "20261219000003_recipe_library_batch6_3", "20261219000004_recipe_library_batch6_4",
  "20261219000005_recipe_library_batch6_5", "20261219000006_recipe_library_batch6_6"];
const header5 = (i, n) => [
  `-- Recipe library seed, batch 6 (recipes, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_nhlbi.mjs and recipes_more4-6.mjs.`,
  "-- Do not edit by hand: change the .mjs files and rebuild. Recipes are upserted by title, so re-running is safe.",
  "-- Originals written for Tote & Table, plus recipes adapted from NHLBI Keep the Beat (credited per recipe). Nutrition and cost are per-serving estimates.",
  "",
];
{
  const lines = recipes5.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS5.length);
  PARTS5.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS5.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header5(i + 1, PARTS5.length), ...(i === 0 ? NHLBI_SOURCE : []), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 6: ${recipes5.length} recipes (${nhlbiRecipes.length} NHLBI).`);

// ---- batch 7 ----
const nhlbiSource = (id, name, url, note) => [
  `  ('${id}', '${name}', 'National Heart, Lung, and Blood Institute (NHLBI), NIH, HHS',`,
  `   '${url}', 'U.S. government publication. NHLBI: "Unless noted otherwise, information posted on the NHLBI website within the nhlbi.nih.gov domain is in the public domain."',`,
  "   'https://www.nhlbi.nih.gov/about/contact/trademark-branding-and-logo', true, true, false,",
  `   'Credit NHLBI, NIH and HHS. Photos and logos are not used. Directions are rewritten and ingredients mapped to the Tote & Table catalog, so recipes are marked modified.${note}')`,
];
const SOURCES7 = [
  "-- Sources for recipes adapted from two more NHLBI cookbooks",
  "insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values",
  ...nhlbiSource("nhlbi-platillos-latinos", "Delicious Heart Healthy Latino Recipes (Platillos Latinos ¡Sabrosos y Saludables!)",
    "https://www.nhlbi.nih.gov/resources/delicious-heart-healthy-latino-recipes-book-platillos-latinos-sabrosos-y-saludables", " NIH Publication No. 08-4049."),
  ",",
  ...nhlbiSource("nhlbi-heart-healthy-home-cooking", "Heart Healthy Home Cooking African American Style",
    "https://www.nhlbi.nih.gov/resources/heart-healthy-home-cooking-african-american-style", " NIH Publication No. 08-3792."),
  "on conflict (id) do nothing;",
  "",
];
const PARTS7 = ["20261220000001_recipe_library_batch7_1", "20261220000002_recipe_library_batch7_2",
  "20261220000003_recipe_library_batch7_3", "20261220000004_recipe_library_batch7_4"];
const header7 = (i, n) => [
  `-- Recipe library seed, batch 7 (recipes, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_nhlbi_latino.mjs, recipes_nhlbi_aa.mjs and recipes_inspired.mjs.`,
  "-- Do not edit by hand: change the .mjs files and rebuild. Recipes are upserted by title, so re-running is safe.",
  "-- Recipes adapted from two NHLBI cookbooks (public domain, credited per recipe) plus originals written for Tote & Table. Nutrition and cost are per-serving estimates.",
  "",
];
{
  const lines = recipes7.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS7.length);
  PARTS7.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS7.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header7(i + 1, PARTS7.length), ...(i === 0 ? SOURCES7 : []), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 7: ${recipes7.length} recipes (${nhlbiLatino.length} NHLBI Latino, ${nhlbiHome.length} NHLBI home cooking, ${inspired.length} originals).`);

console.log(`Batch 1: ${recipes1.length} recipes, ${ingredients1.length} ingredients. Batch 2: ${recipes2.length} recipes (${usdaRecipes.length} USDA), ${ingredients2.length} ingredients. Total ${allRecipes.length} recipes. Batch 3: ${ingredients3.length} ingredients, ${guides.length} storage guides, ${Object.keys(aliases).length} aliases.`);

// ---- batch 5: store hacks ----
const PART5 = "20261218000041_store_meal_hacks_seed";
const [gSlug, gLabel, gWhere, gKeeps, gTip, gDefault, gFreezeKeeps, gFreezeTip] = PREPARED_GUIDE;
const hackLine = (r) => {
  const h = { base: r.hack.base, markets: r.hack.mk, store_items: r.hack.items, market_tips: r.hack.tips ?? {}, note: r.hack.note ?? null };
  const body = JSON.stringify(h);
  if (body.includes("$h$")) throw new Error(`${r.t}: contains $h$`);
  const upsert = recipeLine(r).slice("select ".length, -1);
  return `select private.write_hack(${upsert}, $h$${body}$h$::jsonb);`;
};
const b5 = [
  "-- Prepped & quick meals (batch 5). GENERATED by supabase/library/build.mjs from storehacks.mjs.",
  "-- Do not edit by hand: change the .mjs file and rebuild. Safe to re-run (recipes are upserted by title).",
  "-- Original recipes written for Tote & Table around generic store-bought items. Store names appear only in",
  "-- the market tips, to say where an item is usually sold; offerings change. Nutrition and cost are estimates.",
  "",
  "insert into public.storage_guides(slug, label, store_in, keeps, tip, default_for, source, freezer_keeps, freezer_tip) values",
  `  (${[q(gSlug), q(gLabel), q(gWhere), q(gKeeps), q(gTip), `array[${gDefault.map(q).join(", ")}]::text[]`, q(STORAGE_SOURCE), q(gFreezeKeeps), q(gFreezeTip)].join(", ")})`,
  "on conflict (slug) do update set label = excluded.label, store_in = excluded.store_in, keeps = excluded.keeps,",
  "  tip = excluded.tip, default_for = excluded.default_for, source = excluded.source,",
  "  freezer_keeps = excluded.freezer_keeps, freezer_tip = excluded.freezer_tip;",
  "",
  "-- Store-bought shortcut items",
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  ingredients5.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where household_id is null and name in (${ingredients5.map((i) => q(i.name)).join(", ")}));`,
  "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
  "select i.id, v.allergen, v.level from (values",
  ingredients5.flatMap((i) => [
    ...(i.attrs.c ?? []).map((s) => `  (${q(i.name)}, ${q(s)}, 'contains')`),
    ...(i.attrs.m ?? []).filter((s) => !(i.attrs.c ?? []).includes(s)).map((s) => `  (${q(i.name)}, ${q(s)}, 'may_contain')`),
  ]).join(",\n"),
  ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null;",
  "",
  "-- Store-cooked items already in the catalog",
  `update public.ingredients set storage_guide = ${q(gSlug)} where household_id is null and name in (${preparedExisting.map(q).join(", ")});`,
  "",
  "-- Recipes, each with its hack details",
  ...hackRecipes.map(hackLine),
  ...tail,
];
writeFileSync(`${outDir}${PART5}.sql`, b5.join("\n"));
console.log(`Batch 5: ${hackRecipes.length} store hacks, ${ingredients5.length} store items.`);

// ---- batch 8: Trader Joe's finds ----
const PART8 = "20261222000002_trader_joes_finds_seed";
const hackOnly = (r) => {
  const body = JSON.stringify({ base: r.hack.base, markets: r.hack.mk, store_items: r.hack.items, market_tips: r.hack.tips, note: r.hack.note ?? null });
  if (body.includes("$h$")) throw new Error(`${r.t}: contains $h$`);
  return `select private.write_hack((select id from public.recipes where household_id is null and title = ${q(r.t)}), $h$${body}$h$::jsonb);`;
};
const b8 = [
  "-- Trader Joe's finds (batch 8). GENERATED by supabase/library/build.mjs from storehacks_tj.mjs.",
  "-- Do not edit by hand: change the .mjs file and rebuild. Safe to re-run.",
  "-- New generic catalog items, a product finder that links Trader Joe's product names to those generic items",
  "-- (factual names only, descriptions in our own words; not affiliated, and the lineup changes), and more",
  "-- original shortcut meals. Nutrition and cost are estimates.",
  "",
  "-- New catalog items",
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  ingredientsTJ.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where household_id is null and name in (${ingredientsTJ.map((i) => q(i.name)).join(", ")}));`,
  "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
  "select i.id, v.allergen, v.level from (values",
  ingredientsTJ.flatMap((i) => [
    ...(i.attrs.c ?? []).map((a) => `  (${q(i.name)}, ${q(a)}, 'contains')`),
    ...(i.attrs.m ?? []).filter((a) => !(i.attrs.c ?? []).includes(a)).map((a) => `  (${q(i.name)}, ${q(a)}, 'may_contain')`),
  ]).join(",\n"),
  ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null;",
  "",
  "-- Product finder",
  "insert into public.market_products(market, product_name, ingredient_id, section, note, seasonal, sort)",
  "select v.market, v.product_name, i.id, v.section, v.note, v.seasonal, v.sort from (values",
  tjProducts.map(([name, ing, section, note, seasonal], n) =>
    `  (${[q(TJ_MARKET), q(name), q(ing), q(section), q(note), !!seasonal, n + 1].join(", ")})`).join(",\n"),
  ") v(market, product_name, ingredient, section, note, seasonal, sort)",
  "join public.ingredients i on i.name = v.ingredient and i.household_id is null",
  "on conflict (market, product_name) do update set ingredient_id = excluded.ingredient_id, section = excluded.section,",
  "  note = excluded.note, seasonal = excluded.seasonal, sort = excluded.sort;",
  "",
  "-- Product names people type",
  "insert into public.ingredient_aliases(alias, ingredient_id)",
  "select v.alias, i.id from (values",
  Object.entries(productAliases).map(([a, t]) => `  (${q(a)}, ${q(t)})`).join(",\n"),
  ") v(alias, name) join public.ingredients i on i.name = v.name and i.household_id is null",
  "on conflict (alias) do nothing;",
  "",
  "-- New shortcut meals",
  ...tjRecipes.map(hackLine),
  "",
  "-- Existing shortcut meals: stores worked out from what each store carries (markets.mjs), plus new Trader Joe's tips",
  ...restocked.map(hackOnly),
  ...tail,
];
writeFileSync(`${outDir}${PART8}.sql`, b8.join("\n"));
console.log(`Batch 8: ${ingredientsTJ.length} new items, ${tjProducts.length} Trader Joe's products, ${Object.keys(productAliases).length} product-name aliases, ${tjRecipes.length} shortcut meals, ${Object.keys(tjTips).length} tips added, stores rechecked for ${restocked.length} existing meals.`);

// ---- batch 9: what's in season + weeknight and seasonal recipes ----
const PART9_PRODUCE = "20261227000002_seasonal_produce_seed";
const PARTS9 = ["20261227000003_seasonal_recipes_seed_1", "20261227000004_seasonal_recipes_seed_2"];
const header9 = (i, n) => [
  `-- Weeknight and seasonal recipes (batch 9, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_weeknight.mjs.`,
  "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
  "-- Originals written for Tote & Table. Nutrition and cost are per-serving estimates.",
  "",
];
const arr = (a) => `array[${a.join(",")}]::smallint[]`;
const seasonalSQL = [
  "-- In-season produce",
  "insert into public.seasonal_produce(ingredient_id, region, months, peak_months, peak_season, stored_months, grown, basic, note, source)",
  "select i.id, v.region, v.months, v.peak, v.season, v.stored, v.grown, v.basic, v.note, v.source from (values",
  seasonalProduce.map(([name, months, peak, o = {}]) =>
    `  (${[q(name), q(SEASON_REGION), arr(months), arr(peak), q(peakSeason(peak)), arr(o.stored ?? []), q(o.grown ?? "local"), !!o.basic, q(o.note ?? null), q(SEASON_SOURCE)].join(", ")})`).join(",\n"),
  ") v(name, region, months, peak, season, stored, grown, basic, note, source)",
  "join public.ingredients i on i.name = v.name and i.household_id is null",
  "on conflict (ingredient_id, region) do update set months = excluded.months, peak_months = excluded.peak_months, peak_season = excluded.peak_season,",
  "  stored_months = excluded.stored_months, grown = excluded.grown, basic = excluded.basic, note = excluded.note, source = excluded.source;",
  "",
];
writeFileSync(`${outDir}${PART9_PRODUCE}.sql`, [
  "-- What's in season (batch 9). GENERATED by supabase/library/build.mjs from seasonal.mjs.",
  "-- Do not edit by hand: change the .mjs file and rebuild. Safe to re-run. Seasons are approximate Northeast",
  "-- (NYC area) harvest windows in our own words.",
  "",
  ...seasonalSQL,
].join("\n"));
{
  const lines = weeknight.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS9.length);
  PARTS9.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS9.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header9(i + 1, PARTS9.length), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 9: ${seasonalProduce.length} in-season produce items, ${weeknight.length} recipes.`);

// ---- batch 10: filling gaps (spring, world cuisines, appliances, cooking for one, babies, sauces and drinks) ----
const PARTS10 = ["20261230000101_recipe_library_batch10_1", "20261230000102_recipe_library_batch10_2",
  "20261230000103_recipe_library_batch10_3"];
const header10 = (i, n) => [
  `-- Recipe library seed, batch 10 (recipes, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_more7.mjs.`,
  "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
  "-- Originals written for Tote & Table. Nutrition and cost are per-serving estimates.",
  "",
];
{
  const lines = more7.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS10.length);
  PARTS10.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS10.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header10(i + 1, PARTS10.length), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 10: ${more7.length} recipes (${more7.filter((r) => r.inf).length} for babies).`);

// ---- batch 11: boards, finger foods and appetizers ----
const PART11_ITEMS = "20270101000002_party_food_items";
const PARTS11 = ["20270101000003_party_food_recipes_1", "20270101000004_party_food_recipes_2"];
writeFileSync(`${outDir}${PART11_ITEMS}.sql`, [
  "-- Board items (batch 11). GENERATED by supabase/library/build.mjs from recipes_party.mjs.",
  "-- Do not edit by hand: change the .mjs file and rebuild. Safe to re-run.",
  "",
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  ingredientsParty.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where household_id is null and name in (${ingredientsParty.map((i) => q(i.name)).join(", ")}));`,
  "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
  "select i.id, v.allergen, v.level from (values",
  ingredientsParty.flatMap((i) => [
    ...(i.attrs.c ?? []).map((a) => `  (${q(i.name)}, ${q(a)}, 'contains')`),
    ...(i.attrs.m ?? []).filter((a) => !(i.attrs.c ?? []).includes(a)).map((a) => `  (${q(i.name)}, ${q(a)}, 'may_contain')`),
  ]).join(",\n"),
  ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null;",
  "",
].join("\n"));
{
  const header11 = (i, n) => [
    `-- Boards, finger foods and appetizers (batch 11, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_party.mjs.`,
    "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
    "-- Originals written for Tote & Table. Nutrition and cost are per-serving estimates.",
    "",
  ];
  const lines = party.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS11.length);
  PARTS11.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS11.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header11(i + 1, PARTS11.length), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 11: ${ingredientsParty.length} new board items, ${party.length} boards, finger foods and appetizers.`);

// ---- batch 12: drinks and pairings ----
const PARTS12 = ["20270102000101_drinks_seed_1", "20270102000102_drinks_seed_2", "20270102000103_drinks_seed_3"];
// The pairing seed rewrites every seeded rule, so it is safe to re-run. When a later batch adds recipes with
// `pair` after this has been applied, copy this file to a new migration name so the live database picks them up.
const PAIRINGS_FILE = "20270102000201_drink_pairings_seed";
const ORIGINAL = "tote-and-table-original";
const header12 = (i, n) => [
  `-- Drinks (batch 12, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_drinks.mjs.`,
  "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
  "-- Originals written for Tote & Table. Nutrition and cost are per-serving estimates. Alcoholic drinks are 21+ only.",
  "",
];
const itemsSQL = (list) => [
  "insert into public.ingredients(name, category, aisle, storage_guide, shelf_life_days, perishable, staple, emoji, animal_product, added_sugar, alcohol, infant_min_months, infant_note, reviewed) values",
  list.map((i) => `  (${[q(i.name), q(i.category), q(i.aisle), q(i.guide), i.shelf, i.per, false, "''", q(i.attrs.a ?? null),
    !!i.attrs.sugar, !!i.attrs.alcohol, i.attrs.inf ?? "null", q(i.attrs.note ?? null), true].join(", ")})`).join(",\n"),
  "on conflict (name) where household_id is null do update set",
  "  category = excluded.category, aisle = excluded.aisle, storage_guide = excluded.storage_guide,",
  "  animal_product = excluded.animal_product, added_sugar = excluded.added_sugar, alcohol = excluded.alcohol,",
  "  infant_min_months = excluded.infant_min_months, infant_note = excluded.infant_note, reviewed = true;",
  "",
  `delete from public.ingredient_allergens where ingredient_id in (select id from public.ingredients where household_id is null and name in (${list.map((i) => q(i.name)).join(", ")}));`,
  ...(list.some((i) => (i.attrs.c ?? []).length || (i.attrs.m ?? []).length) ? [
    "insert into public.ingredient_allergens(ingredient_id, allergen, level)",
    "select i.id, v.allergen, v.level from (values",
    list.flatMap((i) => [
      ...(i.attrs.c ?? []).map((a) => `  (${q(i.name)}, ${q(a)}, 'contains')`),
      ...(i.attrs.m ?? []).filter((a) => !(i.attrs.c ?? []).includes(a)).map((a) => `  (${q(i.name)}, ${q(a)}, 'may_contain')`),
    ]).join(",\n"),
    ") v(name, allergen, level) join public.ingredients i on i.name = v.name and i.household_id is null;",
  ] : []),
  "",
];
const kindOf = new Map([
  ...drinks.filter((r) => r.k).map((r) => [r.t, r.k]),
  ...Object.entries(existingKinds).flatMap(([k, list]) => list.map((t) => [t, k])),
]);
const kindsSQL = [
  "-- Drink kinds (new drinks and the ones already in the library)",
  "update public.recipes r set drink_kind = v.kind from (values",
  [...kindOf].map(([t, k]) => `  (${q(t)}, ${q(k)})`).join(",\n"),
  ") v(title, kind) where r.household_id is null and r.title = v.title;",
  "",
];
const drinkTail = [
  "",
  "-- Fail the migration on drink problems (missing kinds, alcohol in the wrong place)",
  "do $$",
  "declare msg text;",
  "begin",
  "  select string_agg(coalesce(title, '?') || ': ' || issue, E'\\n') into msg from private.drink_issues();",
  "  if msg is not null then raise exception 'Drink issues:%', E'\\n' || msg; end if;",
  "end $$;",
  "",
];
{
  const lines = drinks.map((r) => recipeLine({ ...r, source_id: ORIGINAL }));
  const per = Math.ceil(lines.length / 2);
  writeFileSync(`${outDir}${PARTS12[0]}.sql`, [
    ...header12(1, PARTS12.length),
    "-- New bar and drink items",
    ...itemsSQL(drinkItems),
    "-- Names people type for them",
    "insert into public.ingredient_aliases(alias, ingredient_id)",
    "select v.alias, i.id from (values",
    Object.entries(drinkAliases).map(([a, t]) => `  (${q(a)}, ${q(t)})`).join(",\n"),
    ") v(alias, name) join public.ingredients i on i.name = v.name and i.household_id is null",
    "on conflict (alias) do nothing;",
    "",
  ].join("\n"));
  [lines.slice(0, per), lines.slice(per)].forEach((chunk, i) => {
    const last = i === 1;
    writeFileSync(`${outDir}${PARTS12[i + 1]}.sql`, [...header12(i + 2, PARTS12.length), ...chunk,
      ...(last ? ["", ...kindsSQL, ...tail, ...drinkTail] : [""])].join("\n"));
  });
}
// Pairing rules: [drink style, drink title, food title, cuisine, category, item, protein, note, weight]
const pairRows = [];
const addRule = (drink, match, value, note, weight) => {
  const x = drinkRef(drink);
  for (const v of Array.isArray(value) ? value : [value])
    pairRows.push([x.style ?? null, x.recipe ?? null, match === "rec" ? v : null, match === "cu" ? v : null,
      match === "cat" ? v : null, match === "ing" ? v : null, match === "pro" ? v : null, note, weight]);
};
const styleBy = new Map(drinkStyles.map((s) => [s[0], s]));
for (const [d, match, value, note, weight] of pairingRules) addRule(d, match, value, note, weight);
for (const r of drinks) for (const [match, value, note, weight] of r.go ?? []) addRule(`r:${r.t}`, match, value, note, weight);
for (const r of pairedFoods) for (const p of r.pair) {
  const [d, note] = Array.isArray(p) ? p : [p, null];
  const s = styleBy.get(d);
  addRule(d, "rec", r.t, note ?? (s ? `${s[1]} is a good match for this dish. ${s[5]}` : "Picked for this dish."), 3);
}
writeFileSync(`${outDir}${PAIRINGS_FILE}.sql`, [
  "-- Drink styles and drink-food pairing rules (batch 12). GENERATED by supabase/library/build.mjs from pairings.mjs,",
  "-- the `go` lists in recipes_drinks.mjs and `pair` lists on any recipe. Do not edit by hand. Safe to re-run: it",
  "-- rewrites every seeded rule. Rules naming a recipe that isn't in the database yet are skipped.",
  "",
  "insert into public.drink_styles(slug, label, family, alcoholic, examples, taste, serve, tip, sort) values",
  drinkStyles.map((s, n) => `  (${[q(s[0]), q(s[1]), q(s[2]), s[3], q(s[4]), q(s[5]), q(s[6]), q(s[7]), n + 1].join(", ")})`).join(",\n"),
  "on conflict (slug) do update set label = excluded.label, family = excluded.family, alcoholic = excluded.alcoholic,",
  "  examples = excluded.examples, taste = excluded.taste, serve = excluded.serve, tip = excluded.tip, sort = excluded.sort;",
  "",
  "delete from public.drink_pairings where seeded;",
  "insert into public.drink_pairings(drink_style, drink_recipe_id, food_recipe_id, food_cuisine, food_category, food_ingredient_id, food_protein, note, weight)",
  "select v.style, dr.id, fr.id, v.cuisine, v.category, i.id, v.protein, v.note, v.weight from (values",
  pairRows.map((x) => `  (${x.slice(0, 8).map(q).join(", ")}, ${x[8]})`).join(",\n"),
  ") v(style, drink, food, cuisine, category, item, protein, note, weight)",
  "left join public.recipes dr on dr.household_id is null and dr.title = v.drink",
  "left join public.recipes fr on fr.household_id is null and fr.title = v.food",
  "left join public.ingredients i on i.household_id is null and i.name = v.item",
  "where (v.drink is null or dr.id is not null) and (v.food is null or fr.id is not null) and (v.item is null or i.id is not null);",
  ...drinkTail,
].join("\n"));
console.log(`Batch 12: ${drinks.length} drink recipes (${drinks.filter((r) => DRINK_KINDS[r.k]).length} with alcohol), ${drinkItems.length} new items, ${drinkStyles.length} styles, ${pairRows.length} pairing rules (${pairedFoods.length} recipes with hand-picked pairs).`);
// ---- batch 13: meals for picky eaters (toddlers and kids) ----
const PARTS13 = ["20270103000002_picky_eater_recipes_1", "20270103000003_picky_eater_recipes_2"];
{
  const header13 = (i, n) => [
    `-- Meals for picky eaters (batch 13, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_picky.mjs.`,
    "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
    "-- Originals written for Tote & Table. Nutrition and cost are per-serving estimates.",
    "",
  ];
  const lines = picky.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS13.length);
  PARTS13.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS13.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header13(i + 1, PARTS13.length), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 13: ${picky.length} meals for picky eaters.`);

// ---- batch 14: NHLBI Deliciously Healthy Dinners + NHLBI recipe pages (public domain) ----
const PARTS14 = ["20270106000001_recipe_library_batch14_1", "20270106000002_recipe_library_batch14_2",
  "20270106000003_recipe_library_batch14_3"];
{
  const NHLBI_PAGES = "https://www.nhlbi.nih.gov/health/heart-healthy-living/healthy-foods/healthy-eating-recipes";
  const SOURCES14 = [
    "-- Sources for recipes adapted from NHLBI's Deliciously Healthy Dinners cookbook and its Healthy Eating Recipes pages",
    "insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values",
    ...nhlbiSource("nhlbi-deliciously-healthy-dinners", "Keep the Beat Recipes: Deliciously Healthy Dinners", NHLBI_PAGES,
      " NIH Publication No. 10-2921 (2009)."),
    ",",
    ...nhlbiSource("nhlbi-healthy-eating-recipes", "NHLBI Healthy Eating Recipes", NHLBI_PAGES,
      " Recipes from NHLBI community cookbooks (Stay Young at Heart, Honoring the Gift of Heart Health, Healthy Heart Healthy Family, Your Health Is Golden!, Heart Healthy Home Cooking African American Style); each recipe names its cookbook."),
    "on conflict (id) do nothing;",
    "",
  ];
  const header14 = (i, n) => [
    `-- Recipe library seed, batch 14 (recipes, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_nhlbi_dinners.mjs.`,
    "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
    "-- Recipes adapted from NHLBI (public domain, credited per recipe). Nutrition and cost are per-serving estimates.",
    "",
  ];
  const lines = nhlbiDinners.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS14.length);
  PARTS14.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS14.length - 1;
    writeFileSync(`${outDir}${name}.sql`,
      [...header14(i + 1, PARTS14.length), ...(i === 0 ? SOURCES14 : []), ...chunk, ...(last ? tail : [""])].join("\n"));
  });
}
console.log(`Batch 14: ${nhlbiDinners.length} NHLBI recipes (${nhlbiDinners.filter((r) => r.source_id === "nhlbi-deliciously-healthy-dinners").length} from Deliciously Healthy Dinners).`);

// ---- batch 15: Foodista (CC BY 4.0) and Opensource.com (CC BY-SA 4.0) ----
const PARTS15 = ["20270110000001_recipe_library_batch15_1", "20270110000002_recipe_library_batch15_2"];
{
  const SOURCES15 = [
    "-- Sources: both licenses allow commercial use with credit",
    "insert into public.recipe_sources(id, name, publisher, homepage_url, license, license_url, can_republish, attribution_required, share_alike, notes) values",
    "  ('foodista', 'Foodista', 'Foodista contributors', 'https://www.foodista.com', 'CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/', true, true, false,",
    "   'Terms of Use (https://www.foodista.com/terms, checked 2026-12-21) license Foodista content under Creative Commons Attribution. Credit the author and Foodista, link the page and say it was changed. Skip recipes that say they come from a published cookbook or chef. Photos are not used.'),",
    "  ('opensource-com', 'Opensource.com', 'Opensource.com contributors', 'https://opensource.com', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', true, true, true,",
    "   'Article \"9 tasty recipes to share, modify, and remix\" (2015). Credit the author, link the page and share our version under CC BY-SA 4.0. Photos are not used.')",
    "on conflict (id) do nothing;",
    "",
  ];
  const header15 = (i, n) => [
    `-- Recipe library seed, batch 15 (recipes, part ${i} of ${n}). GENERATED by supabase/library/build.mjs from recipes_open.mjs.`,
    "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
    "-- Adapted from openly licensed recipes, credited per recipe. Nutrition and cost are per-serving estimates.",
    "",
  ];
  const lines = openRecipes.map(recipeLine);
  const per = Math.ceil(lines.length / PARTS15.length);
  const kinds = openRecipes.filter((r) => r.k);
  PARTS15.forEach((name, i) => {
    const chunk = lines.slice(i * per, (i + 1) * per);
    const last = i === PARTS15.length - 1;
    writeFileSync(`${outDir}${name}.sql`, [...header15(i + 1, PARTS15.length),
      ...(i === 0 ? [...SOURCES15, "-- New items", ...itemsSQL(ingredientsOpen)] : []), ...chunk,
      ...(last ? ["", "update public.recipes r set drink_kind = v.kind from (values",
        kinds.map((r) => `  (${q(r.t)}, ${q(r.k)})`).join(",\n"),
        ") v(title, kind) where r.household_id is null and r.title = v.title;", ...tail, ...drinkTail] : [""])].join("\n"));
  });
}
console.log(`Batch 15: ${openRecipes.length} openly licensed recipes (${openRecipes.filter((r) => r.source_id === "foodista").length} Foodista), ${ingredientsOpen.length} new items.`);

// ---- batch 16 on: Wikibooks Cookbook (CC BY-SA 4.0), source row already added with the first sources ----
for (const { batch, day, parts, items, recipes } of WIKI_BATCHES) {
  const header = (i) => [
    `-- Recipe library seed, batch ${batch} (recipes, part ${i} of ${parts}). GENERATED by supabase/library/build.mjs from recipes_wikibooks*.mjs.`,
    "-- Do not edit by hand: change the .mjs file and rebuild. Recipes are upserted by title, so re-running is safe.",
    "-- Adapted from the Wikibooks Cookbook, credited per recipe; these versions are CC BY-SA 4.0. Nutrition and cost are per-serving estimates.",
    "",
  ];
  const lines = recipes.map(recipeLine);
  const per = Math.ceil(lines.length / parts);
  const kinds = recipes.filter((r) => r.k);
  for (let i = 0; i < parts; i++) {
    writeFileSync(`${outDir}${day}00000${i + 1}_recipe_library_batch${batch}_${i + 1}.sql`, [...header(i + 1),
      ...(i === 0 && items.length ? ["-- New items", ...itemsSQL(items)] : []), ...lines.slice(i * per, (i + 1) * per),
      ...(i === parts - 1 ? [...(kinds.length ? ["", "update public.recipes r set drink_kind = v.kind from (values",
        kinds.map((r) => `  (${q(r.t)}, ${q(r.k)})`).join(",\n"),
        ") v(title, kind) where r.household_id is null and r.title = v.title;"] : []), ...tail, ...drinkTail] : [""])].join("\n"));
  }
  console.log(`Batch ${batch}: ${recipes.length} Wikibooks recipes, ${items.length} new items.`);
}
