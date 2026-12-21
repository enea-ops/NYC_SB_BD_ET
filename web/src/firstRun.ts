// The 60-second first run: what a new person ticks, and how three dinners are picked from it.
// Kept apart from the component so the matching rules are easy to read and to test.

/** The items most dinners in the library are built on, in the order people look for them.
 *  `name` is the catalog item that goes in the pantry; `label` is what the chip says. */
export const FIRST_RUN_ITEMS: { name: string; label: string }[] = [
  { name: "chicken breast", label: "Chicken" },
  { name: "ground beef", label: "Ground beef" },
  { name: "eggs", label: "Eggs" },
  { name: "salmon", label: "Salmon" },
  { name: "rice", label: "Rice" },
  { name: "pasta", label: "Pasta" },
  { name: "tortillas", label: "Tortillas" },
  { name: "potatoes", label: "Potatoes" },
  { name: "onion", label: "Onions" },
  { name: "garlic", label: "Garlic" },
  { name: "lemon", label: "Lemons" },
  { name: "ginger", label: "Ginger" },
  { name: "bell pepper", label: "Bell peppers" },
  { name: "carrots", label: "Carrots" },
  { name: "broccoli", label: "Broccoli" },
  { name: "spinach", label: "Spinach" },
  { name: "canned tomatoes", label: "Canned tomatoes" },
  { name: "black beans", label: "Black beans" },
  { name: "canned chickpeas", label: "Chickpeas" },
  { name: "chicken stock", label: "Chicken broth" },
  { name: "peas", label: "Frozen peas" },
  { name: "butter", label: "Butter" },
  { name: "milk", label: "Milk" },
  { name: "cheddar cheese", label: "Cheddar" },
  { name: "parmesan", label: "Parmesan" },
  { name: "mozzarella", label: "Mozzarella" },
];

// Close enough to cook with: if you ticked the first, recipes asking for the others still count.
// Only used to pick the three dinners; the rest of the app matches items exactly.
const FAMILIES: Record<string, string[]> = {
  "chicken stock": ["low-sodium chicken broth", "bone broth"],
  rice: ["white rice", "jasmine rice", "basmati rice", "brown rice", "frozen cooked jasmine rice"],
  pasta: ["spaghetti", "penne", "macaroni", "fusilli", "linguine", "rigatoni", "fettuccine", "farfalle", "ziti", "whole wheat pasta", "angel hair pasta", "shells pasta"],
  "canned tomatoes": ["diced tomatoes", "crushed tomatoes", "whole peeled tomatoes", "fire-roasted tomatoes"],
  "bell pepper": ["red bell pepper", "green bell pepper"],
  onion: ["yellow onion", "white onion", "sweet onion"],
  "chicken breast": ["chicken thighs", "chicken tenders"],
  "ground beef": ["lean ground beef"],
  tortillas: ["flour tortillas", "corn tortillas", "whole wheat tortillas"],
  "black beans": ["canned black beans"],
  "canned chickpeas": ["garbanzo beans"],
  milk: ["skim milk", "whole milk", "2% milk"],
  eggs: ["egg whites", "brown eggs"],
  butter: ["unsalted butter", "salted butter"],
  broccoli: ["frozen broccoli"],
  spinach: ["frozen spinach"],
  potatoes: ["russet potatoes", "yukon gold potatoes", "red potatoes", "baby potatoes"],
  mozzarella: ["shredded mozzarella", "fresh mozzarella"],
};
const FAMILY_OF = new Map<string, string>();
for (const [k, v] of Object.entries(FAMILIES)) for (const x of v) FAMILY_OF.set(x, k);
export const familyOf = (name: string) => FAMILY_OF.get(name) ?? name;

// Kitchen basics a recipe lists that aren't flagged as staples in the catalog, but that nobody
// should have to buy for a first dinner: a different oil or soy sauce works fine.
const BASICS = new Set(["vegetable oil", "canola oil", "cooking spray", "extra virgin olive oil", "peanut oil", "toasted sesame oil", "low-sodium soy sauce", "tamari", "water"]);
// Fresh herbs mostly finish a dish. Without them it's still dinner, so they're "nice to have".
const GARNISH = new Set(["parsley", "cilantro", "scallions", "basil", "mint", "dill", "fresh thyme", "chives", "fresh oregano"]);
// Dinner-tagged recipes that aren't a dinner on their own
const NOT_A_MEAL = ["sauce_condiment", "board", "drink", "dessert", "side", "appetizer", "finger_food", "baking_bread"];

export interface DinnerRow {
  id: number; title: string; minutes: number; skill_level: string; cuisine: string | null;
  needed: number; missing: string[]; categories: string[]; overnight: boolean;
}
export interface DinnerPick<R extends DinnerRow = DinnerRow> { r: R; have: number; total: number; need: string[]; nice: string[] }

/** Rank dinners by how little you'd have to buy, then how much of what you have they use, then speed. */
export function pickDinners<R extends DinnerRow>(rows: R[], pantry: Iterable<string>): DinnerPick<R>[] {
  const have = new Set([...pantry].map(familyOf));
  const scored = rows
    .filter((r) => !r.overnight && r.needed > 0 && !r.categories.some((c) => NOT_A_MEAL.includes(c)))
    .map((r) => {
      const gone = r.missing.filter((n) => !BASICS.has(n) && !have.has(familyOf(n)));
      const need = gone.filter((n) => !GARNISH.has(n));
      const nice = gone.filter((n) => GARNISH.has(n));
      return { r, have: r.needed - gone.length, total: r.needed, need, nice };
    })
    // It has to use something you have, and stay a short shop
    .filter((p) => p.have >= 2 && p.need.length <= 2);
  scored.sort((a, b) => a.need.length - b.need.length || b.have - a.have || a.nice.length - b.nice.length || a.r.minutes - b.r.minutes);
  // Spread the picks across cuisines when there's a choice at the same shopping distance
  const out: DinnerPick<R>[] = [];
  const cuisines = new Set<string>();
  for (const p of scored) {
    const c = p.r.cuisine ?? "";
    const tie = out.length > 0 && p.need.length === out[out.length - 1].need.length;
    if (c && cuisines.has(c) && tie) continue;
    out.push(p); cuisines.add(c);
  }
  // Anything skipped for variety goes after, so "show me others" still has the near misses
  return [...out, ...scored.filter((p) => !out.includes(p))];
}
