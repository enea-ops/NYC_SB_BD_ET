// Event invites by email: sends each new email guest their own invite link.
//
//   POST { invite_ids: uuid[], app_url: string }
//   -> { configured: boolean, sent: string[], skipped: string[], failed: { id, error }[] }
//
// Runs with the host's own session, and the invite details come from invite_email_payload,
// which only returns the caller's own invites, so this can't be used to email anyone else.
// The database also caps invites per host per day.
//
// Sender, set as Edge Function secrets (whichever the app's sign-up emails use):
//   Resend: RESEND_API_KEY, INVITE_FROM ("Tote & Table <hello@yourdomain.com>")
//   SMTP (e.g. Gmail with an app password): SMTP_HOST, SMTP_PORT (465), SMTP_USER, SMTP_PASS, INVITE_FROM
// With neither, nothing is sent and the app offers "Copy link" and "Email from my mail app".
//
// APP_URLS: comma-separated app addresses invite links may point to (the first is the default).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const APP_URLS = (Deno.env.get("APP_URLS") ?? "https://enea-ops.github.io/NYC_SB_BD_ET/")
  .split(",").map((s) => s.trim()).filter(Boolean);
const RESEND_KEY = Deno.env.get("RESEND_API_KEY");
const SMTP_HOST = Deno.env.get("SMTP_HOST");
const FROM = Deno.env.get("INVITE_FROM") ?? Deno.env.get("SMTP_USER") ?? "";
const RESEND_AGAIN_AFTER_MS = 10 * 60 * 1000;   // a "Send again" can't spam someone

interface Invite {
  id: string; email: string; name: string | null; token: string; event_id: string; event_title: string; kind: string;
  starts_at: string; neighborhood_label: string | null; host_name: string; emailed_at: string | null;
  asked?: boolean;   // asked to join from the public page, and the host said yes
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const when = (iso: string) => new Date(iso).toLocaleString("en-US", {
  timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit",
});

function appUrl(asked: unknown) {
  const s = typeof asked === "string" ? asked : "";
  return APP_URLS.find((u) => u === s) ?? APP_URLS[0];
}

const potluck = (i: Invite) => (i.kind === "potluck" ? " and pick a dish to bring" : "");

export function message(i: Invite, base: string) {
  const link = `${base}?invite=${i.token}`;
  const what = i.kind === "potluck" ? "a potluck" : "a party";
  const where = i.neighborhood_label ? ` in ${i.neighborhood_label}` : "";
  const hi = i.name ? `Hi ${i.name.split(" ")[0]},` : "Hi,";
  const subject = i.asked ? `You're in: ${i.event_title}` : `${i.host_name} invited you to ${i.event_title}`;
  const headline = i.asked ? `You're in for ${i.event_title}` : subject;
  const lead = i.asked ? `${i.host_name} added you to the guest list for ${what}: ${i.event_title}.` : `${i.host_name} invited you to ${what}: ${i.event_title}.`;
  const ask = i.asked ? `See the details${i.kind === "potluck" ? " and pick a dish to bring" : ""}, or change your answer` : `Let them know if you can come${potluck(i)}`;
  const text = [
    hi, "",
    lead,
    `${when(i.starts_at)}${where}.`, "",
    `${ask}:`, link, "",
    "You don't need an account. If you'd like one, Tote & Table also keeps your pantry, market list and meal plan in one place.", "",
    "This link is just for you, so please don't share it.",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f1e7;font-family:Georgia,serif;color:#2b2a26">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
  <p style="font:600 13px/1 system-ui,sans-serif;letter-spacing:.02em;color:#4d6b3c;margin:0 0 24px">Tote &amp; Table</p>
  <p style="font-size:16px;margin:0 0 12px">${esc(hi)}</p>
  <h1 style="font-size:26px;line-height:1.2;margin:0 0 8px">${esc(headline)}</h1>
  <p style="font-size:16px;margin:0 0 24px;color:#5b584f">${esc(i.kind === "potluck" ? "Potluck" : "Party")} &middot; ${esc(when(i.starts_at))}${esc(where)}</p>
  <p style="margin:0 0 28px"><a href="${esc(link)}" style="display:inline-block;background:#4d6b3c;color:#fff;text-decoration:none;font:600 16px/1 system-ui,sans-serif;padding:14px 22px;border-radius:999px">${i.asked ? "Open the event" : "Open the invite"}</a></p>
  <p style="font-size:15px;margin:0 0 12px">${esc(ask)}. You don't need an account.</p>
  <p style="font-size:13px;color:#7a766b;margin:28px 0 0">This link is just for you, so please don't share it. If the button doesn't work, paste this into your browser:<br><span style="word-break:break-all">${esc(link)}</span></p>
</div></body></html>`;
  return { subject, text, html };
}

async function sendResend(to: string, m: { subject: string; text: string; html: string }) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM, to: [to], subject: m.subject, text: m.text, html: m.html }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

let smtp: ReturnType<typeof nodemailer.createTransport> | null = null;
async function sendSmtp(to: string, m: { subject: string; text: string; html: string }) {
  const port = Number(Deno.env.get("SMTP_PORT") ?? 465);
  smtp ??= nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465,
    auth: { user: Deno.env.get("SMTP_USER"), pass: Deno.env.get("SMTP_PASS") },
  });
  await smtp.sendMail({ from: FROM, to, subject: m.subject, text: m.text, html: m.html });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.is_anonymous) return json({ error: "Sign in first" }, 401);

    const body = await req.json().catch(() => ({}));
    const ids = Array.isArray(body.invite_ids) ? body.invite_ids.filter((x: unknown) => typeof x === "string").slice(0, 50) : [];
    if (!ids.length) return json({ error: "No invites to send" }, 400);

    const provider = RESEND_KEY ? "resend" : SMTP_HOST ? "smtp" : null;
    if (!provider || !FROM) return json({ configured: false, sent: [], skipped: ids, failed: [] });

    const { data, error } = await supabase.rpc("invite_email_payload", { p_ids: ids });
    if (error) return json({ error: error.message }, 400);
    const base = appUrl(body.app_url);
    const sent: string[] = [], skipped: string[] = [], failed: { id: string; error: string }[] = [];
    for (const i of (data ?? []) as Invite[]) {
      if (i.emailed_at && Date.now() - new Date(i.emailed_at).getTime() < RESEND_AGAIN_AFTER_MS) { skipped.push(i.id); continue; }
      try {
        const m = message(i, base);
        if (provider === "resend") await sendResend(i.email, m); else await sendSmtp(i.email, m);
        sent.push(i.id);
      } catch (e) {
        console.error("invite email failed", i.id, e);
        failed.push({ id: i.id, error: "Couldn't send" });
      }
    }
    if (sent.length) await supabase.rpc("mark_invites_emailed", { p_ids: sent });
    return json({ configured: true, sent, skipped, failed });
  } catch (e) {
    console.error(e);
    return json({ error: "Something went wrong sending invites" }, 500);
  }
});
