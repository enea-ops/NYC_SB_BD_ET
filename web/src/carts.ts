// Quick-start bases and example carts for the market list.
// Bases are ready-made groups to start a list from (proteins, veggies, fruit, staples...).
// Example carts turn "how many people, how many dinners, breakfasts and lunches" into a full shopping list with
// store-unit amounts. Everything is client-side; names are checked against the catalog before they're offered.

import type { Ingredient } from "./supabase";
import { formatQty, profileFor } from "./storeUnits";

export interface Base { id: string; label: string; note: string; items: string[] }

export const BASES: Base[] = [
  { id: "proteins", label: "Proteins", note: "Meat, fish, eggs and plant protein for the week",
    items: ["chicken thighs", "chicken breast", "ground beef", "ground turkey", "salmon", "shrimp", "pork chops", "eggs", "tofu", "canned tuna", "canned black beans", "canned chickpeas", "lentils"] },
  { id: "veggies", label: "Veggies", note: "Ones that cook fast and keep",
    items: ["onion", "garlic", "carrots", "broccoli", "spinach", "bell pepper", "zucchini", "tomatoes", "cucumber", "romaine lettuce", "mushrooms", "potatoes", "sweet potato", "frozen mixed vegetables"] },
  { id: "fruit", label: "Fruit", note: "Snacks, breakfasts and lunchboxes",
    items: ["bananas", "apples", "oranges", "strawberries", "blueberries", "grapes", "lemon", "avocado", "frozen mixed berries"] },
  { id: "staples", label: "Pantry staples", note: "The basics most recipes lean on",
    items: ["salt", "black pepper", "olive oil", "neutral oil", "flour", "sugar", "rice", "pasta", "canned tomatoes", "tomato paste", "chicken stock", "garlic powder", "soy sauce", "butter"] },
  { id: "breakfast", label: "Breakfast", note: "Mornings covered",
    items: ["eggs", "milk", "bread", "butter", "rolled oats", "plain yogurt", "granola", "breakfast cereal", "peanut butter", "bananas", "orange juice", "coffee"] },
  { id: "lunch", label: "Lunch and snacks", note: "Sandwiches, wraps and grab-and-go",
    items: ["bread", "smoked turkey", "cheddar cheese", "tortillas", "hummus", "crackers", "string cheese", "baby carrots", "apples", "peanut butter", "jam"] },
  { id: "backups", label: "Cans for busy nights", note: "Shelf-stable meals and sides for days you don't cook",
    items: ["chili, canned", "nacho cheese sauce", "tortilla chips", "refried beans", "canned black beans", "canned corn", "canned green beans", "canned soup", "chicken noodle soup", "canned tuna", "pasta", "marinara sauce", "canned peaches", "cream of mushroom soup"] },
  { id: "freezer", label: "Freezer backups", note: "Keeps for months, cooks from frozen",
    items: ["frozen mixed vegetables", "frozen broccoli", "frozen spinach", "frozen corn", "frozen mixed berries", "frozen shrimp", "frozen chicken breasts", "frozen dumplings", "frozen pizza", "frozen french fries", "frozen waffles"] },
  { id: "taco", label: "Taco night", note: "Everything for tacos or burrito bowls",
    items: ["ground beef", "corn tortillas", "tortillas", "salsa", "sour cream", "cheddar cheese", "romaine lettuce", "tomatoes", "avocado", "lime", "canned black beans", "rice", "cumin", "chili powder"] },
];

// ---------- example carts ----------
export type CartStyle = "everyday" | "budget" | "vegetarian" | "quick";
export const CART_STYLES: { id: CartStyle; label: string; note: string }[] = [
  { id: "everyday", label: "Everyday", note: "A mix of chicken, beef, fish and plenty of vegetables" },
  { id: "budget", label: "Budget", note: "Cheaper cuts, beans, eggs and long-keeping produce" },
  { id: "vegetarian", label: "Vegetarian", note: "Tofu, beans, lentils and eggs" },
  { id: "quick", label: "Quick", note: "Things that cook in about 20 minutes" },
];

// [name, unit, amount per person per meal (or per meal when perMeal), round up to this step]
type Rule = [string, string, number, number, boolean?];

const PROTEIN: Record<CartStyle, Rule[]> = {
  everyday: [["chicken thighs", "lb", 0.33, 0.5], ["ground beef", "lb", 0.33, 1], ["salmon", "lb", 0.33, 0.5], ["chicken breast", "lb", 0.33, 0.5], ["pork chops", "count", 1, 1], ["shrimp", "lb", 0.33, 0.5], ["ground turkey", "lb", 0.33, 1]],
  budget: [["chicken thighs", "lb", 0.33, 1], ["canned black beans", "can", 0.4, 1], ["eggs", "dozen", 0.17, 1], ["ground turkey", "lb", 0.33, 1], ["lentils", "lb", 0.125, 1], ["whole chicken", "count", 0.25, 1]],
  vegetarian: [["tofu", "block", 0.35, 1], ["canned chickpeas", "can", 0.4, 1], ["canned black beans", "can", 0.4, 1], ["eggs", "dozen", 0.17, 1], ["lentils", "lb", 0.125, 1]],
  quick: [["shrimp", "lb", 0.33, 0.5], ["ground beef", "lb", 0.33, 1], ["rotisserie chicken", "count", 0.25, 1], ["eggs", "dozen", 0.17, 1], ["chicken breast", "lb", 0.33, 0.5], ["canned tuna", "can", 0.5, 1]],
};
const VEG: Record<CartStyle, Rule[]> = {
  everyday: [["broccoli", "head", 0.34, 1], ["bell pepper", "count", 0.5, 1], ["spinach", "bag", 0.34, 1], ["carrots", "lb", 0.25, 1], ["zucchini", "count", 0.5, 1], ["green beans", "lb", 0.25, 0.5]],
  budget: [["carrots", "lb", 0.25, 1], ["cabbage", "head", 0.2, 1], ["frozen mixed vegetables", "bag", 0.34, 1], ["frozen broccoli", "bag", 0.34, 1], ["sweet potato", "count", 0.5, 1]],
  vegetarian: [["spinach", "bag", 0.34, 1], ["broccoli", "head", 0.34, 1], ["bell pepper", "count", 0.5, 1], ["mushrooms", "oz", 3, 8], ["zucchini", "count", 0.5, 1], ["sweet potato", "count", 0.5, 1]],
  quick: [["spring mix", "package", 0.34, 1], ["frozen broccoli", "bag", 0.34, 1], ["cherry tomatoes", "pint", 0.34, 1], ["frozen mixed vegetables", "bag", 0.34, 1], ["snap peas", "lb", 0.25, 0.5]],
};
const STARCH: Record<CartStyle, Rule[]> = {
  everyday: [["rice", "lb", 0.1, 1], ["pasta", "box", 0.25, 1], ["potatoes", "lb", 0.5, 1], ["tortillas", "package", 0.3, 1]],
  budget: [["rice", "lb", 0.1, 1], ["pasta", "box", 0.25, 1], ["potatoes", "lb", 0.5, 1], ["tortillas", "package", 0.3, 1]],
  vegetarian: [["rice", "lb", 0.1, 1], ["pasta", "box", 0.25, 1], ["quinoa", "lb", 0.12, 1], ["tortillas", "package", 0.3, 1]],
  quick: [["tortillas", "package", 0.3, 1], ["pasta", "box", 0.25, 1], ["naan", "package", 0.5, 1], ["rice", "lb", 0.1, 1]],
};
const AROMATICS: Rule[] = [["onion", "count", 0.5, 1, true], ["garlic", "head", 0.2, 1, true], ["lemon", "count", 0.25, 1, true]];
const BREAKFAST: Rule[] = [["eggs", "dozen", 1 / 6, 1], ["bread", "loaf", 0.1, 1], ["milk", "gallon", 1 / 16, 0.5], ["bananas", "count", 1, 1], ["plain yogurt", "container", 0.25, 1]];
const LUNCH: Rule[] = [["bread", "loaf", 0.1, 1], ["smoked turkey", "lb", 1 / 6, 0.5], ["cheddar cheese", "oz", 1, 8], ["apples", "count", 1, 1], ["baby carrots", "bag", 0.2, 1]];
const BASICS = ["olive oil", "salt", "black pepper"];

export interface CartLine { name: string; qty: string; why: string; have: boolean }

export function buildCart(opts: { people: number; dinners: number; breakfasts: number; lunches: number; style: CartStyle },
  known: Set<string>, have: Set<string>): CartLine[] {
  const { people, dinners, breakfasts, lunches, style } = opts;
  const totals = new Map<string, { unit: string; amount: number; step: number; why: Set<string> }>();
  const add = ([name, unit, per, step, perMeal]: Rule, meals: number, why: string) => {
    if (!known.has(name) || meals <= 0) return;
    const t = totals.get(name) ?? { unit, amount: 0, step, why: new Set<string>() };
    t.amount += per * meals * (perMeal ? 1 : people);
    t.why.add(why);
    totals.set(name, t);
  };
  // Rotate proteins, vegetables and starches across the dinners so the week has some variety.
  const rot = (rules: Rule[], i: number) => rules.filter((r) => known.has(r[0]))[i % Math.max(1, rules.filter((r) => known.has(r[0])).length)];
  for (let d = 0; d < dinners; d++) {
    const p = rot(PROTEIN[style], d); if (p) add(p, 1, "dinners");
    const v = rot(VEG[style], d); if (v) add(v, 1, "dinners");
    const v2 = rot(VEG[style], d + 3); if (v2 && v2 !== v) add(v2, 1, "dinners");
    const s = rot(STARCH[style], d); if (s) add(s, 1, "dinners");
  }
  for (const a of AROMATICS) add(a, dinners, "dinners");
  for (const b of BREAKFAST) add(b, breakfasts, "breakfasts");
  for (const l of LUNCH) add(l, lunches, "lunches");

  const lines: CartLine[] = [];
  for (const [name, t] of totals) {
    const amount = Math.max(t.step, Math.ceil(t.amount / t.step - 1e-9) * t.step);
    lines.push({ name, qty: formatQty(amount, t.unit), why: [...t.why].join(", "), have: have.has(name) });
  }
  for (const b of BASICS) if (known.has(b) && !totals.has(b)) lines.push({ name: b, qty: "", why: "basics", have: have.has(b) });
  return lines;
}

// Usual store size, scaled up a little for bigger households (used for bases).
// Pantry basics (spices, oils, condiments, baking) don't scale with the number of people.
export function baseQty(ing: Ingredient | undefined, people: number): string | null {
  if (!ing) return null;
  const p = profileFor(ing);
  const basic = /^(spices|condiments|baking)$/.test(ing.category) || /salt|pepper|oil|sauce|powder|stock|broth/.test(ing.name);
  const factor = basic ? 1 : people >= 7 ? 3 : people >= 4 ? 2 : 1;
  return formatQty(p.amount * factor, p.units[0]);
}

// ---------- grocery packs ----------
// Ready-made, themed lists. Each one follows the same shape most weekly planners use: a couple of proteins,
// vegetable sides, a starch, salad or snack fillers, and a frozen backup or two, so the items cross over into
// several meals. Amounts are per person for a week of the meals the pack names, and scale with "Shopping for".
// Rough guide used for meat: about 1/3 lb raw boneless per adult per meal (3 to 4 oz cooked), a little less with
// bone-in or for kids. Sauces, spices and oils don't scale: one bottle covers a small or large household.
// Written for Tote & Table; the themes were inspired by common "easy week" and stock-up lists, not copied from them.

// [name, unit, amount per person, round up to this step, fixed = doesn't scale with people]
export type PackItem = [string, string, number, number, boolean?];
export interface Pack {
  id: string; title: string; blurb: string; good: string; ideas: string[]; items: PackItem[]; addOn?: boolean;
}

export const PACKS: Pack[] = [
  { id: "weeknight", title: "Weeknight basics", good: "4 to 5 dinners",
    blurb: "Ground beef and chicken thighs, veggie sides, a salad kit's worth of greens, snacks and a couple of freezer backups.",
    ideas: ["Tacos or burrito bowls", "Crispy chicken thighs with roasted broccoli", "Beef and rice bowls", "Big side salads all week"],
    items: [["ground beef", "lb", 0.5, 1], ["chicken thighs", "lb", 0.67, 0.5], ["broccoli", "head", 0.5, 1], ["green beans", "lb", 0.34, 0.5],
      ["sweet potato", "count", 1, 1], ["rice", "lb", 0.34, 1], ["romaine lettuce", "head", 0.34, 1], ["cherry tomatoes", "pint", 0.34, 1],
      ["cucumber", "count", 0.5, 1], ["ranch dressing", "bottle", 1, 1, true], ["onion", "count", 0.67, 1], ["garlic", "head", 1, 1, true],
      ["tortilla chips", "bag", 0.34, 1], ["salsa", "jar", 1, 1, true], ["frozen mixed vegetables", "bag", 0.5, 1], ["frozen french fries", "bag", 0.34, 1]] },
  { id: "pizza", title: "Frozen pizza night", good: "1 easy night", addOn: true,
    blurb: "Add to any week: pizzas, garlic bread and a quick salad so it still feels like dinner.",
    ideas: ["Pizza with a big green salad", "Garlic bread on the side", "Ice cream to finish"],
    items: [["frozen pizza", "count", 0.5, 1], ["frozen garlic bread", "package", 0.25, 1], ["spring mix", "package", 0.34, 1],
      ["cherry tomatoes", "pint", 0.25, 1], ["cucumber", "count", 0.34, 1], ["italian dressing", "bottle", 1, 1, true], ["ice cream", "container", 0.34, 1]] },
  { id: "taco", title: "Taco night", good: "1 to 2 nights", addOn: true,
    blurb: "Everything for tacos, nachos or burrito bowls. Leftovers turn into lunch.",
    ideas: ["Beef tacos", "Black bean burrito bowls", "Sheet-pan nachos with the leftovers"],
    items: [["ground beef", "lb", 0.34, 1], ["tortillas", "package", 0.34, 1], ["corn tortillas", "package", 0.25, 1], ["taco seasoning", "packet", 0.5, 1],
      ["cheddar cheese", "oz", 2, 8], ["salsa", "jar", 1, 1, true], ["sour cream", "container", 1, 1, true], ["romaine lettuce", "head", 0.25, 1],
      ["tomatoes", "count", 0.5, 1], ["avocado", "count", 0.5, 1], ["lime", "count", 0.5, 1], ["canned black beans", "can", 0.34, 1], ["rice", "lb", 0.25, 1]] },
  { id: "salad", title: "Salad week", good: "5 lunches or light dinners",
    blurb: "Greens, crunchy vegetables and two proteins that make a different bowl every day.",
    ideas: ["Chicken, feta and cucumber salad", "Chickpea salad with lemon dressing", "Egg and avocado bowls", "Wraps with whatever's left"],
    items: [["spring mix", "package", 0.67, 1], ["romaine lettuce", "head", 0.5, 1], ["cherry tomatoes", "pint", 0.5, 1], ["cucumber", "count", 1, 1],
      ["bell pepper", "count", 1, 1], ["carrots", "lb", 0.25, 1], ["red onion", "count", 0.34, 1], ["avocado", "count", 1, 1],
      ["chicken breast", "lb", 0.67, 0.5], ["canned chickpeas", "can", 0.5, 1], ["eggs", "dozen", 0.34, 1], ["feta", "oz", 2, 4],
      ["sunflower seeds", "bag", 1, 1, true], ["olive oil", "bottle", 1, 1, true], ["balsamic vinegar", "bottle", 1, 1, true], ["lemon", "count", 1, 1]] },
  { id: "sheetpan", title: "Sheet-pan dinners", good: "4 dinners",
    blurb: "One pan, one oven: chicken, sausage and sturdy vegetables that roast in the same 30 minutes.",
    ideas: ["Chicken thighs with potatoes and lemon", "Kielbasa with peppers and onions", "Roasted vegetable grain bowls"],
    items: [["chicken thighs", "lb", 0.67, 0.5], ["kielbasa", "package", 0.25, 1], ["potatoes", "lb", 0.75, 1], ["broccoli", "head", 0.34, 1],
      ["brussels sprouts", "lb", 0.25, 0.5], ["bell pepper", "count", 0.75, 1], ["red onion", "count", 0.5, 1], ["lemon", "count", 0.5, 1],
      ["olive oil", "bottle", 1, 1, true], ["garlic powder", "jar", 1, 1, true], ["italian seasoning", "jar", 1, 1, true]] },
  { id: "prep", title: "Meal prep Sunday", good: "5 lunches + snacks",
    blurb: "Cook once on the weekend: a lean protein, a grain, roasted vegetables and grab-and-go snacks.",
    ideas: ["Chicken, rice and broccoli boxes", "Turkey taco bowls", "Egg bites for breakfast", "Hummus and veggie snack packs"],
    items: [["chicken breast", "lb", 0.75, 0.5], ["ground turkey", "lb", 0.5, 1], ["eggs", "dozen", 0.34, 1], ["rice", "lb", 0.34, 1],
      ["sweet potato", "count", 1, 1], ["broccoli", "head", 0.5, 1], ["spinach", "bag", 0.5, 1], ["frozen mixed vegetables", "bag", 0.34, 1],
      ["greek yogurt", "container", 0.34, 1], ["hummus", "container", 0.34, 1], ["baby carrots", "bag", 0.34, 1], ["salsa", "jar", 1, 1, true], ["soy sauce", "bottle", 1, 1, true]] },
  { id: "one", title: "Cooking for one", good: "a week for 1",
    blurb: "Small amounts that cross over: the same spinach, eggs and tortillas show up in breakfast, lunch and dinner. Freeze half the protein.",
    ideas: ["Spinach and cheese omelet", "Shrimp tacos", "Salmon rice bowl", "Bean and cheese quesadilla"],
    items: [["eggs", "dozen", 1, 1], ["spinach", "bag", 1, 1], ["parmesan", "oz", 4, 4], ["frozen shrimp", "bag", 1, 1], ["salmon", "lb", 0.5, 0.5],
      ["rice", "lb", 1, 1], ["tortillas", "package", 1, 1], ["canned black beans", "can", 1, 1], ["cheddar cheese", "oz", 8, 8],
      ["greek yogurt", "container", 1, 1], ["bananas", "count", 4, 1], ["cherry tomatoes", "pint", 1, 1], ["frozen mixed vegetables", "bag", 1, 1]] },
  { id: "family", title: "Family week", good: "5 dinners + lunches",
    blurb: "Kid-friendly dinners, lunchbox fillers and snacks. Built around 4 people, and scales either way.",
    ideas: ["Spaghetti and meatballs", "Chicken nuggets with peas and carrots", "Grilled cheese and tomato soup", "PB&J and apple slices for lunch"],
    items: [["pasta", "box", 0.5, 1], ["marinara sauce", "jar", 0.34, 1], ["frozen meatballs", "bag", 0.25, 1], ["frozen chicken nuggets", "bag", 0.25, 1],
      ["ground beef", "lb", 0.34, 1], ["frozen peas and carrots", "bag", 0.25, 1], ["condensed tomato soup", "can", 0.5, 1], ["bread", "loaf", 0.5, 1],
      ["cheddar cheese", "oz", 4, 8], ["peanut butter", "jar", 1, 1, true], ["jam", "jar", 1, 1, true], ["apples", "count", 2, 1], ["bananas", "count", 2, 1],
      ["baby carrots", "bag", 0.34, 1], ["string cheese", "package", 0.25, 1], ["milk", "gallon", 0.34, 0.5], ["plain yogurt", "container", 0.25, 1]] },
  { id: "budget", title: "Budget stretch", good: "6 to 7 dinners",
    blurb: "A whole chicken, beans, lentils, eggs and long-keeping produce that go a long way.",
    ideas: ["Roast chicken, then chicken soup from the bones", "Lentil and carrot stew", "Black bean and rice burritos", "Cabbage and potato hash with eggs"],
    items: [["whole chicken", "count", 0.25, 1], ["ground turkey", "lb", 0.34, 1], ["black beans", "lb", 0.25, 1], ["lentils", "lb", 0.25, 1],
      ["eggs", "dozen", 0.5, 1], ["rice", "lb", 0.5, 1], ["pasta", "box", 0.34, 1], ["cabbage", "head", 0.34, 1], ["carrots", "lb", 0.5, 1],
      ["onion", "count", 1, 1], ["potatoes", "lb", 1, 1], ["canned tomatoes", "can", 0.5, 1], ["frozen mixed vegetables", "bag", 0.5, 1],
      ["bananas", "count", 3, 1], ["rolled oats", "container", 0.25, 1]] },
  { id: "lazy", title: "Lazy week", good: "5 low-effort dinners",
    blurb: "Almost nothing to chop: a rotisserie chicken, bagged salad, dumplings and things that heat in minutes.",
    ideas: ["Rotisserie chicken wraps with slaw", "Dumplings with steamed vegetables", "Soup and grilled cheese", "Nacho plate night"],
    items: [["rotisserie chicken", "count", 0.34, 1], ["coleslaw mix", "bag", 0.34, 1], ["spring mix", "package", 0.34, 1], ["tortillas", "package", 0.34, 1],
      ["hummus", "container", 0.34, 1], ["frozen dumplings", "bag", 0.34, 1], ["frozen stir-fry vegetables", "bag", 0.34, 1], ["instant rice", "box", 0.25, 1],
      ["canned soup", "can", 1, 1], ["bread", "loaf", 0.25, 1], ["cheddar cheese", "oz", 3, 8], ["tortilla chips", "bag", 0.34, 1], ["nacho cheese sauce", "can", 1, 1, true],
      ["frozen burritos", "count", 1, 1], ["apples", "count", 2, 1]] },
  { id: "stirfry", title: "Stir-fry week", good: "4 dinners",
    blurb: "Fast, high-heat dinners from one set of sauces and a rotating protein.",
    ideas: ["Chicken and broccoli stir-fry", "Garlic shrimp with snap peas", "Tofu fried rice", "Sesame noodles"],
    items: [["chicken thighs", "lb", 0.5, 0.5], ["frozen shrimp", "bag", 0.25, 1], ["tofu", "block", 0.34, 1], ["eggs", "dozen", 0.25, 1],
      ["rice", "lb", 0.34, 1], ["rice noodles", "package", 0.25, 1], ["broccoli", "head", 0.34, 1], ["snap peas", "lb", 0.25, 0.5],
      ["frozen stir-fry vegetables", "bag", 0.34, 1], ["carrots", "lb", 0.25, 1], ["scallions", "bunch", 0.34, 1], ["garlic", "head", 1, 1, true],
      ["ginger", "piece", 1, 1, true], ["soy sauce", "bottle", 1, 1, true], ["sesame oil", "bottle", 1, 1, true]] },
  { id: "chili", title: "Soup and chili week", good: "4 dinners + leftovers",
    blurb: "Big pots that freeze well: a beef chili and a chicken noodle soup, with bread and toppings.",
    ideas: ["Beef and bean chili", "Chicken noodle soup", "Chili-topped baked potatoes", "Freeze a few portions for later"],
    items: [["ground beef", "lb", 0.5, 1], ["chicken thighs", "lb", 0.5, 0.5], ["canned kidney beans", "can", 0.5, 1], ["chili beans", "can", 0.5, 1],
      ["diced tomatoes", "can", 0.5, 1], ["chicken stock", "carton", 0.5, 1], ["onion", "count", 1, 1], ["bell pepper", "count", 0.5, 1],
      ["carrots", "lb", 0.34, 1], ["celery", "bunch", 0.25, 1], ["egg noodles", "bag", 0.25, 1], ["potatoes", "lb", 0.5, 1], ["bread", "loaf", 0.25, 1],
      ["cheddar cheese", "oz", 2, 8], ["sour cream", "container", 1, 1, true], ["chili powder", "jar", 1, 1, true]] },
  { id: "snacks", title: "Snack drawer", good: "a week of snacks", addOn: true,
    blurb: "Crunchy, sweet and fresh options so nobody raids dinner ingredients.",
    ideas: ["Chips and salsa", "Apple slices with peanut butter", "Hummus and carrots", "Popcorn movie night"],
    items: [["tortilla chips", "bag", 0.34, 1], ["salsa", "jar", 1, 1, true], ["popcorn", "bag", 0.34, 1], ["crackers", "box", 0.34, 1], ["string cheese", "package", 0.25, 1],
      ["apples", "count", 3, 1], ["grapes", "lb", 0.5, 1], ["baby carrots", "bag", 0.34, 1], ["hummus", "container", 0.34, 1], ["almonds", "bag", 0.25, 1],
      ["granola bars", "box", 0.34, 1], ["dark chocolate", "bar", 0.5, 1]] },
  { id: "breakfast", title: "Breakfast and lunchbox", good: "5 breakfasts + lunches", addOn: true,
    blurb: "Mornings and packed lunches covered without thinking about it.",
    ideas: ["Eggs and toast", "Yogurt with granola and berries", "Overnight oats", "Turkey and cheese wraps"],
    items: [["eggs", "dozen", 0.5, 1], ["bread", "loaf", 0.34, 1], ["milk", "gallon", 0.34, 0.5], ["rolled oats", "container", 0.25, 1], ["greek yogurt", "container", 0.34, 1],
      ["granola", "bag", 0.25, 1], ["bananas", "count", 3, 1], ["strawberries", "pint", 0.5, 1], ["smoked turkey", "lb", 0.34, 0.5], ["cheddar cheese", "oz", 3, 8],
      ["tortillas", "package", 0.25, 1], ["coffee", "bag", 1, 1, true], ["orange juice", "carton", 0.34, 1]] },
  { id: "stockup", title: "Pantry stock-up", good: "once, then top up",
    blurb: "Shelf-stable and frozen basics that make most recipes possible. Buy once, then only replace what runs out.",
    ideas: ["Pasta with canned tomatoes", "Bean chili from the cupboard", "Fried rice from frozen veg and eggs", "Overnight oats"],
    items: [["rice", "lb", 1, 2, true], ["pasta", "box", 0.5, 1], ["rolled oats", "container", 1, 1, true], ["canned tomatoes", "can", 1, 1], ["tomato paste", "can", 1, 1, true],
      ["canned black beans", "can", 0.75, 1], ["canned chickpeas", "can", 0.5, 1], ["chicken stock", "carton", 0.5, 1], ["peanut butter", "jar", 1, 1, true],
      ["olive oil", "bottle", 1, 1, true], ["soy sauce", "bottle", 1, 1, true], ["flour", "bag", 1, 1, true], ["sugar", "bag", 1, 1, true],
      ["salt", "container", 1, 1, true], ["black pepper", "jar", 1, 1, true], ["garlic powder", "jar", 1, 1, true], ["frozen mixed vegetables", "bag", 0.5, 1],
      ["frozen mixed berries", "bag", 0.34, 1], ["frozen chicken breasts", "bag", 0.25, 1]] },
  { id: "cookout", title: "Cookout", good: "1 backyard party", addOn: true,
    blurb: "Burgers, hot dogs and the sides. About one burger or two hot dogs per adult; kids eat about half.",
    ideas: ["Cheeseburgers and hot dogs", "Grilled corn", "Slaw and chips on the side", "Watermelon for dessert"],
    items: [["frozen burger patties", "count", 1, 4], ["hot dogs", "package", 0.15, 1], ["burger buns", "package", 0.15, 1], ["hot dog buns", "package", 0.15, 1],
      ["american cheese", "package", 0.1, 1], ["corn on the cob", "ear", 1, 1], ["coleslaw mix", "bag", 0.15, 1], ["potato chips", "bag", 0.2, 1],
      ["watermelon", "count", 0.1, 1], ["ketchup", "bottle", 1, 1, true], ["yellow mustard", "bottle", 1, 1, true], ["pickles", "jar", 1, 1, true],
      ["canned baked beans", "can", 0.2, 1], ["lemonade", "bottle", 0.25, 1]] },
  { id: "breakfastdinner", title: "Breakfast for dinner", good: "1 night", addOn: true,
    blurb: "Pancakes, eggs and bacon at 6 pm. Cheap, fast and everyone's happy.",
    ideas: ["Pancakes with berries", "Bacon and scrambled eggs", "Hash browns", "Breakfast tacos with the leftovers"],
    items: [["pancake mix", "box", 1, 1, true], ["eggs", "dozen", 0.25, 1], ["bacon", "package", 0.25, 1], ["frozen hash browns", "bag", 0.25, 1],
      ["maple syrup", "bottle", 1, 1, true], ["strawberries", "pint", 0.25, 1], ["blueberries", "pint", 0.25, 1], ["orange juice", "carton", 0.25, 1]] },
  { id: "tenmeals", title: "10 items, 10 meals", good: "a full week",
    blurb: "A small set that crosses over into tacos, chili, stuffed peppers, fried rice, loaded sweet potatoes and more. Fewer things to buy, nothing goes to waste.",
    ideas: ["Tacos or taco bowls", "Chili with sweet potato", "Stuffed peppers", "Fried rice", "Loaded sweet potatoes", "Sweet potato quesadillas"],
    items: [["chicken thighs", "lb", 1, 0.5], ["canned black beans", "can", 1, 1], ["rice", "lb", 0.5, 1], ["sweet potato", "count", 2, 1],
      ["bell pepper", "count", 2, 1], ["coleslaw mix", "bag", 0.5, 1], ["spinach", "bag", 0.5, 1], ["frozen corn", "bag", 0.34, 1],
      ["diced tomatoes", "can", 0.75, 1], ["corn tortillas", "package", 0.5, 1]] },
  { id: "mediterranean", title: "Mediterranean week", good: "5 dinners + lunches",
    blurb: "Olive oil, fish, beans, big salads and grains. Bright, fresh and easy to mix and match.",
    ideas: ["Sheet-pan salmon with lemon and zucchini", "Chickpea, cucumber and feta salad", "Orzo with spinach and olives", "Hummus and pita lunch plates"],
    items: [["salmon", "lb", 0.5, 0.5], ["chicken thighs", "lb", 0.5, 0.5], ["canned chickpeas", "can", 0.75, 1], ["orzo", "box", 0.25, 1], ["farro", "bag", 0.2, 1],
      ["cucumber", "count", 1, 1], ["cherry tomatoes", "pint", 0.5, 1], ["red onion", "count", 0.34, 1], ["zucchini", "count", 1, 1], ["spinach", "bag", 0.5, 1],
      ["lemon", "count", 1, 1], ["feta", "oz", 2, 4], ["kalamata olives", "jar", 1, 1, true], ["hummus", "container", 0.34, 1], ["pita", "package", 0.34, 1],
      ["greek yogurt", "container", 0.25, 1], ["extra virgin olive oil", "bottle", 1, 1, true], ["dried oregano", "jar", 1, 1, true], ["walnuts", "bag", 1, 1, true]] },
  { id: "latin", title: "Rice, beans and sazón", good: "5 dinners",
    blurb: "A Latin-kitchen base: rice and beans, sofrito and seasoning, chicken and beef, plantains and fresh toppings.",
    ideas: ["Arroz con pollo", "Picadillo with rice", "Black beans and sweet plantains", "Chicken tacos with queso fresco"],
    items: [["chicken thighs", "lb", 0.67, 0.5], ["ground beef", "lb", 0.34, 1], ["white rice", "lb", 0.5, 1], ["canned black beans", "can", 0.5, 1],
      ["canned pinto beans", "can", 0.34, 1], ["sofrito", "jar", 1, 1, true], ["sazon seasoning", "box", 1, 1, true], ["adobo seasoning", "jar", 1, 1, true],
      ["plantains", "count", 1, 1], ["onion", "count", 0.67, 1], ["bell pepper", "count", 0.67, 1], ["tomatoes", "count", 0.5, 1], ["cilantro", "bunch", 0.34, 1],
      ["lime", "count", 1, 1], ["avocado", "count", 0.5, 1], ["queso fresco", "package", 0.25, 1], ["corn tortillas", "package", 0.34, 1]] },
  { id: "asian", title: "Noodles, rice and dumplings", good: "4 dinners",
    blurb: "A starter Asian pantry plus fresh greens: the sauces carry through stir-fries, noodle bowls and fried rice.",
    ideas: ["Garlic bok choy with rice", "Dumplings with chili crisp", "Ramen with a soft egg", "Kimchi fried rice"],
    items: [["jasmine rice", "lb", 0.5, 1], ["ramen noodles", "package", 0.5, 1], ["frozen dumplings", "bag", 0.34, 1], ["tofu", "block", 0.34, 1],
      ["eggs", "dozen", 0.34, 1], ["ground pork", "lb", 0.34, 1], ["bok choy", "lb", 0.34, 0.5], ["scallions", "bunch", 0.5, 1], ["garlic", "head", 1, 1, true],
      ["ginger", "piece", 1, 1, true], ["soy sauce", "bottle", 1, 1, true], ["oyster sauce", "bottle", 1, 1, true], ["rice vinegar", "bottle", 1, 1, true],
      ["sesame oil", "bottle", 1, 1, true], ["chili crisp", "jar", 1, 1, true], ["kimchi", "jar", 0.25, 1], ["frozen edamame", "bag", 0.25, 1]] },
  { id: "indian", title: "Dal and curry week", good: "4 dinners",
    blurb: "Lentils, chickpeas and a handful of spices that cover dal, chana masala and a vegetable curry.",
    ideas: ["Red lentil dal with rice", "Chana masala", "Spinach and paneer", "Aloo gobi (potato and cauliflower)"],
    items: [["red lentils", "lb", 0.34, 1], ["canned chickpeas", "can", 0.5, 1], ["basmati rice", "lb", 0.5, 1], ["paneer", "package", 0.25, 1],
      ["spinach", "bag", 0.5, 1], ["cauliflower", "head", 0.34, 1], ["potatoes", "lb", 0.5, 1], ["onion", "count", 1, 1], ["tomatoes", "count", 1, 1],
      ["ginger", "piece", 1, 1, true], ["garlic", "head", 1, 1, true], ["cilantro", "bunch", 0.34, 1], ["serrano peppers", "count", 1, 2, true],
      ["cumin", "jar", 1, 1, true], ["turmeric", "jar", 1, 1, true], ["garam masala", "jar", 1, 1, true], ["ground coriander", "jar", 1, 1, true],
      ["plain yogurt", "container", 0.25, 1], ["naan", "package", 0.34, 1], ["ghee", "jar", 1, 1, true]] },
  { id: "veg", title: "Vegetarian protein week", good: "5 dinners + lunches",
    blurb: "Plenty of protein without meat: tofu, tempeh, lentils, beans, eggs and Greek yogurt.",
    ideas: ["Crispy tofu rice bowls", "Lentil bolognese", "Black bean quesadillas", "Tempeh stir-fry", "Egg and veggie scramble"],
    items: [["tofu", "block", 0.5, 1], ["tempeh", "package", 0.34, 1], ["lentils", "lb", 0.25, 1], ["canned black beans", "can", 0.5, 1], ["canned chickpeas", "can", 0.5, 1],
      ["eggs", "dozen", 0.5, 1], ["greek yogurt", "container", 0.34, 1], ["frozen edamame", "bag", 0.25, 1], ["quinoa", "lb", 0.25, 1], ["pasta", "box", 0.25, 1],
      ["marinara sauce", "jar", 0.25, 1], ["spinach", "bag", 0.5, 1], ["broccoli", "head", 0.34, 1], ["bell pepper", "count", 1, 1], ["mushrooms", "oz", 4, 8],
      ["tortillas", "package", 0.25, 1], ["cheddar cheese", "oz", 3, 8], ["peanut butter", "jar", 1, 1, true]] },
  { id: "seafood", title: "Fish and seafood week", good: "4 dinners",
    blurb: "Mostly frozen fish and shrimp, so nothing goes off before you cook it.",
    ideas: ["Lemon pepper fish with roasted potatoes", "Shrimp tacos with slaw", "Salmon rice bowls", "Tuna melts for lunch"],
    items: [["frozen fish fillets", "bag", 0.25, 1], ["frozen shrimp", "bag", 0.25, 1], ["salmon", "lb", 0.34, 0.5], ["canned tuna", "can", 1, 1],
      ["potatoes", "lb", 0.5, 1], ["rice", "lb", 0.34, 1], ["coleslaw mix", "bag", 0.25, 1], ["corn tortillas", "package", 0.25, 1], ["asparagus", "bunch", 0.34, 1],
      ["lemon", "count", 1, 1], ["avocado", "count", 0.5, 1], ["tartar sauce", "jar", 1, 1, true], ["lemon pepper", "jar", 1, 1, true], ["old bay seasoning", "jar", 1, 1, true]] },
  { id: "baking", title: "Baking day", good: "a few batches", addOn: true,
    blurb: "Cookies, muffins, banana bread: the basics most bakes start from.",
    ideas: ["Chocolate chip cookies", "Banana bread", "Blueberry muffins", "Pancakes from scratch"],
    items: [["flour", "bag", 1, 1, true], ["sugar", "bag", 1, 1, true], ["brown sugar", "bag", 1, 1, true], ["butter", "lb", 1, 1, true], ["eggs", "dozen", 1, 1, true],
      ["vanilla extract", "bottle", 1, 1, true], ["baking soda", "box", 1, 1, true], ["baking powder", "container", 1, 1, true], ["chocolate chips", "bag", 1, 1, true],
      ["bananas", "count", 3, 1, true], ["blueberries", "pint", 1, 1, true], ["milk", "half gallon", 1, 1, true]] },
  { id: "gameday", title: "Game day spread", good: "1 party", addOn: true,
    blurb: "Wings, nachos and dips for a crowd. Turn up the people count for guests.",
    ideas: ["Oven-baked wings", "Loaded nachos", "Chips, salsa and queso", "Pizza for the late crowd"],
    items: [["chicken wings", "lb", 0.75, 1], ["tortilla chips", "bag", 0.34, 1], ["nacho cheese sauce", "can", 0.25, 1], ["refried beans", "can", 0.25, 1],
      ["salsa", "jar", 0.25, 1], ["sour cream", "container", 0.2, 1], ["pickled jalapenos", "jar", 1, 1, true], ["bbq sauce", "bottle", 1, 1, true],
      ["celery", "bunch", 0.2, 1], ["ranch dressing", "bottle", 0.2, 1], ["frozen pizza", "count", 0.25, 1]] },
];

export interface PackLine { name: string; qty: string; have: boolean }

// people = adults plus half of the kids (children eat about half an adult portion). weeks doubles the
// non-fixed amounts for a two-week trip.
export function packLines(p: Pack, people: number, known: Set<string>, have: Set<string>, weeks = 1): PackLine[] {
  return p.items.filter(([n]) => known.has(n)).map(([name, unit, per, step, fixed]) => {
    const raw = fixed ? per : per * people * weeks;
    const amount = Math.max(step, Math.ceil(raw / step - 1e-9) * step);
    return { name, qty: formatQty(amount, unit), have: have.has(name) };
  });
}
