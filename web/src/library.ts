import { useEffect, useState } from "react";
import { supabase } from "./supabase";

// Lookup tables that drive the recipe library filters. Loaded once per page load.
export interface Option { slug: string; label: string; emoji?: string; is_primary?: boolean; kind?: string; tag_group?: string; note?: string | null; derived?: boolean }
export interface Taxonomy {
  categories: Option[]; audiences: Option[]; diets: Option[]; allergens: Option[];
  cuisines: Option[]; methods: Option[]; equipment: Option[];
}

let cache: Promise<Taxonomy> | null = null;

function load(): Promise<Taxonomy> {
  const q = (t: string, cols: string) => supabase.from(t).select(cols).order("sort").then(({ data }) => (data ?? []) as unknown as Option[]);
  return Promise.all([
    q("meal_categories", "slug,label,emoji,is_primary"),
    q("audiences", "slug,label,kind,note"),
    q("dietary_tags", "slug,label,tag_group,derived"),
    q("allergens", "slug,label"),
    q("cuisines", "slug,label"),
    q("cooking_methods", "slug,label,emoji"),
    q("equipment", "slug,label"),
  ]).then(([categories, audiences, diets, allergens, cuisines, methods, equipment]) =>
    ({ categories, audiences, diets, allergens, cuisines, methods, equipment }));
}

export function useTaxonomy(): Taxonomy | null {
  const [t, setT] = useState<Taxonomy | null>(null);
  useEffect(() => {
    cache ??= load();
    cache.then(setT).catch(() => { cache = null; });
  }, []);
  return t;
}

export const labelOf = (list: Option[] | undefined, slug: string) =>
  list?.find((o) => o.slug === slug)?.label ?? slug.replace(/_/g, " ");

export const SKILLS = ["beginner", "easy", "intermediate", "advanced"] as const;
// What each level asks of the cook, shown when someone picks a level for their own recipe.
export const SKILL_HINT: Record<string, string> = {
  beginner: "Little or no knife work, one pan or no cooking, steps anyone can follow.",
  easy: "Basic chopping, boiling, baking or pan-frying, a handful of steps.",
  intermediate: "Several things at once, timing matters, techniques like searing, roux or kneading.",
  advanced: "Precise technique: tempering, laminating, deep-frying, butchery or long multi-stage cooking.",
};
export const SKILL_LABEL: Record<string, string> = {
  beginner: "Beginner", easy: "Easy", intermediate: "Intermediate", advanced: "Advanced",
};
export const TIME_BUCKETS: [string, string][] = [
  ["under_10", "10 min or less"], ["10_20", "10–20 min"], ["20_30", "20–30 min"], ["30_45", "30–45 min"],
  ["45_60", "45–60 min"], ["1_2h", "1–2 hours"], ["over_2h", "Over 2 hours"], ["overnight", "Overnight"],
];
export const COST_LABEL: Record<string, string> = { budget: "$ Budget", moderate: "$$ Moderate", premium: "$$$ Premium" };
export const TEXTURE_LABEL: Record<string, string> = {
  puree: "Smooth puree", mashed: "Mashed", soft: "Soft", lumpy: "Lumpy / thicker", finger_food: "Finger food",
};

export function fmtMinutes(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}
