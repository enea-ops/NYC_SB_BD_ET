// How a household likes to buy an item: brand, store and qualities (supabase/migrations/20261228000001_pantry_out_of_stock.sql).
// Shown on pantry labels and the market list, used to group the list by store and to sharpen online searches.
import { useEffect, useState } from "react";
import { supabase, type Ingredient } from "./supabase";

export interface ItemPref { ingredient_id: number; brand: string | null; store: string | null; qualities: string[] }
export type Prefs = Map<number, ItemPref>;

export function useItemPrefs(householdId: string, version: number): [Prefs, () => void] {
  const [prefs, setPrefs] = useState<Prefs>(new Map());
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let stale = false;
    supabase.from("household_item_prefs").select("ingredient_id,brand,store,qualities").eq("household_id", householdId)
      .then(({ data }) => { if (!stale) setPrefs(new Map(((data ?? []) as ItemPref[]).map((p) => [p.ingredient_id, p]))); });
    return () => { stale = true; };
  }, [householdId, version, tick]);
  return [prefs, () => setTick((t) => t + 1)];
}

export async function savePref(householdId: string, ingredientId: number, p: { brand: string; store: string; qualities: string[] }) {
  return supabase.rpc("set_item_pref", {
    p_household: householdId, p_ingredient: ingredientId,
    p_brand: p.brand.trim() || null, p_store: p.store.trim() || null, p_qualities: p.qualities,
  });
}

// Stores offered as one-tap choices. The first five are the stores the Prepped & quick meals finder already knows;
// any other shop can be typed in.
export const STORE_CHOICES = ["Costco", "Trader Joe's", "Whole Foods", "Wegmans", "Aldi", "Target", "Walmart"];

// One spelling per store, so "costco" and "Costco " land in the same group.
export const storeKey = (s: string) => s.trim().toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ");

// Qualities that make sense for this kind of item. Anything already picked stays visible.
const BASE = ["Organic", "Store brand"];
export function qualitiesFor(i: Pick<Ingredient, "name" | "category">, picked: string[] = []): string[] {
  const n = i.name.toLowerCase();
  const extra =
    /\begg/.test(n) ? ["Cage free", "Free range", "Pasture raised"]
    : i.category === "meat" ? ["Grass fed", "Pasture raised", "No antibiotics"]
    : i.category === "seafood" ? ["Wild caught", "Sustainably farmed"]
    : i.category === "dairy" ? ["Grass fed", "Lactose free", "Low fat"]
    : i.category === "produce" || i.category === "fruit" ? ["Local"]
    : i.category === "grains" || i.category === "bakery" ? ["Whole grain", "Gluten free"]
    : ["Non-GMO", "Low sodium"];
  return [...new Set([...BASE, ...extra, ...picked])];
}

// "Kirkland, cage free, organic" — the brand, then the qualities. The store is shown on its own.
export function prefText(p: ItemPref | undefined): string {
  if (!p) return "";
  // A store's own brand ("Trader Joe's" at Trader Joe's) is already said by the store tag.
  const brand = p.brand && p.store && storeKey(p.brand) === storeKey(p.store) ? null : p.brand;
  return [brand, ...p.qualities.map((q, n) => (n === 0 && !brand ? q : q.toLowerCase()))].filter(Boolean).join(", ");
}

// What to type into a store's search box: "organic cage free eggs".
export function searchTerm(name: string, p: ItemPref | undefined): string {
  if (!p) return name;
  // A store's own brand ("Trader Joe's" at Trader Joe's) is already said by the store tag.
  const brand = p.brand && p.store && storeKey(p.brand) === storeKey(p.store) ? null : p.brand;
  return [brand, ...p.qualities.filter((q) => q !== "Store brand"), name].filter(Boolean).join(" ").toLowerCase();
}
