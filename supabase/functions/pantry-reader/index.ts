// Pantry reader: turns receipts and spoken words into grocery items for someone to check.
//
// From the app (the person's own session):
//   POST { action: "receipt", household_id, text }                       a pasted e-receipt or order email
//   POST { action: "receipt", household_id, file: base64, media_type }   a receipt photo, screenshot or PDF
//     -> { is_receipt, store, purchased_on, items: [{ wrote, name, quantity, category, shelf_life_days, brand, price }] }
//   POST { action: "voice", household_id, text, page: "pantry" | "list" }  what the phone's dictation heard
//     -> { items: [{ name, quantity, to: "pantry" | "list" }] }
//
// From Resend inbound email (svix-signed webhook): an e-receipt forwarded to receipts+<code>@<domain>.
// The code says which household it's for; the receipt is read and left in receipt_inbox for someone in
// that household to check. Nothing is ever added to a pantry without a person tapping Add.
//
// Secrets: ANTHROPIC_API_KEY; for forwarding also RESEND_API_KEY and RESEND_WEBHOOK_SECRET (whsec_...).
// verify_jwt is off because the webhook has no Supabase session; app calls are checked with getUser().
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

// Small and cheap first; if it errors or declines, the same request goes once to the bigger model.
const MODEL = "claude-haiku-5-5";
const BACKUP_MODEL = "claude-opus-5-5";
const MAX_TEXT = 60_000;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
class UserError extends Error {}

const CATEGORIES = ["produce", "fruit", "dairy", "meat", "seafood", "bakery", "pantry", "frozen", "deli", "drinks", "other"];
const RECEIPT_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["is_receipt", "store", "purchased_on", "items"],
  properties: {
    is_receipt: { type: "boolean" },
    store: { type: "string" },
    purchased_on: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        required: ["wrote", "name", "quantity", "category", "shelf_life_days", "brand", "price"],
        properties: {
          wrote: { type: "string" },
          name: { type: "string" },
          quantity: { type: "string" },
          category: { type: "string", enum: CATEGORIES },
          shelf_life_days: { type: "integer" },
          brand: { type: "string" },
          price: { type: "number" },
        },
      },
    },
  },
};
const VOICE_SCHEMA = {
  type: "object", additionalProperties: false, required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["name", "quantity", "to"],
        properties: { name: { type: "string" }, quantity: { type: "string" }, to: { type: "string", enum: ["pantry", "list"] } },
      },
    },
  },
};

const RECEIPT_RULES = `Read this grocery receipt, order confirmation or delivery email (Instacart, Walmart, Amazon Fresh, Whole Foods, Costco, Target, a supermarket till receipt, and so on). It may be a forwarded email with other text around it.
- "is_receipt": false if this isn't a purchase of groceries or household food at all (then return no items). Order confirmations and delivery summaries count.
- "store": the store or service the food came from (e.g. "Whole Foods", "Trader Joe's", "Instacart"); "" if unknown. For Instacart and similar, use the store the shopper bought from when it says (e.g. "Costco via Instacart" -> "Costco").
- "purchased_on": the purchase or delivery date as YYYY-MM-DD, or "".
- One entry per distinct food or drink item actually bought. Skip anything refunded, substituted away, out of stock or not delivered (use the substitute instead when one was delivered). Skip bags, deposits, tips, fees, tax, coupons and totals, and skip non-food things (paper towels, soap, medicine).
- "wrote": the line exactly as printed, abbreviations and all.
- "name": a simple lowercase generic grocery name a home cook would use: "chicken thighs", "bananas", "greek yogurt", "sourdough bread". No brand, no size, no SKU. Expand receipt abbreviations ("ORG BNLS SKNLS CHKN BRST" -> "chicken breast", "GRK YGRT PLN" -> "greek yogurt").
- "quantity": how much in US store units that fit the item ("2 lb", "1 dozen", "1 gallon", "3", "1 bunch", "1 bag", "2 cans"), from the count or weight shown; "" if unclear.
- "category": the closest of the allowed categories.
- "shelf_life_days": typical days it keeps from purchase when stored the usual way (fridge for perishables). Be cautious for fresh meat and fish.
- "brand": the brand if printed and obvious (e.g. "365", "Kirkland Signature", "Chobani"), else "".
- "price": what was paid for that line in US dollars, after any discount or coupon printed right under it (e.g. 3.49). 0 if no price is shown.`;

async function ask(content: Anthropic.ContentBlockParam[], system: string, schema: object) {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const params = {
    max_tokens: 16000,
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  };
  let res: any;
  try {
    res = await client.beta.messages.create({ ...params, model: MODEL } as any);
    if (res.stop_reason === "refusal") { console.log("small model declined, retrying on the backup model"); res = null; }
  } catch (e) {
    console.error("small model failed, retrying on the backup model", e);
  }
  res ??= await client.beta.messages.create({
    ...params, model: BACKUP_MODEL, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
  } as any);
  if (res.stop_reason === "refusal") throw new UserError("We couldn't read that.");
  return JSON.parse(res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join(""));
}

// What this household's receipts have called things before, so the AI gets them right next time.
async function hints(db: SupabaseClient, household: string) {
  const { data } = await db.from("receipt_names").select("store, wrote, name").eq("household_id", household)
    .order("updated_at", { ascending: false }).limit(300);
  if (!data?.length) return "";
  return "\n\nThis household has fixed these receipt lines before. Use the same names when the same wording appears:\n" +
    data.map((r) => `- ${r.store ? `[${r.store}] ` : ""}${r.wrote} -> ${r.name}`).join("\n");
}

export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n").replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

async function readReceipt(db: SupabaseClient, household: string, input: { text?: string; file?: string; media_type?: string }) {
  const extra = await hints(db, household);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  const content: Anthropic.ContentBlockParam[] = [];
  if (input.file) {
    if (input.media_type === "application/pdf") {
      content.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: input.file } } as any);
    } else {
      content.push({ type: "image", source: { type: "base64", media_type: input.media_type as "image/jpeg", data: input.file } });
    }
  } else {
    content.push({ type: "text", text: `<receipt>\n${input.text!.slice(0, MAX_TEXT)}\n</receipt>` });
  }
  content.push({ type: "text", text: `Today is ${today}.\n${RECEIPT_RULES}${extra}` });
  const out = await ask(content, "You read grocery receipts and order emails accurately and never invent items.", RECEIPT_SCHEMA);
  out.items = (out.items ?? []).filter((i: any) => i.name?.trim()).slice(0, 150);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(out.purchased_on)) out.purchased_on = "";
  return out;
}

async function readVoice(text: string, page: "pantry" | "list") {
  return await ask([{ type: "text", text: `<heard>\n${text.slice(0, 4000)}\n</heard>
This is what a phone's dictation heard someone say while on the ${page === "list" ? "market (shopping) list" : "pantry"} page of a kitchen app. Turn it into grocery items.
- "name": simple lowercase generic name ("ground beef", "eggs", "baby spinach"); fix obvious dictation mistakes ("bread crumbs", not "bed crumbs").
- "quantity": the amount said, in US kitchen or store units ("2 lb", "1 dozen", "half a bag" -> "1/2 bag", "3"), else "".
- "to": "list" if they said they need, are out of, or want to buy it, or said "add to the list"; "pantry" if they have it, bought it or are putting it away. When they don't say, use "${page}".
- Split "milk eggs and two pounds of chicken" into three items. Ignore filler words, and ignore anything that isn't food or a household grocery.` }],
    "You turn spoken grocery notes into a clean item list.", VOICE_SCHEMA);
}

// ---------------------------------------------------------------------------------------------
// Resend inbound webhook (signed with svix headers)
// ---------------------------------------------------------------------------------------------
function b64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export async function svixValid(secret: string, id: string, ts: string, sigHeader: string, body: string, now = Date.now()) {
  if (!id || !ts || !sigHeader) return false;
  if (Math.abs(now / 1000 - Number(ts)) > 5 * 60) return false;          // replay window
  const key = await crypto.subtle.importKey("raw", b64ToBytes(secret.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  const expected = btoa(String.fromCharCode(...mac));
  return sigHeader.split(" ").some((part) => {
    const [v, sig] = part.split(",");
    if (v !== "v1" || !sig || sig.length !== expected.length) return false;
    let d = 0;
    for (let i = 0; i < sig.length; i++) d |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    return d === 0;
  });
}

export function codeFrom(addresses: string[]) {
  for (const a of addresses) {
    const m = String(a).toLowerCase().match(/receipts\+([0-9a-f]{12})@/);
    if (m) return m[1];
  }
  return null;
}

async function inbound(req: Request) {
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  const key = Deno.env.get("RESEND_API_KEY");
  if (!secret || !key) return json({ error: "Forwarding isn't set up" }, 503);
  const raw = await req.text();
  const ok = await svixValid(secret, req.headers.get("svix-id") ?? "", req.headers.get("svix-timestamp") ?? "",
    req.headers.get("svix-signature") ?? "", raw);
  if (!ok) return json({ error: "Bad signature" }, 401);
  const event = JSON.parse(raw);
  if (event.type !== "email.received") return json({ ignored: event.type });
  const d = event.data ?? {};
  const code = codeFrom([...(d.to ?? []), ...(d.received_for ?? []), ...(d.cc ?? [])]);
  if (!code) return json({ ignored: "no receipts address" });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: household } = await admin.rpc("receipt_household", { p_code: code });
  if (!household) return json({ ignored: "unknown code" });   // 200 so Resend doesn't retry

  const r = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(d.email_id)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!r.ok) throw new Error(`Resend ${r.status}`);
  const email = await r.json();
  const text = (email.text?.trim() || htmlToText(email.html ?? "")).slice(0, MAX_TEXT);
  const sender = String(email.from ?? d.from ?? "").slice(0, 200);
  const subject = String(email.subject ?? d.subject ?? "").slice(0, 200);

  let out = { is_receipt: false, store: "", purchased_on: "", items: [] as unknown[] };
  if (text) out = await readReceipt(admin, household, { text: `Subject: ${subject}\nFrom: ${sender}\n\n${text}` });
  // Not a receipt (or nothing found) still lands in the inbox with the start of the email, so a
  // forwarding confirmation code (Gmail sends one when you set up auto-forwarding) can be read in the app.
  const { error } = await admin.from("receipt_inbox").insert({
    household_id: household, store: out.store?.slice(0, 80) || null, sender, subject,
    purchased_on: out.purchased_on || null, items: out.is_receipt ? out.items : [],
    note: out.is_receipt && out.items.length ? null : text.slice(0, 1000) || null,
  });
  if (error) throw error;
  return json({ ok: true });
}

// ---------------------------------------------------------------------------------------------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    if (!Deno.env.get("ANTHROPIC_API_KEY")) return json({ error: "AI is not configured yet." }, 503);
    if (req.headers.get("svix-id")) return await inbound(req);

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user } } = await db.auth.getUser();
    if (!user || user.is_anonymous) return json({ error: "Please sign in with an account." }, 401);
    const body = await req.json().catch(() => ({}));
    const household = String(body.household_id ?? "");
    // Members only: the household row is visible to its members alone.
    const { data: member } = await db.from("households").select("id").eq("id", household).maybeSingle();
    if (!member) return json({ error: "Not your household" }, 403);

    if (body.action === "receipt") {
      if (typeof body.file === "string") {
        const type = String(body.media_type ?? "");
        if (!/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(type)) throw new UserError("Use a photo, screenshot or PDF.");
        if (body.file.length * 0.75 > MAX_FILE_BYTES) throw new UserError("That file is too big. Try one under 10 MB.");
        return json(await readReceipt(db, household, { file: body.file, media_type: type }));
      }
      const text = String(body.text ?? "").trim();
      if (text.length < 10) throw new UserError("Paste the whole receipt or order email.");
      return json(await readReceipt(db, household, { text }));
    }
    if (body.action === "voice") {
      const text = String(body.text ?? "").trim();
      if (!text) throw new UserError("We didn't catch anything. Try again.");
      return json(await readVoice(text, body.page === "list" ? "list" : "pantry"));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    if (e instanceof UserError) return json({ error: e.message }, 400);
    console.error(e);
    return json({ error: "Something went wrong reading that" }, 500);
  }
});
