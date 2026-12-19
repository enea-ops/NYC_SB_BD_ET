import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Drinks: kinds of drink recipe, styles to pour (wine, beer, alcohol-free) and pairings with food.
export interface DrinkKind { slug: string; label: string; alcoholic: boolean; blurb: string }
export interface DrinkStyle {
  slug: string; label: string; family: "wine" | "beer_cider" | "alcohol_free"; alcoholic: boolean;
  examples: string; taste: string; serve: string; tip: string | null;
}
// One drink that goes with a dish (drink_pairings_for)
export interface Pairing {
  drink_style: string | null; drink_recipe_id: number | null; label: string; kind: string; family: string;
  alcoholic: boolean; note: string; score: number; examples: string | null; serve: string | null; tip: string | null;
}
// One dish that goes with a drink (foods_for_drink)
export interface FoodMatch { recipe_id: number; title: string; categories: string[]; cuisine: string | null; note: string; score: number }

export const FAMILY_LABEL: Record<DrinkStyle["family"], string> = {
  wine: "Wine", beer_cider: "Beer and cider", alcohol_free: "Alcohol-free",
};
// Categories that count as "something to nibble" next to a drink (boards and finger foods come from another batch)
export const NIBBLES = ["appetizer", "board", "finger_food", "snack"];
export const AGE_NOTE = "Drinks with alcohol are for adults 21 and over. Please drink responsibly, and never drink and drive.";

let lookups: Promise<{ kinds: DrinkKind[]; styles: DrinkStyle[] }> | null = null;
export function useDrinkLookups() {
  const [v, setV] = useState<{ kinds: DrinkKind[]; styles: DrinkStyle[] } | null>(null);
  useEffect(() => {
    lookups ??= Promise.all([
      supabase.from("drink_kinds").select("slug,label,alcoholic,blurb").order("sort"),
      supabase.from("drink_styles").select("slug,label,family,alcoholic,examples,taste,serve,tip").order("sort"),
    ]).then(([k, s]) => {
      if (k.error || s.error) throw k.error ?? s.error;
      return { kinds: (k.data ?? []) as DrinkKind[], styles: (s.data ?? []) as DrinkStyle[] };
    });
    lookups.then(setV).catch(() => { lookups = null; });
  }, []);
  return v;
}

// "Alcohol-free only" is a per-device choice, shared by the Drinks view and the pairings on recipe cards.
const KEY = "tote.drinks.alcoholFree";
const listeners = new Set<(v: boolean) => void>();
export function useAlcoholFree(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(() => localStorage.getItem(KEY) === "1");
  useEffect(() => { listeners.add(setV); return () => { listeners.delete(setV); }; }, []);
  const set = (next: boolean) => {
    localStorage.setItem(KEY, next ? "1" : "0");
    listeners.forEach((l) => l(next));
  };
  return [v, set];
}

// Pick what to show for a dish: the best few with alcohol (unless alcohol-free only) and the best alcohol-free ones.
export function pickPairings(rows: Pairing[], alcoholFree: boolean, withAlcohol = 3, without = 2) {
  const boozy = alcoholFree ? [] : rows.filter((p) => p.alcoholic).slice(0, withAlcohol);
  const free = rows.filter((p) => !p.alcoholic).slice(0, alcoholFree ? withAlcohol + without : without);
  return { boozy, free };
}
