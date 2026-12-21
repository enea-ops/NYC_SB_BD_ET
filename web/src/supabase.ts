import { createClient } from "@supabase/supabase-js";

// Publishable key is safe in the browser: every table is protected by RLS.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? "https://clgkmsfxnzezxrfwjbax.supabase.co";
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_XsuKRKRaO2NnZ2vECPhwBg_XQdKNTvH";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export const MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;
export const AUDIENCES = ["adults", "kids", "toddlers", "infants"] as const;
export type Meal = (typeof MEALS)[number];
export type Audience = (typeof AUDIENCES)[number];

export const AUDIENCE_LABEL: Record<Audience, string> = {
  adults: "Adults", kids: "Kids", toddlers: "Toddlers", infants: "Infants",
};
export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack",
};

export interface Ingredient {
  id: number; name: string; emoji: string; category: string; shelf_life_days: number;
  aisle: string | null; storage_guide: string | null; storage_tip: string | null; household_id: string | null;
}
// Columns to select when embedding an ingredient
export const ING_COLS = "id,name,emoji,category,shelf_life_days,aisle,storage_guide,storage_tip,household_id";

export type StoreIn = "counter" | "pantry" | "fridge" | "freezer";
export interface StorageGuide { slug: string; label: string; store_in: StoreIn; keeps: string; tip: string; freezer_keeps: string | null; freezer_tip: string | null; keeps_days?: number | null; freezer_days?: number | null }
export const STORE_IN_LABEL: Record<StoreIn, string> = { fridge: "Fridge", freezer: "Freezer", counter: "Counter", pantry: "Cupboard" };
// expires_on is an estimate (added date + usual keeping time) unless expiry_basis says it's the package date,
// or that the item was frozen or thawed. See src/expiry.ts.
export interface PantryItem { id: string; quantity: string | null; barcode?: string | null; expires_on: string | null; expiry_basis?: string; frozen_on?: string | null; leftover_of?: number | null; created_at: string; added_by?: string | null; ingredients: Ingredient }
export const GUIDE_COLS = "slug,label,store_in,keeps,tip,freezer_keeps,freezer_tip,keeps_days,freezer_days";
export interface ShoppingItem { id: string; quantity: string | null; for_recipe: string | null; added_by?: string | null; ingredients: Ingredient }
export interface InfantSafety {
  min_age_months: number; texture: string; choking_notes: string; allergen_notes: string | null;
  added_salt: boolean; added_sugar: boolean; excluded_foods: string[]; prep_storage: string;
  reviewed_against: string; reviewed_on: string;
}
export interface RecipeMatch {
  id: number; title: string; description: string | null; meal_type: Meal; audiences: Audience[];
  minutes: number; servings: number; emoji: string; source: string; needed: number; in_pantry: number;
  on_list: number; coverage: number; missing: string[]; uses_expiring: string[]; ready_now: boolean;
  // recipe library fields
  prep_minutes: number; cook_minutes: number; rest_minutes: number; active_minutes: number; overnight: boolean;
  time_bucket: string; skill_level: string; cuisine: string | null; cost_per_serving: number | null;
  cost_tier: string | null; categories: string[]; life_stages: string[]; diet_tags: string[];
  allergens: string[]; may_contain: string[]; allergen_data_complete: boolean; methods: string[];
  equipment: string[]; ingredient_count: number; calories: number | null; protein_g: number | null;
  carbs_g: number | null; fat_g: number | null; fiber_g: number | null; sodium_mg: number | null;
  freezer_friendly: boolean; keeps_days: number | null; infant_safety: InfantSafety | null;
  source_name: string | null; license: string | null; attribution: string | null;
}

export function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const d = new Date(date + "T00:00:00");
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - t.getTime()) / 86400000);
}

export function freshness(date: string | null): { cls: string; label: string } {
  const n = daysUntil(date);
  if (n === null) return { cls: "ok", label: "no date" };
  if (n < 0) return { cls: "expired", label: `expired ${-n}d ago` };
  if (n === 0) return { cls: "urgent", label: "expires today" };
  if (n === 1) return { cls: "urgent", label: "tomorrow" };
  if (n <= 3) return { cls: "soon", label: `${n} days` };
  if (n <= 7) return { cls: "week", label: `${n} days` };
  return { cls: "ok", label: n > 60 ? `${Math.round(n / 30)} months` : `${n} days` };
}

export const isoDate = (d: Date) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

export function errMsg(e: unknown) {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: string }).message);
  return String(e);
}
