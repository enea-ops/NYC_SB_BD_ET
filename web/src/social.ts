import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export interface Profile {
  user_id: string; handle: string; display_name: string | null; bio: string | null; is_public: boolean;
  neighborhood: string | null; markets: string[]; diets: string[]; cuisines: string[];
  cooks_for: string[]; show_cooks_for: boolean;
}

export interface PublicProfile {
  handle: string; display_name: string | null; is_public: boolean; is_me: boolean; can_view: boolean;
  follow_status: "none" | "pending" | "accepted"; follows_me: boolean; followers: number; following: number;
  posts: number | null; bio: string | null; neighborhood: string | null; borough: string | null;
  markets: string[] | null; diets: string[] | null; cuisines: string[] | null; cooks_for: string[] | null;
}

export interface Post {
  id: string; kind: "recipe" | "list" | "note" | "spot" | "haul" | "cooked" | "plan"; title: string; body: string | null;
  payload: {
    items?: { name: string; quantity: string | null; category: string }[];
    ingredients?: { name: string; quantity: string | null }[];
    steps?: string[]; description?: string | null; meal_type?: string; minutes?: number; servings?: number; cuisine?: string | null;
    // kind "spot": a place from someone's eating-out guide
    name?: string; kind?: string; price?: number | null; good_for?: string[];
    // kind "spot" lists dish names; kind "cooked" lists dishes
    dishes?: string[] | SharedDish[];
    // kind "plan": scheduled meals in day order
    meals?: (Partial<SharedDish> & { day: string; meal: string; out?: string })[];
    // a public post someone shared into a group, credited to its author
    shared_from?: { handle: string; display_name: string | null };
  };
  tags: string[]; neighborhood: string | null; neighborhood_label: string | null; market: string | null;
  audience: "followers" | "public" | "group"; created_at: string; author_handle: string; author_name: string | null;
  like_count: number; liked_by_me: boolean; is_mine: boolean;
}

// A dish in a "cooked" or "plan" post. recipe_id = a catalog recipe anyone can plan.
// credit = an imported recipe, shown by name only. ingredients/steps = the author's own recipe.
export interface SharedDish {
  title: string; minutes?: number; meal_type?: string; recipe_id?: number; credit?: string; servings?: number;
  ingredients?: { name: string; quantity: string | null }[]; steps?: string[];
}

// A group you're in, invited to, or asked to join (my_groups)
export interface MyGroup {
  id: string; name: string; about: string | null; is_listed: boolean; neighborhood_label: string | null;
  role: "owner" | "member"; status: "member" | "invited" | "requested"; members: number; requests: number;
  last_post_at: string | null; invited_by_handle: string | null;
}

// Groups you're a full member of, for share and invite pickers.
export function useMyGroups(version = 0) {
  const [rows, setRows] = useState<MyGroup[]>([]);
  useEffect(() => {
    supabase.rpc("my_groups").then(({ data }) => setRows(((data ?? []) as MyGroup[]).filter((g) => g.status === "member")));
  }, [version]);
  return rows;
}

export interface Neighborhood { slug: string; label: string; borough: string }

export const DIETS: { id: string; label: string }[] = [
  { id: "vegetarian", label: "Vegetarian" }, { id: "vegan", label: "Vegan" }, { id: "pescatarian", label: "Pescatarian" },
  { id: "flexitarian", label: "Flexitarian" }, { id: "mediterranean", label: "Mediterranean" },
  { id: "gluten_free", label: "Gluten-free" }, { id: "dairy_free", label: "Dairy-free" }, { id: "nut_free", label: "Nut-free" },
  { id: "halal", label: "Halal" }, { id: "kosher", label: "Kosher" }, { id: "low_sodium", label: "Low sodium" },
  { id: "budget", label: "On a budget" },
];
export const dietLabel = (id: string) => DIETS.find((d) => d.id === id)?.label ?? id.replace(/_/g, " ");

export const COOKS_FOR = [
  { id: "adults", label: "Adults" }, { id: "kids", label: "Kids" },
  { id: "toddlers", label: "Toddlers" }, { id: "infants", label: "Infants" },
];

// Suggestions only: anyone can type their own market name.
export const MARKET_SUGGESTIONS = [
  "Union Square Greenmarket", "Grand Army Plaza Greenmarket", "McCarren Park Greenmarket", "Astoria Greenmarket",
  "Essex Market", "Chelsea Market", "Arthur Avenue Retail Market", "Moore Street Market",
  "Whole Foods", "Trader Joe's", "Wegmans", "H Mart", "Key Food", "C-Town", "Fairway", "Foodtown",
  "Food Bazaar", "Western Beef", "Costco", "Patel Brothers", "Kalustyan's", "Sahadi's", "Hong Kong Supermarket", "Jetro",
];

let hoodCache: Neighborhood[] | null = null;
let cuisineCache: { slug: string; label: string }[] | null = null;

export function useNeighborhoods() {
  const [rows, setRows] = useState<Neighborhood[]>(hoodCache ?? []);
  useEffect(() => {
    if (hoodCache) return;
    supabase.from("neighborhoods").select("slug,label,borough").order("borough").order("label")
      .then(({ data }) => { hoodCache = (data ?? []) as Neighborhood[]; setRows(hoodCache); });
  }, []);
  return rows;
}

export function useCuisines() {
  const [rows, setRows] = useState(cuisineCache ?? []);
  useEffect(() => {
    if (cuisineCache) return;
    supabase.from("cuisines").select("slug,label").order("sort")
      .then(({ data }) => { cuisineCache = (data ?? []) as { slug: string; label: string }[]; setRows(cuisineCache); });
  }, []);
  return rows;
}

export const BOROUGHS = ["Manhattan", "Brooklyn", "Queens", "The Bronx", "Staten Island"];

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const tagify = (s: string) => s.toLowerCase().trim().replace(/^#/, "").replace(/\s+/g, "-").replace(/[^a-z0-9_-]/g, "").slice(0, 30);

// .ics file for one event, so it can go into any calendar app. Built on the device; nothing is sent anywhere.
export function icsFor(e: { id: string; title: string; starts_at: string; kind: string; neighborhood_label?: string | null; details?: string | null }) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const start = new Date(e.starts_at);
  const end = new Date(start.getTime() + 3 * 3600 * 1000);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tote & Table//Events//EN", "BEGIN:VEVENT",
    `UID:${e.id}@tote-and-table`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(e.title)}`,
    ...(e.neighborhood_label ? [`LOCATION:${esc(e.neighborhood_label)}`] : []),
    `DESCRIPTION:${esc(`${e.kind === "potluck" ? "Potluck" : "Party"} on Tote & Table${e.details ? "\n" + e.details : ""}`)}`,
    "END:VEVENT", "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${e.title.replace(/[^\w -]/g, "").trim() || "event"}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
