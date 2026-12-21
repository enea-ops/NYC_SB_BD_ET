// Money and food saved (supabase/migrations/20270109000201_food_savings.sql).
// Every time something is marked Used or Tossed, its value is logged: what was paid when we know it
// (a receipt, or a price typed in Edit), else what the household paid last time, else a typical store price.
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export interface Savings {
  month: string;              // YYYY-MM, New York time
  used_cents: number; used_items: number;
  rescued_cents: number; rescued_items: number;   // used while on the Use soon shelf (or past its date)
  tossed_cents: number; tossed_items: number;
  paid_cents: number;         // part of used_cents that came from real prices
  today_cents: number;
  last_month_used_cents: number; last_month_tossed_cents: number;
  all_used_cents: number; all_rescued_cents: number;
  since: string | null;       // first logged use, null when nothing is logged yet
}

export type PriceBasis = "paid" | "last_paid" | "typical" | "aisle";
export interface ItemValue { cents: number; basis: PriceBasis }

export function useSavings(householdId: string, version: number): Savings | null {
  const [s, setS] = useState<Savings | null>(null);
  useEffect(() => {
    let stale = false;
    supabase.rpc("food_savings", { p_household: householdId }).then(({ data }) => { if (!stale && data) setS(data as Savings); });
    return () => { stale = true; };
  }, [householdId, version]);
  return s;
}

export function useItemValues(householdId: string, version: number): Map<string, ItemValue> {
  const [m, setM] = useState<Map<string, ItemValue>>(new Map());
  useEffect(() => {
    let stale = false;
    supabase.rpc("pantry_values", { p_household: householdId }).then(({ data }) => {
      if (!stale) setM(new Map(((data ?? []) as { item_id: string; cents: number; basis: PriceBasis }[]).map((r) => [r.item_id, { cents: r.cents, basis: r.basis }])));
    });
    return () => { stale = true; };
  }, [householdId, version]);
  return m;
}

/** $38, $4.50, $0.77: whole dollars stay whole. */
export function money(cents: number, exact = false): string {
  const d = cents / 100;
  if (!exact && cents >= 1000) return `$${Math.round(d).toLocaleString("en-US")}`;
  return Number.isInteger(d) && !exact ? `$${d}` : `$${d.toFixed(2)}`;
}

/** "3.49", "$3.49", "3" -> cents; anything else -> null. */
export function toCents(s: string): number | null {
  const m = s.trim().replace(/^\$/, "").match(/^(\d{1,4})(?:\.(\d{1,2}))?$/);
  if (!m) return null;
  return parseInt(m[1], 10) * 100 + (m[2] ? parseInt(m[2].padEnd(2, "0"), 10) : 0);
}

export const BASIS_LABEL: Record<PriceBasis, string> = {
  paid: "what you paid",
  last_paid: "what you paid last time",
  typical: "typical store price",
  aisle: "rough guess for this kind of food",
};

export function monthName(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long" });
}
export function lastMonthName(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return new Date(y, m - 2, 1).toLocaleString("en-US", { month: "long" });
}

/** The line people share. Only the household's own total, never what's in their pantry. */
export function shareText(s: Savings): string {
  const parts = [`We used up ${money(s.used_cents)} of food in ${monthName(s.month)} instead of letting it go to waste.`];
  if (s.rescued_cents > 0) parts.push(`${money(s.rescued_cents)} of it was about to go off.`);
  return parts.join(" ");
}
