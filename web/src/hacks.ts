import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Prepped & quick meals: recipes built around store-bought shortcuts (supabase/migrations/20261218000040_store_meal_hacks.sql).
export const HACK_CATEGORY = "store_shortcut";

export interface Market { slug: string; name: string; kind: string; note: string | null }
export interface HackBase { slug: string; label: string; blurb: string }
export interface RecipeHack {
  recipe_id: number; base: string; markets: string[]; store_items: string[];
  market_tips: Record<string, string>; shortcut_note: string | null;
}
// The "hack" key of the editor payload (private.recipe_payload / private.write_hack)
export interface HackPayload { base: string; markets: string[]; store_items: string[]; market_tips: Record<string, string>; note: string | null }

export const OFFERINGS_NOTE =
  "Store lineups, sizes and prices change and differ by location, so check your store. Store names only say where an item is usually sold; " +
  "Tote & Table isn't affiliated with any of them, and these recipes are our own.";

let cache: Promise<{ markets: Market[]; bases: HackBase[] }> | null = null;

export function useHackLookups() {
  const [v, setV] = useState<{ markets: Market[]; bases: HackBase[] } | null>(null);
  useEffect(() => {
    cache ??= Promise.all([
      supabase.from("markets").select("slug,name,kind,note").order("sort"),
      supabase.from("hack_bases").select("slug,label,blurb").order("sort"),
    ]).then(([m, b]) => {
      if (m.error || b.error) throw m.error ?? b.error;
      return { markets: (m.data ?? []) as Market[], bases: (b.data ?? []) as HackBase[] };
    });
    cache.then(setV).catch(() => { cache = null; });
  }, []);
  return v;
}
