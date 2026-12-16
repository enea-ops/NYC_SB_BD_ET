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

// ---------------------------------------------------------------------------------------------
// Event invites by email. Each guest gets a private link to a page that works without an account.
// ---------------------------------------------------------------------------------------------
export const PENDING_INVITE_KEY = "tote-pending-invite";
export const appBase = () => window.location.origin + window.location.pathname.replace(/index\.html$/, "");
export const inviteLink = (token: string) => `${appBase()}?invite=${token}`;

export interface EmailGuest { id: string; name: string; rsvp: string; email?: string; token?: string; emailed_at?: string | null }

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// "sam@x.com, Jo Park <jo@x.com>" or one per line
export function parseEmails(text: string): { ok: { email: string; name: string | null }[]; bad: string[] } {
  const ok: { email: string; name: string | null }[] = []; const bad: string[] = []; const seen = new Set<string>();
  for (const raw of text.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    const m = raw.match(/^(.*?)\s*<([^>]+)>$/);
    const email = (m ? m[2] : raw).trim().toLowerCase();
    const name = m ? m[1].replace(/^["']|["']$/g, "").trim() || null : null;
    if (!EMAIL_RE.test(email)) { bad.push(raw); continue; }
    if (!seen.has(email)) { seen.add(email); ok.push({ email, name }); }
  }
  return { ok, bad };
}

export interface InviteResult { invited: number; emailed: number; configured: boolean; failed: number }

// Adds the invites, then asks the event-invite function to email them. If no email sender is set
// up yet (or the function isn't reachable) the invites still exist and the host shares the links.
export async function inviteByEmail(eventId: string, list: { email: string; name: string | null }[]): Promise<InviteResult> {
  const { data, error } = await supabase.rpc("invite_by_email", { p_event: eventId, p_invites: list });
  if (error) throw error;
  const rows = (data ?? []) as { id: string; is_new: boolean }[];
  return { invited: rows.length, ...(await emailInvites(rows.map((r) => r.id))) };
}

export async function emailInvites(ids: string[]): Promise<Omit<InviteResult, "invited">> {
  if (!ids.length) return { emailed: 0, configured: true, failed: 0 };
  const { data, error } = await supabase.functions.invoke("event-invite", { body: { invite_ids: ids, app_url: appBase() } });
  if (error || !data) return { emailed: 0, configured: false, failed: 0 };
  const r = data as { configured: boolean; sent: string[]; failed: unknown[] };
  return { emailed: r.sent?.length ?? 0, configured: !!r.configured, failed: r.failed?.length ?? 0 };
}

export function inviteToast(r: InviteResult) {
  const who = `${r.invited} ${r.invited === 1 ? "person" : "people"}`;
  if (!r.configured) return `Invited ${who}. Email isn't set up yet, so send them their links from the guest list`;
  if (r.failed) return `Invited ${who}. ${r.failed} email${r.failed === 1 ? "" : "s"} couldn't be sent. Copy the link from the guest list instead`;
  return `Invited ${who} and emailed their links`;
}

const fmtInviteWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
// "Email from my mail app": the same invite, sent from the host's own address.
export function inviteMailto(g: EmailGuest, ev: { title: string; kind: string; starts_at: string; neighborhood_label: string | null }) {
  const link = inviteLink(g.token ?? "");
  const where = ev.neighborhood_label ? ` in ${ev.neighborhood_label}` : "";
  const body = [
    `Hi ${g.name.split(" ")[0]},`, "",
    `You're invited to my ${ev.kind}: ${ev.title}, ${fmtInviteWhen(ev.starts_at)}${where}.`, "",
    `Let me know if you can come${ev.kind === "potluck" ? " and pick a dish to bring" : ""}. You don't need an account:`, link, "",
    "The link is just for you.",
  ].join("\n");
  return `mailto:${encodeURIComponent(g.email ?? "")}?subject=${encodeURIComponent(`You're invited: ${ev.title}`)}&body=${encodeURIComponent(body)}`;
}
