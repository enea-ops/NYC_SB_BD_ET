// Store units: how each ingredient is bought (shopping list and pantry). Kitchen measures for recipes are in units.ts.
// US quantities that make sense for each ingredient: eggs by the dozen, milk by the gallon, flour in 5 lb bags,
// spices by the jar, herbs by the bunch. Each ingredient gets a unit profile from its storage guide and name;
// the first unit is the usual way to buy it, the rest are alternatives (including kitchen measures for the pantry).
// Quantities are still saved as plain text ("1 dozen", "1/2 lb"), so nothing in the database changes.

import type { Ingredient } from "./supabase";

export interface Unit { id: string; one: string; many: string }

const U = (id: string, one = id, many = one): Unit => ({ id, one, many });
export const UNITS: Record<string, Unit> = Object.fromEntries([
  U("count", "", ""), U("dozen"), U("half dozen"), U("lb"), U("oz"), U("fl oz"),
  U("gallon", "gallon", "gallons"), U("half gallon", "half gallon", "half gallons"), U("quart", "quart", "quarts"),
  U("pint", "pint", "pints"), U("cup", "cup", "cups"), U("tbsp"), U("tsp"),
  U("bunch", "bunch", "bunches"), U("head", "head", "heads"), U("bag", "bag", "bags"), U("box", "box", "boxes"),
  U("can", "can", "cans"), U("jar", "jar", "jars"), U("bottle", "bottle", "bottles"), U("package", "package", "packages"),
  U("loaf", "loaf", "loaves"), U("carton", "carton", "cartons"), U("container", "container", "containers"),
  U("stick", "stick", "sticks"), U("block", "block", "blocks"), U("clove", "clove", "cloves"), U("piece", "piece", "pieces"),
  U("ear", "ear", "ears"), U("pouch", "pouch", "pouches"), U("pack", "pack", "packs"), U("bar", "bar", "bars"),
  U("packet", "packet", "packets"), U("tub", "tub", "tubs"), U("slice", "slice", "slices"),
  U("portion", "portion", "portions"),
].map((u) => [u.id, u]));

export interface Profile { units: string[]; amount: number }
const P = (amount: number, ...units: string[]): Profile => ({ amount, units });

// By storage guide (set on every catalog item)
const BY_GUIDE: Record<string, Profile> = {
  leafy_greens: P(1, "bag", "bunch", "head", "oz", "package"),
  tender_herbs: P(1, "bunch", "package"), hardy_herbs: P(1, "bunch", "package"), basil: P(1, "bunch", "package"),
  scallions: P(1, "bunch", "count"),
  berries: P(1, "pint", "package", "oz", "lb", "cup"),
  grapes_cherries: P(2, "lb", "bag", "cup"),
  bananas: P(1, "bunch", "count", "lb"),
  ripen_then_chill: P(3, "count", "lb", "bag"),
  apples: P(3, "lb", "count", "bag"),
  citrus: P(3, "count", "bag", "lb"),
  melons: P(1, "count", "lb", "container"),
  tomatoes: P(1, "lb", "count", "pint", "can"),
  potatoes: P(3, "lb", "bag", "count"),
  onions_garlic: P(3, "count", "lb", "bag"),
  winter_squash: P(1, "count", "lb"),
  root_veg: P(1, "lb", "bag", "bunch", "count"),
  crucifers: P(1, "head", "lb", "bag", "cup"),
  cabbage: P(1, "head", "bag", "lb"),
  summer_veg: P(2, "count", "lb", "bag"),
  asparagus: P(1, "bunch", "lb"),
  mushrooms: P(8, "oz", "lb", "package"),
  corn_peas: P(4, "ear", "lb", "cup"),
  celery: P(1, "bunch", "count"),
  fresh_roots_spice: P(1, "piece", "oz", "tbsp"),
  hot_climate_produce: P(2, "count", "lb"),
  sprouts: P(1, "package", "oz", "cup"),
  milk: P(1, "half gallon", "gallon", "quart", "pint", "cup", "fl oz"),
  cream: P(1, "pint", "quart", "cup", "fl oz", "tbsp"),
  cultured_dairy: P(1, "container", "oz", "cup", "tbsp"),
  hard_cheese: P(8, "oz", "lb", "block", "bag", "cup"),
  soft_cheese: P(8, "oz", "container", "package", "cup"),
  butter: P(1, "lb", "stick", "package", "tbsp", "cup"),
  eggs: P(1, "dozen", "half dozen", "count", "carton"),
  plant_milk: P(1, "half gallon", "quart", "carton", "cup"),
  juice: P(1, "half gallon", "bottle", "carton", "gallon", "fl oz"),
  raw_poultry: P(1, "lb", "package", "count", "oz"),
  ground_meat: P(1, "lb", "package", "oz"),
  whole_cuts: P(1, "lb", "package", "count", "oz"),
  cured_meat: P(1, "package", "lb", "oz", "slice"),
  deli_meat: P(0.5, "lb", "oz", "package", "slice"),
  fish: P(1, "lb", "oz", "count"),
  shellfish: P(1, "lb", "dozen", "oz", "bag"),
  smoked_fish: P(4, "oz", "package", "lb"),
  tofu: P(1, "block", "package", "oz"),
  bread: P(1, "loaf", "package", "count", "slice"),
  wraps: P(1, "package", "count"),
  fresh_dough: P(1, "package", "count", "can", "lb"),
  dips: P(1, "container", "oz", "cup", "tbsp"),
  fermented: P(1, "jar", "oz", "cup"),
  fresh_pasta: P(1, "package", "oz", "lb"),
  frozen: P(1, "bag", "box", "package", "lb", "oz", "cup"),
  ice_cream: P(1, "pint", "quart", "container", "half gallon"),
  dry_goods: P(1, "lb", "bag", "box", "oz", "cup"),
  whole_grain: P(2, "lb", "bag", "cup", "oz"),
  baking_dry: P(5, "lb", "bag", "box", "cup", "tbsp", "tsp"),
  canned: P(1, "can", "jar", "oz", "cup"),
  stock: P(1, "carton", "can", "quart", "cup"),
  nuts_seeds: P(8, "oz", "lb", "bag", "cup", "tbsp"),
  nut_butter: P(1, "jar", "oz", "tbsp", "cup"),
  oils: P(1, "bottle", "fl oz", "tbsp", "cup"),
  condiments_fridge: P(1, "jar", "bottle", "oz", "tbsp", "tsp"),
  shelf_condiments: P(1, "bottle", "fl oz", "tbsp", "tsp"),
  syrups: P(1, "bottle", "fl oz", "tbsp", "cup"),
  spices: P(1, "jar", "oz", "packet", "tsp", "tbsp"),
  dried_fruit: P(8, "oz", "bag", "lb", "cup"),
  snacks: P(1, "bag", "box", "package", "oz"),
  coffee_tea: P(1, "bag", "box", "oz", "lb", "can"),
  drinks: P(1, "bottle", "pack", "can", "carton", "gallon", "fl oz"),
  chocolate: P(1, "bar", "bag", "oz"),
  baby_jar: P(4, "jar", "pouch", "pack", "oz"),
  baby_dry: P(1, "box", "container", "oz"),
  formula: P(1, "can", "container", "oz", "fl oz"),
  breast_milk: P(4, "fl oz", "bottle", "bag"),
};

// Name rules beat the guide where the usual purchase is different
const BY_NAME: [RegExp, Profile][] = [
  // Cooked leftovers saved with "Cooked it" are counted in portions
  [/^leftover /, P(2, "portion", "container")],
  [/^(garlic|black garlic)$/, P(1, "head", "clove", "count", "tbsp")],
  [/(whole chicken|whole turkey|cornish hen|rotisserie chicken|turkey legs)/, P(1, "count", "lb")],
  [/(lettuce|^endive$|^radicchio$|^escarole$|^cauliflower$|^broccoli$|^romanesco$)/, P(1, "head", "bag", "lb")],
  [/^(corn on the cob)$/, P(4, "ear")],
  [/(cherry tomatoes|grape tomatoes)/, P(1, "pint", "package", "cup")],
  [/(egg whites|liquid egg)/, P(1, "carton", "cup", "fl oz")],
  [/(oysters|clams|mussels)$/, P(1, "dozen", "lb", "bag")],
  [/(hot dogs|bacon|sausage|bratwurst|kielbasa|chorizo)/, P(1, "package", "lb", "count", "slice")],
  [/(rolls|buns|bagels|croissants|muffins|english muffins|naan|pita|tortillas|flatbread|lavash|roti|chapati|wraps)/, P(1, "package", "count")],
  [/(extract|food coloring)$/, P(1, "bottle", "fl oz", "tsp")],
  [/^(yeast|instant yeast)$/, P(1, "packet", "jar", "tsp")],
  [/(baking powder|baking soda|cream of tartar|cornstarch|gelatin|agar)/, P(1, "box", "can", "tsp", "tbsp")],
  [/(sugar|flour)$/, P(5, "lb", "bag", "cup", "tbsp")],
  [/(spaghetti|penne|macaroni|fusilli|rigatoni|linguine|fettuccine|farfalle|orzo|ziti|pasta|lasagna|noodles|shells)/, P(1, "box", "lb", "bag", "oz")],
  [/(mayonnaise|mayo|jam|preserves|marmalade|curry paste|salsa|pesto|peanut butter|nut butter|honey|tahini)/, P(1, "jar", "oz", "tbsp")],
  [/^(black tea|green tea|herbal tea|chamomile tea|peppermint tea|chai tea|oolong tea|rooibos tea)$/, P(1, "box", "bag", "oz")],
  [/^(soda|seltzer|club soda|tonic water|ginger ale|beer|non-alcoholic beer|sports drinks|hard cider|kombucha)$/, P(1, "pack", "bottle", "can")],
  [/(wine|sake|vermouth|rum|bourbon|vodka|tequila|brandy)$/, P(1, "bottle", "fl oz", "cup")],
  [/^(bottled water|sparkling water)$/, P(1, "pack", "bottle", "gallon")],
  [/(ice cream|frozen yogurt|sorbet)/, P(1, "pint", "quart", "container")],
  [/^(ice)$/, P(1, "bag")],
  [/^(salt|kosher salt|sea salt|flaky sea salt|smoked salt|black pepper|white pepper|.*peppercorns)$/, P(1, "container", "jar", "oz", "tsp")],
  [/(stock|broth)$/, P(1, "carton", "can", "quart", "cup")],
  [/(chips|pretzels|crackers|cookies|cereal|granola$|puffs|popcorn$)/, P(1, "bag", "box", "oz")],
  [/(bars)$/, P(1, "box", "count")],
];

const GENERIC: Profile = P(1, "count", "lb", "oz", "package", "bag", "box", "bottle", "jar", "can", "bunch", "cup");

export function profileFor(ing: Pick<Ingredient, "name" | "storage_guide"> | null): Profile {
  if (!ing) return GENERIC;
  const n = ing.name.toLowerCase();
  const byName = BY_NAME.find(([re]) => re.test(n));
  if (byName) return byName[1];
  return (ing.storage_guide && BY_GUIDE[ing.storage_guide]) || GENERIC;
}

// Kitchen measures that can be added on any profile in the pantry
export const KITCHEN = ["cup", "tbsp", "tsp", "oz", "lb"];

const FRACTIONS: [number, string][] = [[0.25, "1/4"], [0.5, "1/2"], [0.75, "3/4"], [1 / 3, "1/3"], [2 / 3, "2/3"]];
export function formatAmount(n: number): string {
  const whole = Math.floor(n + 1e-9);
  const rest = n - whole;
  const f = FRACTIONS.find(([v]) => Math.abs(v - rest) < 0.02)?.[1];
  if (rest < 0.02) return String(whole);
  if (f) return whole ? `${whole} ${f}` : f;
  return String(Math.round(n * 100) / 100);
}

export function parseAmount(s: string): number | null {
  const t = s.trim();
  if (!t) return null;
  const m = t.match(/^(\d+)?\s*(?:(\d+)\/(\d+))?$|^(\d*\.\d+|\d+)$/);
  if (!m) return null;
  if (m[4]) return parseFloat(m[4]);
  const whole = m[1] ? parseInt(m[1], 10) : 0;
  const frac = m[2] && m[3] && +m[3] !== 0 ? +m[2] / +m[3] : 0;
  const v = whole + frac;
  return v > 0 ? v : null;
}

export function formatQty(amount: number, unitId: string): string {
  const u = UNITS[unitId] ?? U(unitId);
  const label = amount > 1 ? u.many : u.one;
  return label ? `${formatAmount(amount)} ${label}` : formatAmount(amount);
}

export function defaultQty(ing: Pick<Ingredient, "name" | "storage_guide"> | null): string {
  const p = profileFor(ing);
  return formatQty(p.amount, p.units[0]);
}

// A recipe measure ("2 tbsp", "a pinch", "3 cloves") is not something you buy. On the list and in the pantry
// show the usual store size instead, and keep the recipe amount as a note.
const RECIPE_MEASURE = /\b(tsp|tbsp|teaspoons?|tablespoons?|cups?|pinch|dash|handful|cloves?|sprigs?|leaves|stalks?|inch|to taste|slices?|splash|drizzle|few)\b/i;
export function shownQty(ing: Pick<Ingredient, "name" | "storage_guide">, qty: string | null): { main: string | null; note: string | null } {
  if (!qty) return { main: null, note: null };
  if (RECIPE_MEASURE.test(qty)) return { main: defaultQty(ing), note: `recipe uses ${qty}` };
  return { main: qty, note: null };
}
