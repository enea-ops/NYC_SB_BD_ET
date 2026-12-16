import { useEffect, useState } from "react";
import { supabase, type Meal } from "./supabase";

// ---------------------------------------------------------------------------
// Eating out: the household's spots guide, its log of meals out, and plan blocks
// ---------------------------------------------------------------------------
export type SpotKind = "restaurant" | "takeout" | "cafe" | "bakery" | "bar" | "deli" | "food_truck" | "market";
export type OutKind = "dine_in" | "takeout" | "delivery";
export type PlanOutKind = "dine_out" | "takeout" | "delivery" | "leftovers";
export type GoodFor = "kids" | "groups" | "date_night" | "quick_bite" | "late_night" | "outdoor" | "vegetarian" | "budget";

export interface Spot {
  id: string; name: string; neighborhood: string | null; cuisine: string | null; kind: SpotKind;
  price: number | null; status: "been" | "want_to_try"; favorite: boolean; rating: number | null;
  dishes: string[]; good_for: GoodFor[]; notes: string | null; created_at: string;
}
export const SPOT_COLS = "id,name,neighborhood,cuisine,kind,price,status,favorite,rating,dishes,good_for,notes,created_at";

export interface LineItem { name: string; quantity: number; price: number | null }
export interface MealOut {
  id: string; spot_id: string | null; place: string; day: string; meal_type: Meal; kind: OutKind; people: number;
  items: LineItem[]; subtotal: number | null; tax: number | null; tip: number | null; total: number | null;
  rating: number | null; notes: string | null; receipt_path: string | null; plan_id: string | null;
}
export const MEAL_OUT_COLS = "id,spot_id,place,day,meal_type,kind,people,items,subtotal,tax,tip,total,rating,notes,receipt_path,plan_id";

// What the meal-out form starts with: blank, from a plan block, from a spot, or from a receipt.
export interface OutDraft {
  id?: string; spot_id?: string | null; place?: string; day?: string; meal_type?: Meal; kind?: OutKind; people?: number;
  items?: LineItem[]; subtotal?: number | null; tax?: number | null; tip?: number | null; total?: number | null;
  rating?: number | null; notes?: string | null; receipt_path?: string | null; plan_id?: string | null;
  fromReceipt?: boolean;
}

export const SPOT_KIND_LABEL: Record<SpotKind, string> = {
  restaurant: "Restaurant", takeout: "Takeout spot", cafe: "Cafe", bakery: "Bakery", bar: "Bar",
  deli: "Deli or bodega", food_truck: "Food truck or cart", market: "Market or food hall",
};
export const OUT_KIND_LABEL: Record<OutKind, string> = { dine_in: "Dine in", takeout: "Takeout", delivery: "Delivery" };
export const PLAN_OUT_LABEL: Record<PlanOutKind, string> = {
  dine_out: "Eating out", takeout: "Takeout", delivery: "Delivery", leftovers: "Leftovers",
};
export const GOOD_FOR_LABEL: Record<GoodFor, string> = {
  kids: "Kids", groups: "Groups", date_night: "Date night", quick_bite: "Quick bite", late_night: "Late night",
  outdoor: "Outdoor seating", vegetarian: "Vegetarian-friendly", budget: "Budget",
};
// A plan block becomes a meal-out log entry of this kind (leftovers are eaten at home).
export const PLAN_TO_OUT: Partial<Record<PlanOutKind, OutKind>> = { dine_out: "dine_in", takeout: "takeout", delivery: "delivery" };

export const priceLabel = (p: number | null) => (p ? "$".repeat(p) : "");
export const money = (n: number | null | undefined) =>
  n === null || n === undefined ? "" : n.toLocaleString(undefined, { style: "currency", currency: "USD" });
export const parseMoney = (s: string): number | null => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() === "" || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100;
};

// A plain search link the person can open; nothing about them is sent anywhere until they tap it.
export const mapsLink = (name: string, hood: string | null) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${hood ?? ""} New York`.replace(/\s+/g, " ").trim())}`;

export function useSpots(householdId: string, version: number) {
  const [spots, setSpots] = useState<Spot[]>([]);
  useEffect(() => {
    supabase.from("spots").select(SPOT_COLS).eq("household_id", householdId).order("name")
      .then(({ data }) => setSpots((data ?? []) as Spot[]));
  }, [householdId, version]);
  return spots;
}
