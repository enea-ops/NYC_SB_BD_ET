import { supabase } from "./supabase";

// Phone and browser alerts (Web Push) and the device checks behind the "Add to Home Screen" tip.
//
// iPhone and iPad only allow web push for a site added to the Home Screen and opened from there
// (iOS 16.4 or newer). Android, Mac and Windows browsers allow it in a normal tab.

const ua = () => navigator.userAgent;
// iPadOS 13+ reports itself as a Mac, so a Mac with a touch screen is an iPad.
export const isIOS = () => /iPhone|iPad|iPod/.test(ua()) || (/Macintosh/.test(ua()) && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
export function iosVersion(): number | null {
  const m = ua().match(/OS (\d+)_(\d+)/);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
}
// Safari is the only iPhone browser that could add to the Home Screen before iOS 16.4; others vary.
export const isIOSSafari = () => isIOS() && /Safari/.test(ua()) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA|Instagram|FBAN|FBAV/.test(ua());

export const pushSupported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export type PushState =
  | "on"              // this device gets alerts
  | "off"             // could, but isn't signed up
  | "blocked"         // the person said no; only their settings can undo it
  | "needs-install"   // iPhone/iPad: add to Home Screen first
  | "old-ios"         // iPhone/iPad older than 16.4
  | "unsupported";    // this browser has no web push

export async function pushState(): Promise<PushState> {
  if (isIOS() && !isStandalone()) {
    const v = iosVersion();
    return v !== null && v < 16.4 ? "old-ios" : "needs-install";
  }
  if (!pushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function keyBytes(b64url: string) {
  const b64 = (b64url + "=".repeat((4 - (b64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function deviceName() {
  const u = ua();
  if (/iPhone/.test(u)) return "iPhone";
  if (isIOS()) return "iPad";
  if (/Android/.test(u)) return /Mobile/.test(u) ? "Android phone" : "Android tablet";
  const browser = /Edg\//.test(u) ? "Edge" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "Browser";
  const os = /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "computer";
  return `${browser} on ${os}`;
}

async function registration() {
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  // In development the app doesn't register the offline worker, so register it here.
  return await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL });
}

/** Turn alerts on for this device. Must be called from a tap (iPhones refuse otherwise). */
export async function turnOnPush(): Promise<PushState> {
  // Ask first, inside the tap, before any network wait.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
  const { data, error } = await supabase.functions.invoke("alerts", { body: { action: "vapid" } });
  if (error || !data?.key) throw new Error("Couldn't reach the alerts service. Try again in a minute.");
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with a different key can't be reused.
  const want = keyBytes(data.key);
  const have = sub?.options.applicationServerKey ? new Uint8Array(sub.options.applicationServerKey) : null;
  if (sub && (!have || have.length !== want.length || have.some((b, i) => b !== want[i]))) { await sub.unsubscribe(); sub = null; }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  const j = sub.toJSON();
  const save = await supabase.rpc("save_push_subscription", {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_device: deviceName(),
  });
  if (save.error) throw save.error;
  return "on";
}

export async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  }
}

/** iPhones sometimes drop a subscription after a while. On each open, quietly re-save it if alerts are on. */
export async function refreshPush() {
  try {
    if (!pushSupported() || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    const j = sub.toJSON();
    await supabase.rpc("save_push_subscription", { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_device: deviceName() });
  } catch { /* not worth bothering anyone about */ }
}

export const sendTestPush = () => supabase.functions.invoke("alerts", { body: { action: "test" } });

const functionsUrl = () => `${(import.meta.env.VITE_SUPABASE_URL ?? "https://clgkmsfxnzezxrfwjbax.supabase.co")}/functions/v1`;
export const calendarUrl = (token: string) => `${functionsUrl()}/alerts?cal=${token}`;
// webcal:// opens the Calendar app's "subscribe" screen on iPhone and Mac.
export const webcalUrl = (token: string) => calendarUrl(token).replace(/^https:/, "webcal:");
export const googleCalendarUrl = (token: string) => `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcalUrl(token))}`;

export interface AlertPrefs {
  push_use_soon: boolean; push_events: boolean; push_household: boolean; push_social: boolean; push_meal_plan: boolean;
  email_digest: "off" | "daily" | "weekly"; quiet_start: number; quiet_end: number;
}
export const DEFAULT_PREFS: AlertPrefs = {
  push_use_soon: true, push_events: true, push_household: true, push_social: true, push_meal_plan: false,
  email_digest: "off", quiet_start: 21, quiet_end: 7,
};

// Where receipts get forwarded. Set VITE_RECEIPT_EMAIL_DOMAIN once inbound mail is switched on for the domain.
export const RECEIPT_DOMAIN: string = import.meta.env.VITE_RECEIPT_EMAIL_DOMAIN ?? "";
export const receiptAddress = (code: string) => (RECEIPT_DOMAIN ? `receipts+${code}@${RECEIPT_DOMAIN}` : null);
