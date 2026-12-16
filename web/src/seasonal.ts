import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// What's in season around New York City and the Northeast (seasonal_produce). Loaded once per page load.
export interface InSeason {
  name: string; months: number[]; peak_months: number[]; stored_months: number[];
  grown: "local" | "shipped"; basic: boolean; note: string | null;
}
export type SeasonState = "peak" | "local" | "stored" | "shipped";

export const SEASONS = ["winter", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];
export const SEASON_LABEL: Record<Season, string> = { winter: "Winter", spring: "Spring", summer: "Summer", autumn: "Fall" };
export const SEASON_MONTHS: Record<Season, number[]> = { winter: [12, 1, 2], spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11] };
export const REGION_NOTE = "Around New York City and the Northeast. Harvests shift by a few weeks each year, so check your market.";

export const monthNow = (d = new Date()) => d.getMonth() + 1;
export const seasonOf = (month: number): Season =>
  SEASONS.find((s) => SEASON_MONTHS[s].includes(month)) ?? "winter";
export const monthName = (month: number) => new Date(2000, month - 1, 1).toLocaleString(undefined, { month: "long" });

let cache: Promise<Map<string, InSeason>> | null = null;

function load(): Promise<Map<string, InSeason>> {
  return Promise.resolve(supabase.from("seasonal_produce")
    .select("months, peak_months, stored_months, grown, basic, note, ingredients(name)").eq("region", "northeast"))
    .then(({ data, error }) => {
      if (error) throw error;
      const rows = (data ?? []) as unknown as (Omit<InSeason, "name"> & { ingredients: { name: string } | null })[];
      return new Map(rows.filter((r) => r.ingredients).map(({ ingredients, ...r }) => [ingredients!.name, { ...r, name: ingredients!.name }]));
    });
}

// Map of catalog item name -> its season. Empty until loaded, and stays empty if the table isn't there yet.
export function useSeasonal(): Map<string, InSeason> {
  const [m, setM] = useState<Map<string, InSeason>>(new Map());
  useEffect(() => {
    cache ??= load();
    cache.then(setM).catch(() => { cache = null; });
  }, []);
  return m;
}

// How an item stands this month: at its peak, around and local, from local storage, or shipped in at its best.
export function seasonState(item: InSeason | undefined, month = monthNow()): SeasonState | null {
  if (!item || !item.months.includes(month)) return null;
  if (item.grown === "shipped") return "shipped";
  if (item.stored_months.includes(month)) return "stored";
  return item.peak_months.includes(month) ? "peak" : "local";
}

export const STATE_LABEL: Record<SeasonState, string> = {
  peak: "In season", local: "In season", stored: "Local, stored", shipped: "Best now",
};
export const STATE_HINT: Record<SeasonState, string> = {
  peak: "At its best around now in the Northeast",
  local: "Grown nearby and around now",
  stored: "Harvested here in the fall and sold from storage",
  shipped: "Not grown here, but at its best shipped in from warmer states now",
};

// Recipes that suit a season: tagged for it, or built on produce that peaks then (recipe_in_season)
export async function recipesInSeason(season: Season): Promise<Map<number, string[]>> {
  const { data } = await supabase.from("recipe_in_season").select("recipe_id, produce").eq("season", season);
  return new Map(((data ?? []) as { recipe_id: number; produce: string[] }[]).map((r) => [r.recipe_id, r.produce]));
}
