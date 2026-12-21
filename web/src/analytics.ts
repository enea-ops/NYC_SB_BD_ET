// Usage stats and error reports, stored in our own Supabase database (see migration
// 20270108000001_analytics.sql). Nothing goes to an outside service.
//
// What is sent: an event name ("page_view", "signup_submitted"...), the page, a few short labels,
// a random id for this browser and, when signed in, the account it belongs to. Never names,
// emails, item names or anything typed. People can turn it off in Your profile > Account.
import { supabase, SUPABASE_URL, SUPABASE_KEY } from "./supabase";

const DEVICE_KEY = "tt_device";
const OFF_KEY = "tt_no_stats";
const APP_VERSION = (import.meta.env.VITE_APP_VERSION as string | undefined)?.slice(0, 12) || "dev";
const URL_BASE = SUPABASE_URL;
const KEY = SUPABASE_KEY;

const uuid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
        (Number(c) ^ (Math.random() * 16) >> (Number(c) / 4)).toString(16));

function stored(key: string, store: Storage | null): string {
  try {
    const v = store?.getItem(key);
    if (v && /^[0-9a-f-]{36}$/i.test(v)) return v;
    const n = uuid();
    store?.setItem(key, n);
    return n;
  } catch { return uuid(); }
}
const safeStore = (k: "localStorage" | "sessionStorage") => { try { return window[k]; } catch { return null; } };
const deviceId = stored(DEVICE_KEY, safeStore("localStorage"));
const sessionId = stored("tt_session", safeStore("sessionStorage"));

export function statsOn(): boolean {
  try { return localStorage.getItem(OFF_KEY) !== "1"; } catch { return true; }
}
export function setStatsOn(on: boolean) {
  try { if (on) localStorage.removeItem(OFF_KEY); else localStorage.setItem(OFF_KEY, "1"); } catch { /* private mode */ }
  if (!on) queue.length = 0;
}

// The signed-in person's token, kept here so a send while the page is closing needs no await.
let token: string | null = null;
supabase.auth.getSession().then(({ data }) => { token = data.session?.access_token ?? null; });
supabase.auth.onAuthStateChange((_e, s) => { token = s?.access_token ?? null; });

function post(fn: string, body: unknown) {
  return fetch(`${URL_BASE}/rest/v1/rpc/${fn}`, {
    method: "POST",
    keepalive: true,   // lets the last batch go out while the tab is closing
    // Signed out: only the apikey header (a publishable key is not a JWT, so it can't be a Bearer token).
    headers: { "Content-Type": "application/json", apikey: KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

type Props = Record<string, string | number | boolean | null>;
type Queued = { name: string; page: string | null; props: Props; at: string };
const queue: Queued[] = [];
let timer: number | undefined;

const currentPage = () => window.location.hash.match(/^#\/([a-z]+)/)?.[1] ?? null;

/** Record one event. Cheap: it's queued and sent in batches. */
export function track(name: string, props: Props = {}, page: string | null = currentPage()) {
  if (!statsOn() || !/^[a-z][a-z0-9_]{1,47}$/.test(name)) return;
  queue.push({ name, page, props, at: new Date().toISOString() });
  if (queue.length >= 20) flush();
  else if (timer === undefined) timer = window.setTimeout(flush, 4000);
}

export function flush() {
  window.clearTimeout(timer); timer = undefined;
  while (queue.length) {
    const batch = queue.splice(0, 30);
    void post("track", { p_device: deviceId, p_session: sessionId, p_events: batch, p_app_version: APP_VERSION });
  }
}

// ---------------------------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------------------------
type ErrorKind = "error" | "promise" | "react" | "shown";

// Noise that isn't a bug in the app: browser extensions, cross-origin scripts, resize loops.
const IGNORE = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|webkit-masked-url|Non-Error promise rejection captured|AbortError|The operation was aborted|Load failed$|Failed to fetch$|NetworkError when attempting/i;
let sentThisLoad = 0;

export function reportError(kind: ErrorKind, err: unknown, extra?: string) {
  if (!statsOn() || sentThisLoad >= 25) return;
  const e = err as { message?: string; stack?: string; name?: string } | null;
  const message = (typeof err === "string" ? err : e?.message ? `${e.name && e.name !== "Error" ? e.name + ": " : ""}${e.message}` : String(err)).slice(0, 500);
  const stack = [typeof err === "object" ? e?.stack : undefined, extra].filter(Boolean).join("\n").slice(0, 4000) || null;
  if (!message || IGNORE.test(message) || (stack && /chrome-extension:|moz-extension:/.test(stack))) return;
  sentThisLoad++;
  void post("log_client_error", {
    p_device: deviceId, p_kind: kind, p_message: message, p_stack: stack, p_page: currentPage(),
    p_user_agent: navigator.userAgent.slice(0, 300), p_app_version: APP_VERSION,
  });
}

// Messages shown in the toast that mean something went wrong (not hints like "Please type a name").
const SHOWN_ERROR = /error|could ?n[o’']t|couldn’t|failed|went wrong|unexpected|violates|denied|permission|timed? ?out|not allowed|try again/i;
export function noteShownMessage(m: string) {
  if (SHOWN_ERROR.test(m)) reportError("shown", m);
}

let installed = false;
/** Catch uncaught errors and rejected promises, and send what's queued when the page is hidden. */
export function installAnalytics() {
  if (installed) return;
  installed = true;
  window.addEventListener("error", (ev) => {
    // Errors loading a script or image also land here, with no message: skip those.
    if (!ev.message && !ev.error) return;
    reportError("error", ev.error ?? ev.message, ev.filename ? `at ${ev.filename}:${ev.lineno}:${ev.colno}` : undefined);
  });
  window.addEventListener("unhandledrejection", (ev) => reportError("promise", ev.reason));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("pagehide", flush);
}

/** True when opened from the home screen icon rather than a browser tab. */
export const installedApp = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
