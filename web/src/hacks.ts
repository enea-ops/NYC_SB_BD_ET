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

// Store product finder (supabase/migrations/20261222000001_market_products.sql): named products a store sells,
// each standing for a generic catalog item that our recipes use.
export interface MarketProduct {
  id: number; market: string; product_name: string; section: string; note: string | null; seasonal: boolean; item: string;
}
export const PRODUCT_SECTIONS: Record<string, string> = {
  frozen: "Freezer", fresh_prepared: "Fresh and prepared", produce: "Produce", bakery: "Bakery", cheese: "Cheese",
  dairy_eggs: "Dairy and eggs", dips_sauces: "Dips, sauces and dressings", meat_seafood_plant: "Meat, seafood and plant-based",
  pantry: "Pantry", snacks_sweets: "Snacks and sweets", beverages: "Drinks",
};
export const PRODUCTS_NOTE =
  "Product names are listed only to help you find a match on the shelf; descriptions are our own. Lineups change often and " +
  "many items are seasonal. Tote & Table isn't affiliated with any store.";

let productCache: Promise<MarketProduct[]> | null = null;

export function useMarketProducts() {
  const [v, setV] = useState<MarketProduct[] | null>(null);
  useEffect(() => {
    productCache ??= Promise.resolve(
      supabase.from("market_products").select("id,market,product_name,section,note,seasonal,sort,ingredients(name)").order("sort"),
    ).then(({ data, error }) => {
      if (error) throw error;
      return ((data ?? []) as unknown as (Omit<MarketProduct, "item"> & { ingredients: { name: string } | null })[])
        .map(({ ingredients, ...p }) => ({ ...p, item: ingredients?.name ?? "" }));
    });
    productCache.then(setV).catch(() => { productCache = null; });
  }, []);
  return v;
}
