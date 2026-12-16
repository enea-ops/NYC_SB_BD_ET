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
