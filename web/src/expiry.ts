// Use-by dates on pantry items. Most are estimates: the day the item was added plus how long that kind of food
// usually keeps where it's stored (researched per storage guide, see migration 20270102000001). People can swap in
// the date on the package, or mark something as moved to the freezer or taken out to thaw.
import { daysUntil, isoDate, type PantryItem } from "./supabase";

export type ExpiryBasis = "estimate" | "label" | "frozen" | "thawed";

// Items due within this many days (or past their date) go on the "Use soon" shelf.
export const SOON_DAYS = 3;

export interface UseBy {
  /** is-urgent / is-soon / is-week / is-ok / is-check (past its date) / is-frozen */
  cls: string;
  /** Short label for the chip, e.g. "Use within 2 days" */
  label: string;
  /** Where the date comes from, e.g. "estimate", "package date" */
  basis: string;
  days: number | null;
}

const md = (iso: string, withYear = false) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
const wd = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

export const shortDate = md;

export function basisOf(i: PantryItem): ExpiryBasis {
  return (i.expiry_basis ?? "estimate") as ExpiryBasis;
}

export function useBy(i: PantryItem): UseBy {
  const basis = basisOf(i);
  const n = daysUntil(i.expires_on);
  const basisLabel = basis === "label" ? "package date" : basis === "thawed" ? "thawed"
    : basis === "frozen" ? (i.frozen_on ? `frozen ${md(i.frozen_on)}` : "frozen")
    : i.leftover_of ? `cooked ${md(isoDate(new Date(i.created_at)))}` : "estimate";
  if (n === null || !i.expires_on) return { cls: "is-ok", label: "No date", basis: basisLabel, days: null };
  if (basis === "frozen") {
    return { cls: n < 0 ? "is-week" : "is-frozen", basis: basisLabel, days: n,
      label: n < 0 ? "Frozen a long time: still safe, may taste dry" : `Best by ${md(i.expires_on, n > 300)}` };
  }
  if (n < 0) return { cls: "is-check", label: "Past its usual time, check it", basis: basisLabel, days: n };
  if (n === 0) return { cls: "is-urgent", label: "Use today", basis: basisLabel, days: n };
  if (n === 1) return { cls: "is-urgent", label: "Use by tomorrow", basis: basisLabel, days: n };
  if (n <= SOON_DAYS) return { cls: "is-soon", label: `Use within ${n} days`, basis: basisLabel, days: n };
  if (n <= 7) return { cls: "is-week", label: `Use by ${wd(i.expires_on)}`, basis: basisLabel, days: n };
  if (n <= 60) return { cls: "is-ok", label: `Good until about ${md(i.expires_on)}`, basis: basisLabel, days: n };
  if (n <= 330) return { cls: "is-ok", label: `Keeps about ${Math.round(n / 30)} months`, basis: basisLabel, days: n };
  return { cls: "is-ok", label: n < 540 ? "Keeps about a year" : "Keeps a year or more", basis: basisLabel, days: n };
}

/** Due within SOON_DAYS or past its date, and not sitting in the freezer. */
export function isSoon(i: PantryItem): boolean {
  if (basisOf(i) === "frozen") return false;
  const n = daysUntil(i.expires_on);
  return n !== null && n <= SOON_DAYS;
}

/** Soonest first; undated last. */
export function bySoonest(a: PantryItem, b: PantryItem): number {
  const x = a.expires_on ?? "9999", y = b.expires_on ?? "9999";
  return x < y ? -1 : x > y ? 1 : a.ingredients.name.localeCompare(b.ingredients.name);
}
