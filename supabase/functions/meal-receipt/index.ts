// Meal receipt: reads a restaurant, takeout or delivery receipt (or an order confirmation
// screenshot) and returns the place, date, items and amounts for the person to check and edit.
// Kept apart from ai-chef so each can be deployed on its own. Calls Claude with the
// ANTHROPIC_API_KEY secret, acting as the signed-in user so Storage RLS applies.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk";

const MODEL = "claude-opus-5-5";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const money = { type: ["number", "null"] };
const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_receipt", "place", "date", "kind", "meal_type", "items", "subtotal", "tax", "tip", "total"],
  properties: {
    is_receipt: { type: "boolean" },
    place: { type: "string" },
    date: { type: "string" },
    kind: { type: "string", enum: ["dine_in", "takeout", "delivery", "unknown"] },
    meal_type: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack", "unknown"] },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "price"],
        properties: { name: { type: "string" }, quantity: { type: "integer" }, price: money },
      },
    },
    subtotal: money, tax: money, tip: money, total: money,
  },
};

function bytesToBase64(bytes: Uint8Array) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (!Deno.env.get("ANTHROPIC_API_KEY")) {
      return json({ error: "AI is not configured yet: add the ANTHROPIC_API_KEY secret in Supabase." }, 503);
    }
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user || user.is_anonymous) return json({ error: "Please sign in with an account." }, 401);

    const body = await req.json();
    const household = String(body.household_id ?? "");
    const path = String(body.path ?? "");
    if (!household || !path.startsWith(`${household}/`)) return json({ error: "Bad photo path" }, 400);
    const { data: file, error } = await supabase.storage.from("receipts").download(path);
    if (error || !file) return json({ error: "Could not read photo" }, 404);
    const mediaType = (file.type || "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
    const b64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));

    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
    const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: "You read restaurant, takeout and delivery receipts accurately. You never guess numbers that are not printed.",
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
          { type: "text", text: `Today is ${today}. This should be a receipt or order confirmation from a restaurant, cafe, takeout or delivery app.
Set is_receipt false if it is not one, and leave the rest empty.
place: the restaurant's name as printed (not the delivery app's name when the restaurant is shown).
date: the order date as YYYY-MM-DD, or "" if not shown.
kind: delivery if a delivery app or delivery fee appears, takeout for pickup or to-go orders, dine_in for table or server receipts, otherwise unknown.
meal_type: from the order time if shown (before 11am breakfast, 11am-4pm lunch, after 4pm dinner), otherwise unknown.
items: each food or drink line with a short plain name, the quantity (1 if not shown) and the line price in dollars. Leave out fees, tax, tip and discounts.
subtotal, tax, tip, total: dollar amounts as printed, or null when not printed. Count delivery and service fees in total only.` },
        ],
      }],
    } as any);
    if (res.stop_reason === "refusal") throw new Error("The receipt reader declined this photo.");
    const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
    return json(JSON.parse(text));
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
