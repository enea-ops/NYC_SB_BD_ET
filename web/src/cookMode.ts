import { supabase } from "./supabase";
import { pushState } from "./alerts";

// Cook mode helpers: finding timers in step text, matching ingredients to a step, and the alarm.

export interface CookStep { text: string; timer?: number | null }  // timer: minutes the author set on the step
export interface CookIngredient { name: string; quantity: string | null; note?: string | null; optional?: boolean }

// A timer a step offers. seconds is what the timer runs for (the low end of a range);
// upTo is the high end, so the alarm can say "check it, it can take up to ...".
export interface StepTimer { seconds: number; upTo: number | null; label: string }

const WORD_NUM: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, "half a": 0.5, "half an": 0.5,
};
const UNIT_SECONDS: Record<string, number> = { s: 1, sec: 1, m: 60, min: 60, h: 3600, hr: 3600 };
const NUM = `\\d+(?:\\.\\d+)?|\\d+\\s*(?:1/2|½)|half an?|forty-five|${Object.keys(WORD_NUM).filter((w) => !w.startsWith("half") && w !== "forty-five").join("|")}`;
const TIME_RE = new RegExp(`\\b(${NUM})(?:\\s*(?:to|-|–|or)\\s*(${NUM}))?\\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\\b`, "gi");

function num(s: string): number {
  const t = s.toLowerCase().trim();
  if (t in WORD_NUM) return WORD_NUM[t];
  const half = t.match(/^(\d+)\s*(?:1\/2|½)$/);
  if (half) return Number(half[1]) + 0.5;
  return Number(t);
}
const unitOf = (u: string) => u.toLowerCase().startsWith("s") ? "s" : u.toLowerCase().startsWith("h") ? "h" : "m";

export function fmtDuration(sec: number): string {
  sec = Math.round(sec);
  if (sec < 60) return `${sec} sec`;
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (!h) return `${m} min`;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

// Countdown face: 4:05 or 1:04:05
export function fmtClock(sec: number): string {
  sec = Math.max(0, Math.ceil(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// Timers worth offering for a step: the author's own timer first, then every
// "8 minutes", "18 to 20 minutes", "an hour" in the text. Very short (under 10 s)
// and very long (over 24 h, i.e. "overnight"-scale) waits are left out.
export function stepTimers(step: CookStep): StepTimer[] {
  const out: StepTimer[] = [];
  const seen = new Set<number>();
  const add = (seconds: number, upTo: number | null) => {
    if (seconds < 10 || seconds > 86400 || seen.has(seconds)) return;
    seen.add(seconds);
    out.push({ seconds, upTo: upTo && upTo > seconds ? upTo : null, label: upTo && upTo > seconds ? `${fmtRange(seconds, upTo)}` : fmtDuration(seconds) });
  };
  if (step.timer && step.timer > 0) add(step.timer * 60, null);
  for (const m of step.text.matchAll(TIME_RE)) {
    const mult = UNIT_SECONDS[unitOf(m[3])];
    const lo = num(m[1]), hi = m[2] ? num(m[2]) : null;
    if (!Number.isFinite(lo)) continue;
    add(Math.round(lo * mult), hi != null && Number.isFinite(hi) ? Math.round(hi * mult) : null);
  }
  return out;
}

function fmtRange(lo: number, hi: number): string {
  // "18 to 20 min" rather than "18 min to 20 min" when the unit is the same
  const a = fmtDuration(lo), b = fmtDuration(hi);
  const ua = a.replace(/^[\d.]+ /, ""), ub = b.replace(/^[\d.]+ /, "");
  return ua === ub && /^\d+ \w+$/.test(a) && /^\d+ \w+$/.test(b) ? `${a.split(" ")[0]} to ${b}` : `${a} to ${b}`;
}

// The recipe's ingredients that a step mentions, so the amounts sit beside the step.
// Matches whole words, singular or plural, of the ingredient's full name
// or any telling word of it ("olive oil" also matches "the oil", "chicken thighs" matches
// "the chicken"), skipping words too common or descriptive to mean anything on their own.
const GENERIC = new Set(["water", "salt", "pepper", "sauce", "powder", "seeds", "leaves", "fresh", "ground", "dried", "mix", "stock",
  "red", "green", "yellow", "white", "black", "brown", "large", "small", "whole", "boneless", "skinless", "extra", "virgin", "unsalted",
  "frozen", "canned", "light", "dark", "sweet", "baby", "low", "sodium", "fat", "free", "plain", "chopped", "sliced", "cooked", "raw"]);
export function stepIngredients(text: string, ingredients: CookIngredient[]): CookIngredient[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ")} `;
  const has = (w: string) => {
    const base = w.replace(/(es|s)$/, "");
    return new RegExp(`[\\s-]${escape(base)}(s|es)?[\\s-]`).test(t);
  };
  const clean = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9\s-]/g, " ").trim();
  // A single word only counts when no other ingredient shares it ("chicken" is ambiguous
  // next to both chicken thighs and chicken stock).
  const wordCount = new Map<string, number>();
  for (const i of ingredients) for (const w of new Set(clean(i.name).split(/\s+/))) wordCount.set(w, (wordCount.get(w) ?? 0) + 1);
  return ingredients.filter((i) => {
    const name = clean(i.name);
    if (!name) return false;
    if (has(name)) return true;
    const words = name.split(/\s+/);
    return words.length > 1 && words.some((w) => w.length > 2 && !GENERIC.has(w) && wordCount.get(w) === 1 && has(w));
  });
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---- Alarm ----
// Phones only let a page make sound after a tap, so the audio context is opened
// when someone starts a timer and reused for the alarm.
let audio: AudioContext | null = null;
export function primeAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audio ??= new AC();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch { /* no sound on this browser */ }
}

// Three short kitchen-timer chirps.
export function chime() {
  try {
    if (!audio) return;
    const t0 = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "sine"; o.frequency.value = 880;
      const t = t0 + i * 0.28;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.22);
    }
  } catch { /* ignore */ }
  try { navigator.vibrate?.([250, 120, 250, 120, 250]); } catch { /* ignore */ }
}

// A system notification when the tab is in the background and alerts are already allowed.
// Cook mode never asks for permission itself; Alert settings does that.
export function notifyDone(title: string, body: string) {
  if (document.visibilityState === "visible" || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const opts = { body, tag: "cook-timer", icon: `${import.meta.env.BASE_URL}icons/icon-192.png` } as NotificationOptions;
  if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistration().then((r) => { if (r) return r.showNotification(title, opts); new Notification(title, opts); }).catch(() => {});
  else try { new Notification(title, opts); } catch { /* ignore */ }
}

// ---- Timers on the server ----
// On a device with phone alerts on, each running timer is also saved on the server, which pushes
// "<label> timer is done" to your phones when it ends, even with the app closed. Best effort:
// a failed call just means the timer only rings in the app.
export interface ServerTimer { sid: string; endsAt: number; label: string; step: number; upTo: number | null }

export async function serverTimersAvailable(): Promise<boolean> {
  try { return (await pushState()) === "on"; } catch { return false; }
}

export async function saveServerTimer(t: ServerTimer, recipeTitle: string) {
  await supabase.rpc("set_cook_timer", {
    p_id: t.sid, p_fire_at: new Date(t.endsAt).toISOString(), p_label: t.label.slice(0, 60),
    p_recipe_title: recipeTitle.slice(0, 200), p_step: t.step + 1, p_up_to_seconds: t.upTo,
  }).then(({ error }) => { if (error) console.warn("timer not saved for phone alerts", error.message); });
}

export async function clearServerTimers(sids: string[]) {
  if (!sids.length) return;
  await supabase.from("cook_timers").delete().in("id", sids).then(() => {}, () => {});
}

export const newTimerId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));
