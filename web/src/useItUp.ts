// "Use it up" week: one tap fills the open slots of the meal plan with recipes that use the pantry food
// that's due soonest. The Use soon shelf (due within SOON_DAYS, or past its date) is cleared first, then
// anything else due by the end of the week, then open dinners get recipes you can cook from the pantry as is.
//
// planUseItUp() is a pure function so the choice is easy to reason about; loadUseItUp() gathers its inputs.
import { supabase, daysUntil, isoDate, type Audience, type Meal, type RecipeMatch } from "./supabase";
import { SOON_DAYS } from "./expiry";

export interface RiskItem { ingredientId: number; name: string; days: number; due: string }
export interface Candidate {
  id: number; title: string; meals: Meal[]; audience: Audience; minutes: number; coverage: number;
  missing: string[]; readyNow: boolean; uses: Set<number>;   // ingredient ids of at-risk food it uses
}
/** An open spot on the plan. offset = days from today. */
export interface Slot { day: string; offset: number; meal: Meal }
export interface Pick { slot: Slot; recipe: Candidate; uses: RiskItem[]; why: "use" | "pantry" }
export interface UseItUpPlan { picks: Pick[]; leftover: RiskItem[]; risk: RiskItem[] }

const PLAN_MEALS: Meal[] = ["breakfast", "lunch", "dinner"];
const MAX_MISSING = 2;     // a recipe may need at most this many things from the store

/** How much it matters to use this item: past-due and today highest, the Use soon shelf next, then the week. */
export function urgency(days: number): number {
  if (days <= 0) return 10;
  if (days <= SOON_DAYS) return 9 - days;                 // 8, 7, 6
  return Math.max(1, 4 - (days - SOON_DAYS) * 0.5);       // 3.5, 3, 2.5, 2 ...
}

/** Value of using `item` in a meal `offset` days from today. Cooking it after its date is worth much less. */
const valueOn = (item: RiskItem, offset: number) => urgency(item.days) * (offset <= Math.max(item.days, 0) ? 1 : 0.2);

function score(c: Candidate, slot: Slot, open: Map<number, RiskItem>): { score: number; uses: RiskItem[] } {
  const uses = [...c.uses].map((id) => open.get(id)).filter((x): x is RiskItem => !!x);
  const value = uses.reduce((s, i) => s + valueOn(i, slot.offset), 0);
  // Small nudges: fewer store trips, quicker on weeknights
  const cost = c.missing.length * 1.5 + (c.minutes > 60 ? 0.5 : 0);
  return { score: value - cost, uses };
}

const byDay = (a: Slot, b: Slot) => a.offset - b.offset || PLAN_MEALS.indexOf(a.meal) - PLAN_MEALS.indexOf(b.meal);

export function planUseItUp(risk: RiskItem[], candidates: Candidate[], slots: Slot[]): UseItUpPlan {
  const open = new Map(risk.map((i) => [i.ingredientId, i]));
  const used = new Set<number>();
  const taken = new Set<string>();
  const picks: Pick[] = [];
  const key = (s: Slot) => `${s.day}|${s.meal}`;
  const fits = (c: Candidate, m: Meal) => c.meals.includes(m) && !used.has(c.id) && c.missing.length <= MAX_MISSING;

  function take(slot: Slot, c: Candidate, uses: RiskItem[], why: Pick["why"]) {
    picks.push({ slot, recipe: c, uses, why });
    used.add(c.id); taken.add(key(slot));
    for (const i of uses) open.delete(i.ingredientId);
  }
  function best(slot: Slot) {
    let top: { c: Candidate; score: number; uses: RiskItem[] } | null = null;
    for (const c of candidates) {
      if (!fits(c, slot.meal)) continue;
      const s = score(c, slot, open);
      if (!s.uses.length || s.score <= 0) continue;
      if (!top || s.score > top.score || (s.score === top.score && (c.coverage > top.c.coverage || (c.coverage === top.c.coverage && c.minutes < top.c.minutes))))
        top = { c, ...s };
    }
    return top;
  }

  // 1. Dinners, earliest first: each night takes the recipe that rescues the most urgent food still unused.
  const dinners = slots.filter((s) => s.meal === "dinner").sort(byDay);
  for (const s of dinners) {
    if (!open.size) break;
    const b = best(s);
    if (b) take(s, b.c, b.uses, "use");
  }
  // 2. Food no dinner could use (berries, yogurt, bread...) goes into breakfasts and lunches before its date.
  for (const s of slots.filter((x) => x.meal !== "dinner").sort(byDay)) {
    if (!open.size) break;
    const b = best(s);
    if (b) take(s, b.c, b.uses, "use");
  }
  // 3. Nights still open: recipes you can cook from the pantry today, no shopping.
  const ready = candidates.filter((c) => c.readyNow).sort((a, b) => b.coverage - a.coverage || a.minutes - b.minutes);
  for (const s of dinners) {
    if (taken.has(key(s))) continue;
    const c = ready.find((r) => fits(r, "dinner"));
    if (c) take(s, c, [], "pantry");
  }
  picks.sort((a, b) => byDay(a.slot, b.slot));
  return { picks, leftover: [...open.values()].sort((a, b) => a.days - b.days), risk };
}

/** Open slots from today (or the week's first day, if later) through the end of the shown week. */
export function openSlots(weekStart: Date, taken: Set<string>): Slot[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const out: Slot[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(weekStart); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0);
    if (d < today) continue;
    const day = isoDate(d);
    const offset = Math.round((d.getTime() - today.getTime()) / 86400000);
    for (const meal of PLAN_MEALS) if (!taken.has(`${day}|${meal}`)) out.push({ day, offset, meal });
  }
  return out;
}

interface Needs { allergens: string[]; diets: string[] }

/** Read the pantry and the recipes that fit the household, ready for planUseItUp. */
export async function loadUseItUp(householdId: string, lastDay: string, needs: Needs, skip: Set<number>): Promise<{ risk: RiskItem[]; candidates: Candidate[] }> {
  // Food due by the end of the week, not in the freezer. Several packages of one food: the soonest counts.
  const { data: rows, error } = await supabase.from("pantry_items")
    .select("expires_on, expiry_basis, ingredients(id, name)")
    .eq("household_id", householdId).neq("expiry_basis", "frozen")
    .not("expires_on", "is", null).lte("expires_on", lastDay);
  if (error) throw error;
  const risk = new Map<number, RiskItem>();
  for (const r of (rows ?? []) as unknown as { expires_on: string; ingredients: { id: number; name: string } | null }[]) {
    if (!r.ingredients) continue;
    const days = daysUntil(r.expires_on) ?? 0;
    const had = risk.get(r.ingredients.id);
    if (!had || days < had.days) risk.set(r.ingredients.id, { ingredientId: r.ingredients.id, name: r.ingredients.name, days, due: r.expires_on });
  }

  const { data: matches, error: e2 } = await supabase.rpc("recipe_matches", {
    p_household: householdId, p_free_from: needs.allergens.length ? needs.allergens : null, p_diets: needs.diets.length ? needs.diets : null,
  });
  if (e2) throw e2;
  // Grown-up and kid meals only (baby food isn't a family dinner), nothing hidden or already on this week's plan
  const fit = ((matches ?? []) as RecipeMatch[]).filter((r) =>
    !skip.has(r.id) && r.missing.length <= MAX_MISSING && (r.audiences.includes("adults") || r.audiences.includes("kids")));
  const candidates: Candidate[] = fit.map((r): Candidate => ({
    id: r.id, title: r.title, minutes: r.minutes, coverage: Number(r.coverage), missing: r.missing, readyNow: r.ready_now,
    audience: r.audiences.includes("adults") ? "adults" : "kids",
    meals: PLAN_MEALS.filter((m) => r.meal_type === m || r.categories?.includes(m)),
    uses: new Set<number>(),
  })).filter((c) => c.meals.length > 0);

  // Which at-risk foods each candidate uses. Optional garnishes don't count as using something up.
  const ids = [...risk.keys()];
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const recipeIds = [...byId.keys()];
  for (let i = 0; ids.length && i < recipeIds.length; i += 150) {
    const { data, error: e3 } = await supabase.from("recipe_ingredients").select("recipe_id, ingredient_id")
      .in("recipe_id", recipeIds.slice(i, i + 150)).in("ingredient_id", ids).eq("optional", false);
    if (e3) throw e3;
    for (const x of (data ?? []) as { recipe_id: number; ingredient_id: number }[]) byId.get(x.recipe_id)?.uses.add(x.ingredient_id);
  }
  return { risk: [...risk.values()].sort((a, b) => a.days - b.days), candidates };
}

/** "due today", "due tomorrow", "due Thu", "past its date" */
export function dueText(i: RiskItem): string {
  if (i.days < 0) return "past its date";
  if (i.days === 0) return "due today";
  if (i.days === 1) return "due tomorrow";
  return `due ${new Date(i.due + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" })}`;
}

// The Pantry's Use soon shelf hands off to the Meal plan with this flag, so the plan builds on arrival.
export const USE_IT_UP_FLAG = "tt-use-it-up";
