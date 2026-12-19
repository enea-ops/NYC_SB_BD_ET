import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Bottles: wine, spirits, beer and cider the household keeps, with tasting notes and ratings.

export type Family = "wine" | "spirit" | "beer_cider" | "other";
export type Status = "have" | "open" | "finished" | "wishlist";

export interface BottleKind { slug: string; label: string; family: Family; sort: number }
export interface BottleSource { id: string; name: string; license: string; url: string | null; credit: string }

export interface Tasting {
  id: string; bottle_id: string; user_id: string; rating: number | null;
  notes: string | null; nose: string | null; palate: string | null; finish: string | null; tasted_on: string; created_at: string;
}

export interface Bottle {
  id: string; added_by: string | null; product_id: number | null; name: string; producer: string | null; kind: string;
  style: string | null; vintage: number | null; age_years: number | null; region: string | null; country: string | null;
  size_ml: number | null; abv: number | null; barcode: string | null; status: Status; quantity: number;
  price_cents: number | null; bought_where: string | null; bought_on: string | null; opened_on: string | null; finished_on: string | null;
  label_photo: string | null; notes: string | null; created_at: string; updated_at: string;
  bottle_tastings: Tasting[];
}

// One row of search_bottle_directory
export interface DirHit {
  kind_of: "bottle" | "producer"; id: number; name: string; producer: string | null; kind: string | null; family: Family;
  size_ml: number | null; proof: number | null; age_years: number | null; barcode: string | null;
  country: string | null; region: string | null; source_id: string;
}

// What the AI read off a label photo
export interface LabelRead {
  is_label: boolean; name: string; producer: string; kind: string; style: string; vintage: number | null; age_years: number | null;
  region: string; country: string; abv: number | null; size_ml: number | null;
}

export const FAMILY_LABEL: Record<Family, string> = { wine: "Wine", spirit: "Spirits", beer_cider: "Beer and cider", other: "Other" };
export const STATUS_LABEL: Record<Status, string> = { have: "Unopened", open: "Open", finished: "Finished", wishlist: "Want to try" };

export function useBottleLookups() {
  const [kinds, setKinds] = useState<BottleKind[]>([]);
  const [sources, setSources] = useState<BottleSource[]>([]);
  useEffect(() => {
    supabase.from("bottle_kinds").select("*").order("sort").then(({ data }) => setKinds((data ?? []) as BottleKind[]));
    supabase.from("bottle_sources").select("*").then(({ data }) => setSources((data ?? []) as BottleSource[]));
  }, []);
  return { kinds, sources };
}

export function average(t: Tasting[]): number | null {
  const r = t.map((x) => x.rating).filter((x): x is number => x != null).map(Number);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
}

// "750 ml", "75 cl", "1 L", "1.75l" -> millilitres
export function parseSizeMl(size: string | null | undefined): number | null {
  const m = (size ?? "").toLowerCase().replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(ml|cl|l|lt|litre|liter|fl\.? ?oz|oz)\b/);
  if (!m) return null;
  const n = Number(m[1]);
  const ml = m[2] === "ml" ? n : m[2] === "cl" ? n * 10 : m[2].includes("oz") ? n * 29.5735 : n * 1000;
  const r = Math.round(ml);
  return r >= 20 && r <= 20000 ? r : null;
}

// Best guess at a kind from a product's name and Open Food Facts categories
export function guessKind(text: string): string | null {
  const t = text.toLowerCase();
  const rules: [RegExp, string][] = [
    [/bourbon/, "bourbon"], [/\brye\b/, "rye"], [/scotch|single malt|islay|speyside|highland/, "scotch"],
    [/irish whiske?y/, "irish_whiskey"], [/japanese whisk/, "japanese_whisky"], [/whisk/, "other_whiskey"],
    [/mezcal/, "mezcal"], [/tequila/, "tequila"], [/\brum\b|rhum/, "rum"], [/\bgin\b/, "gin"], [/vodka/, "vodka"],
    [/cognac|armagnac|brandy|calvados|pisco|grappa/, "brandy"], [/liqueur|amaro|aperitif|vermouth|schnapps/, "liqueur"],
    [/champagne|prosecco|cava|sparkling|cr[eé]mant|spumante|\bsekt\b/, "sparkling_wine"],
    [/ros[eé]\b|ros[eé]-wine|ros[eé]s/, "rose_wine"], [/port\b|sherry|madeira|sauternes|dessert wine|ice ?wine/, "dessert_wine"],
    [/red-wine|red wine|cabernet|merlot|pinot noir|malbec|syrah|shiraz|zinfandel|tempranillo|sangiovese|chianti|rioja|bordeaux|nebbiolo|barolo|grenache/, "red_wine"],
    [/white-wine|white wine|chardonnay|sauvignon blanc|pinot gri|riesling|albari|chenin|gr[uü]ner|viognier|chablis|moscato/, "white_wine"],
    [/\bsake\b/, "sake"], [/cider/, "cider"], [/beer|lager|\bipa\b|\bale\b|stout|porter|pilsner/, "beer"],
    [/wine/, "red_wine"],
  ];
  for (const [re, k] of rules) if (re.test(t)) return k;
  return null;
}

export function stars(r: number | null): string {
  if (r == null) return "";
  const full = Math.floor(r), half = r - full >= 0.5 ? 1 : 0;
  return "★".repeat(full) + (half ? "½" : "") ;
}

const AGE_KEY = "tote.bottles.over21";
export function useOver21(): [boolean, () => void] {
  const [ok, setOk] = useState(() => { try { return localStorage.getItem(AGE_KEY) === "yes"; } catch { return false; } });
  return [ok, () => { try { localStorage.setItem(AGE_KEY, "yes"); } catch { /* private mode */ } setOk(true); }];
}
