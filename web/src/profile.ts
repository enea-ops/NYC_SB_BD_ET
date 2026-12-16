import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Skill } from "./cooking";

// ---------------------------------------------------------------------------
// Cooking profile (one row per person, private to them)
// ---------------------------------------------------------------------------
export interface CookingProfile {
  skill_level: Skill; show_tips: boolean; servings: number;
  avoid_allergens: string[]; diets: string[]; share_needs: boolean;
  tour_done_at: string | null; pantry_setup_done_at: string | null;
  track_spending: boolean; // eating-out amounts and the Spending view, off unless switched on
}
export const DEFAULT_PROFILE: CookingProfile = {
  skill_level: "beginner", show_tips: true, servings: 2, avoid_allergens: [], diets: [], share_needs: true,
  tour_done_at: null, pantry_setup_done_at: null, track_spending: false,
};

export function useCookingProfile(userId: string | undefined) {
  // undefined = loading, null = no row yet (a new user: start the walkthrough)
  const [profile, setProfile] = useState<CookingProfile | null | undefined>(undefined);
  useEffect(() => {
    if (!userId) { setProfile(undefined); return; }
    supabase.from("cooking_profiles")
      .select("skill_level,show_tips,servings,avoid_allergens,diets,share_needs,tour_done_at,pantry_setup_done_at,track_spending")
      .eq("user_id", userId).maybeSingle()
      .then(({ data, error }) => setProfile(error ? { ...DEFAULT_PROFILE, tour_done_at: "unknown" } : (data as CookingProfile | null)));
  }, [userId]);

  const save = useCallback(async (patch: Partial<CookingProfile>) => {
    const next = { ...DEFAULT_PROFILE, ...(profile ?? {}), ...patch };
    setProfile(next);
    const { error } = await supabase.from("cooking_profiles").upsert({ user_id: userId, ...next });
    return error;
  }, [profile, userId]);

  return { profile, save };
}

