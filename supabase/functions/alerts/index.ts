// Alerts: phone and browser push, the morning email digest, and the private calendar feed.
//
// Called three ways (verify_jwt is off; each path checks for itself):
//   1. By the database (pg_net), with the x-alerts-secret header:
//        POST { action: "push", id }   send one notification to that person's phones
//        POST { action: "digest" }     send today's email digests
//        POST { action: "timers", ids } cook mode timers that just ran out
//   2. By the app, with the person's own session:
//        POST { action: "vapid" }      the public key a browser needs to subscribe (made on first use)
//        POST { action: "test" }       send a test alert to all of my phones
//   3. By a calendar app: GET ?cal=<token>  an .ics feed of my meal plan and events.
//
// Push uses the standard Web Push protocol with VAPID keys kept in Vault, so no outside push service.
// Email uses the same sender as event invites (Resend or SMTP secrets); with neither, digests are skipped.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";
import * as webpush from "jsr:@negrel/webpush@0.5.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const APP_URL = (Deno.env.get("APP_URLS") ?? "https://enea-ops.github.io/NYC_SB_BD_ET/").split(",")[0].trim();
const CONTACT = Deno.env.get("PUSH_CONTACT") ?? "mailto:hello@toteandtable.com";
const RESEND_KEY = Deno.env.get("RESEND_API_KEY");
const SMTP_HOST = Deno.env.get("SMTP_HOST");
const FROM = Deno.env.get("ALERTS_FROM") ?? Deno.env.get("INVITE_FROM") ?? Deno.env.get("SMTP_USER") ?? "";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// ---------------------------------------------------------------------------------------------
// Settings and keys
// ---------------------------------------------------------------------------------------------
type Config = { alerts_secret?: string; vapid_public_key?: string; vapid_private_jwk?: string };
async function config(): Promise<Config> {
  const { data, error } = await admin.rpc("alerts_config");
  if (error) throw error;
  return (data ?? {}) as Config;
}

let server: webpush.ApplicationServer | null = null;
let publicKey = "";
async function pushServer() {
  if (server) return { server, publicKey };
  let c = await config();
  if (!c.vapid_private_jwk || !c.vapid_public_key) {
    const keys = await webpush.generateVapidKeys({ extractable: true });
    const jwks = await webpush.exportVapidKeys(keys);
    await admin.rpc("alerts_save_vapid", {
      p_public: await webpush.exportApplicationServerKey(keys),
      p_private_jwk: JSON.stringify(jwks),
    });
    c = await config();      // whoever saved first wins
  }
  const vapidKeys = await webpush.importVapidKeys(JSON.parse(c.vapid_private_jwk!), { extractable: false });
  server = await webpush.ApplicationServer.new({ contactInformation: CONTACT, vapidKeys });
  publicKey = c.vapid_public_key!;
  return { server, publicKey };
}

function safeEqual(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------------------------------------------------------------------------------------------
// What a notification says (same wording as the bell in the app)
// ---------------------------------------------------------------------------------------------
interface Payload {
  id: number; user_id: string; type: string; detail: string | null; extra: number; guest_name: string | null;
  actor: string | null; event_id: string | null; event_title: string | null; post_title: string | null; group_id: string | null;
  subscriptions: { id: string; endpoint: string; p256dh: string; auth: string }[];
}

const more = (n: number) => (n > 0 ? ` and ${n} more` : "");

export function words(n: Omit<Payload, "subscriptions" | "id" | "user_id">): { title: string; body: string; url: string } {
  const who = n.actor || (n.guest_name ? `${n.guest_name} (by email)` : "Someone");
  const ev = n.event_title ?? "an event";
  const at = (hash: string) => `${APP_URL}${hash}`;
  switch (n.type) {
    case "use_soon": return { title: "Use soon", body: `${n.detail ?? "Some food"}${more(n.extra)}. Cook it, freeze it, or check it.`, url: at("#/pantry") };
    case "event_soon": return { title: "Tomorrow", body: `${ev} is tomorrow`, url: at("#/events") };
    case "meal_today": return { title: "On the menu today", body: n.detail ?? "Your meal plan", url: at("#/plan") };
    case "list_added": return { title: "Market list", body: `${who} added ${n.detail ?? "something"}${more(n.extra)} to the list`, url: at("#/list") };
    case "ran_out": return { title: "Ran out", body: `${who} used the last of the ${n.detail ?? "something"}${more(n.extra)}`, url: at("#/pantry") };
    case "receipt_ready": return { title: "Receipt ready", body: `Your ${n.detail ? n.detail + " " : ""}receipt is ready to add to the pantry`, url: at("#/pantry") };
    case "follow": return { title: "New follower", body: `${who} followed you`, url: at("#/social") };
    case "follow_request": return { title: "Follow request", body: `${who} asked to follow you`, url: at("#/social") };
    case "follow_accepted": return { title: "Community", body: `${who} approved your follow request`, url: at("#/social") };
    case "like": return { title: "Community", body: `${who} liked "${n.post_title ?? "your post"}"`, url: at("#/social") };
    case "invite": return { title: "You're invited", body: `${who} invited you to ${ev}`, url: at("#/events") };
    case "rsvp": return { title: ev, body: `${who} ${n.detail === "going" ? "is coming" : n.detail === "maybe" ? "might come" : "can't make it"}`, url: at("#/events") };
    case "dish_claimed": return { title: ev, body: `${who} is bringing ${n.detail ?? "a dish"}`, url: at("#/events") };
    case "task_claimed": return { title: ev, body: `${who} signed up for "${n.detail ?? "a job"}"`, url: at("#/events") };
    case "task_assigned": return { title: ev, body: `${who} asked you to take "${n.detail ?? "something"}"`, url: at("#/events") };
    case "task_dropped": return { title: ev, body: `${who} can't do "${n.detail ?? "their part"}" anymore. It's open again`, url: at("#/events") };
    case "event_message": return { title: ev, body: `${who}: ${n.detail ?? ""}`, url: at("#/events") };
    case "event_updated": return { title: ev, body: "The time or place changed", url: at("#/events") };
    case "join_request": return { title: ev, body: `${n.guest_name ?? who} asked to join. Approve or decline`, url: at("#/events") };
    case "join_waitlist": return { title: ev, body: `${n.guest_name ?? who} is on the waitlist`, url: at("#/events") };
    case "join_approved": return { title: "You're in", body: `${who} approved you for ${ev}`, url: at("#/events") };
    case "join_declined": return { title: ev, body: "The host can't fit you in this time", url: at("#/events") };
    case "group_invite": return { title: "Groups", body: `${who} invited you to the group ${n.detail ?? ""}`, url: at("#/social") };
    case "group_request": return { title: "Groups", body: `${who} asked to join ${n.detail ?? "your group"}`, url: at("#/social") };
    case "group_accepted": return { title: "Groups", body: `You're in ${n.detail ?? "the group"}`, url: at("#/social") };
    case "recipe_submitted": return { title: "Review queue", body: `${who} submitted "${n.detail ?? "a recipe"}"`, url: at("#/recipes") };
    case "recipe_approved": return { title: "Your recipe", body: `"${n.detail ?? "Your recipe"}" is now in the catalog`, url: at("#/recipes") };
    case "recipe_rejected": return { title: "Your recipe", body: `"${n.detail ?? "Your recipe"}" wasn't accepted. See the note`, url: at("#/recipes") };
    default: return { title: "Tote & Table", body: "Something new", url: APP_URL };
  }
}

type PushMsg = { title: string; body: string; url: string; tag?: string; urgent?: boolean };
async function sendTo(subs: Payload["subscriptions"], msg: PushMsg, opts: { ttl?: number; urgency?: webpush.Urgency } = {}) {
  const { server } = await pushServer();
  let sent = 0;
  for (const s of subs) {
    try {
      const sub = server.subscribe({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } });
      // iPhones drop subscriptions that receive pushes without showing anything, so every push is visible.
      await sub.pushTextMessage(JSON.stringify(msg), { ttl: opts.ttl ?? 60 * 60 * 12, urgency: opts.urgency ?? webpush.Urgency.Normal });
      await admin.rpc("alerts_push_result", { p_sub: s.id, p_ok: true });
      sent++;
    } catch (e) {
      const gone = e instanceof webpush.PushMessageError && e.isGone();
      if (!gone) console.error("push failed", s.id, e instanceof Error ? e.message : e);
      await admin.rpc("alerts_push_result", { p_sub: s.id, p_ok: false, p_gone: gone });
    }
  }
  return sent;
}

async function pushOne(id: number) {
  const { data, error } = await admin.rpc("alerts_push_payload", { p_id: id });
  if (error) throw error;
  const p = data as Payload | null;
  if (!p || !p.subscriptions.length) return 0;
  const w = words(p);
  return await sendTo(p.subscriptions, { ...w, tag: `${p.type}-${p.id}` });
}

// Cook mode timers: high urgency so a sleeping phone wakes for it, and no use once it's 10 minutes late.
interface TimerPayload { id: string; label: string; recipe_title: string | null; step: number | null; up_to_seconds: number | null; subscriptions: Payload["subscriptions"] }
const mins = (s: number) => s < 60 ? `${s} sec` : s % 3600 === 0 ? `${s / 3600} hr` : s >= 3600 ? `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`;
export function timerWords(t: Omit<TimerPayload, "subscriptions" | "id">): PushMsg {
  const where = [t.recipe_title, t.step ? `step ${t.step}` : null].filter(Boolean).join(", ");
  const check = t.up_to_seconds ? `Check it; it can take up to ${mins(t.up_to_seconds)}.` : "Time to check it.";
  return { title: `${t.label} timer is done`, body: where ? `${where}. ${check}` : check, url: `${APP_URL}#/recipes`, urgent: true };
}
async function pushTimers(ids: string[]) {
  const { data, error } = await admin.rpc("alerts_timer_payloads", { p_ids: ids });
  if (error) throw error;
  let sent = 0;
  for (const t of (data ?? []) as TimerPayload[]) {
    if (!t.subscriptions.length) continue;
    sent += await sendTo(t.subscriptions, { ...timerWords(t), tag: `cook-timer-${t.id}` }, { ttl: 600, urgency: webpush.Urgency.High });
  }
  return sent;
}

// ---------------------------------------------------------------------------------------------
// Email digest
// ---------------------------------------------------------------------------------------------
interface DigestRow {
  user_id: string; email: string; name: string | null; weekly: boolean;
  use_soon: { name: string; by: string }[]; events: { title: string; at: string }[];
  meals: { day: string; meal: string; title: string }[]; unread: number;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const nyToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
function dayWord(iso: string) {
  const today = nyToday();
  const t = new Date(today + "T12:00:00Z").getTime(), d = new Date(iso.slice(0, 10) + "T12:00:00Z").getTime();
  const n = Math.round((d - t) / 86400000);
  if (n < 0) return "past its usual time";
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return new Date(iso.slice(0, 10) + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}
const when = (iso: string) => new Date(iso).toLocaleString("en-US", {
  timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

export function digestEmail(r: DigestRow, weekly: boolean) {
  const hi = r.name ? `Good morning, ${r.name.split(" ")[0]}` : "Good morning";
  const sections: { head: string; lines: string[] }[] = [];
  if (r.use_soon.length) sections.push({ head: "Use soon", lines: r.use_soon.slice(0, 12).map((u) => `${u.name}: ${dayWord(u.by)}`) });
  if (r.meals.length) sections.push({ head: weekly ? "On the meal plan this week" : "On the menu today",
    lines: r.meals.slice(0, 21).map((m) => weekly ? `${dayWord(m.day)}, ${m.meal}: ${m.title}` : `${m.meal[0].toUpperCase()}${m.meal.slice(1)}: ${m.title}`) });
  if (r.events.length) sections.push({ head: "Coming up", lines: r.events.slice(0, 8).map((e) => `${e.title}, ${when(e.at)}`) });
  if (r.unread) sections.push({ head: "In the app", lines: [`${r.unread} notification${r.unread === 1 ? "" : "s"} you haven't seen`] });
  if (!sections.length) return null;
  const subject = r.use_soon.length
    ? `${r.use_soon.length} thing${r.use_soon.length === 1 ? "" : "s"} to use soon`
    : weekly ? "Your week at Tote & Table" : "Today at Tote & Table";
  const settings = `${APP_URL}#/alerts`;
  const text = [hi, "", ...sections.flatMap((s) => [s.head, ...s.lines.map((l) => `- ${l}`), ""]),
    `Open Tote & Table: ${APP_URL}`, "", `You get this because you turned on the ${weekly ? "weekly" : "daily"} email. Change or stop it: ${settings}`].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f1e7;font-family:Georgia,serif;color:#2b2a26">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
  <p style="font:600 13px/1 system-ui,sans-serif;letter-spacing:.02em;color:#4d6b3c;margin:0 0 24px">Tote &amp; Table</p>
  <h1 style="font-size:24px;line-height:1.2;margin:0 0 20px">${esc(hi)}</h1>
  ${sections.map((s) => `<h2 style="font:600 15px/1.3 system-ui,sans-serif;margin:20px 0 8px;color:#4d6b3c">${esc(s.head)}</h2>
  <ul style="margin:0;padding-left:20px;font-size:16px;line-height:1.5">${s.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`).join("\n  ")}
  <p style="margin:28px 0"><a href="${esc(APP_URL)}" style="display:inline-block;background:#4d6b3c;color:#fff;text-decoration:none;font:600 16px/1 system-ui,sans-serif;padding:14px 22px;border-radius:999px">Open Tote &amp; Table</a></p>
  <p style="font-size:13px;color:#7a766b;margin:28px 0 0">You get this because you turned on the ${weekly ? "weekly" : "daily"} email. <a href="${esc(settings)}" style="color:#7a766b">Change or stop it</a>.</p>
</div></body></html>`;
  return { subject, text, html, settings };
}

let smtp: ReturnType<typeof nodemailer.createTransport> | null = null;
async function sendEmail(to: string, m: { subject: string; text: string; html: string; settings: string }) {
  const headers = { "List-Unsubscribe": `<${m.settings}>` };
  if (RESEND_KEY) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject: m.subject, text: m.text, html: m.html, headers }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return;
  }
  const port = Number(Deno.env.get("SMTP_PORT") ?? 465);
  smtp ??= nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465,
    auth: { user: Deno.env.get("SMTP_USER"), pass: Deno.env.get("SMTP_PASS") },
  });
  await smtp.sendMail({ from: FROM, to, subject: m.subject, text: m.text, html: m.html, headers });
}

async function digests() {
  if ((!RESEND_KEY && !SMTP_HOST) || !FROM) return { configured: false, sent: 0 };
  const { data, error } = await admin.rpc("alerts_digest_rows");
  if (error) throw error;
  let sent = 0, failed = 0;
  // Weekly rows only come back on Mondays.
  for (const r of (data ?? []) as DigestRow[]) {
    const m = digestEmail(r, r.weekly);
    if (!m) continue;
    try { await sendEmail(r.email, m); sent++; } catch (e) { failed++; console.error("digest failed", r.user_id, e); }
  }
  return { configured: true, sent, failed };
}

// ---------------------------------------------------------------------------------------------
// Calendar feed (.ics)
// ---------------------------------------------------------------------------------------------
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 74) {
    let cut = 74;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = " " + rest.slice(cut);
  }
  out.push(rest);
  return out.join("\r\n");
}
export function ics(rows: { uid: string; title: string; starts_at: string; minutes: number; details: string | null }[]) {
  const now = icsTime(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tote and Table//Meal plan//EN", "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH", "X-WR-CALNAME:Tote & Table", "X-PUBLISHED-TTL:PT1H", "REFRESH-INTERVAL;VALUE=DURATION:PT1H"];
  for (const r of rows) {
    const start = new Date(r.starts_at);
    const end = new Date(start.getTime() + r.minutes * 60000);
    lines.push("BEGIN:VEVENT", `UID:${r.uid}@toteandtable`, `DTSTAMP:${now}`, `DTSTART:${icsTime(start)}`, `DTEND:${icsTime(end)}`,
      `SUMMARY:${icsText(r.title)}`);
    if (r.details) lines.push(`DESCRIPTION:${icsText(r.details)}`);
    lines.push(`URL:${APP_URL}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = new URL(req.url);
    if (req.method === "GET") {
      const token = url.searchParams.get("cal") ?? "";
      if (!/^[0-9a-f]{40}$/.test(token)) return new Response("Not found", { status: 404 });
      const { data, error } = await admin.rpc("calendar_feed", { p_token: token });
      if (error) throw error;
      return new Response(ics(data ?? []), {
        headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" },
      });
    }
    if (req.method !== "POST") return json({ error: "POST only" }, 405);
    const body = await req.json().catch(() => ({}));

    // From the database
    const secret = req.headers.get("x-alerts-secret");
    if (secret !== null) {
      const c = await config();
      if (!safeEqual(secret, c.alerts_secret ?? "")) return json({ error: "Not allowed" }, 403);
      if (body.action === "push" && Number.isInteger(body.id)) return json({ sent: await pushOne(body.id) });
      if (body.action === "digest") return json(await digests());
      if (body.action === "timers" && Array.isArray(body.ids) && body.ids.length <= 500
          && body.ids.every((i: unknown) => typeof i === "string" && /^[0-9a-f-]{36}$/i.test(i))) return json({ sent: await pushTimers(body.ids) });
      return json({ error: "Unknown action" }, 400);
    }

    // From the app
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user || user.is_anonymous) return json({ error: "Sign in first" }, 401);
    if (body.action === "vapid") return json({ key: (await pushServer()).publicKey });
    if (body.action === "test") {
      const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", user.id);
      if (!subs?.length) return json({ sent: 0 });
      const sent = await sendTo(subs, { title: "Tote & Table", body: "Alerts are on. This is what they look like.", url: `${APP_URL}#/alerts`, tag: "test" });
      return json({ sent });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong with alerts" }, 500);
  }
});
