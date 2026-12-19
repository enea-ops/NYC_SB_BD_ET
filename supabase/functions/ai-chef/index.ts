// AI Chef: recipe ideas that use up fresh pantry food first + receipt/fridge photo, shopping list and bottle label scanning.
// Runs on Supabase Edge Functions; calls Claude with the ANTHROPIC_API_KEY secret.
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

const RECIPE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["recipes"],
  properties: {
    recipes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["title", "description", "meal_type", "audiences", "minutes", "servings", "emoji", "ingredients", "steps", "uses_expiring", "why"],
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          meal_type: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
          audiences: { type: "array", items: { type: "string", enum: ["adults", "kids", "toddlers", "infants"] } },
          minutes: { type: "integer" },
          servings: { type: "integer" },
          emoji: { type: "string" },
          ingredients: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["name", "quantity"],
              properties: { name: { type: "string" }, quantity: { type: "string" } },
            },
          },
          steps: { type: "array", items: { type: "string" } },
          uses_expiring: { type: "array", items: { type: "string" } },
          why: { type: "string" },
        },
      },
    },
  },
};

const SCAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "category", "shelf_life_days"],
        properties: {
          name: { type: "string" },
          quantity: { type: "string" },
          category: { type: "string" },
          shelf_life_days: { type: "integer" },
        },
      },
    },
  },
};

// A shopping list someone wrote or printed: each line as written, plus a generic item name and the amount.
const LIST_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "wrote", "crossed_off"],
        properties: {
          name: { type: "string" },
          quantity: { type: "string" },
          wrote: { type: "string" },
          crossed_off: { type: "boolean" },
        },
      },
    },
  },
};

// A wine, beer or spirits label: what the bottle is, read off the front (and back, if shown).
const KINDS = ["red_wine", "white_wine", "rose_wine", "sparkling_wine", "dessert_wine", "bourbon", "rye", "scotch", "irish_whiskey",
  "japanese_whisky", "other_whiskey", "tequila", "mezcal", "rum", "gin", "vodka", "brandy", "liqueur", "other_spirit", "beer", "cider",
  "sake", "other"];
const LABEL_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["is_label", "name", "producer", "kind", "style", "vintage", "age_years", "region", "country", "abv", "size_ml"],
  properties: {
    is_label: { type: "boolean" },
    name: { type: "string" },
    producer: { type: "string" },
    kind: { type: "string", enum: KINDS },
    style: { type: "string" },
    vintage: { anyOf: [{ type: "integer" }, { type: "null" }] },
    age_years: { anyOf: [{ type: "integer" }, { type: "null" }] },
    region: { type: "string" },
    country: { type: "string" },
    abv: { anyOf: [{ type: "number" }, { type: "null" }] },
    size_ml: { anyOf: [{ type: "integer" }, { type: "null" }] },
  },
};

async function askClaude(content: Anthropic.ContentBlockParam[], system: string, schema: object) {
  const client = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    system,
    messages: [{ role: "user", content }],
  } as any);
  if (res.stop_reason === "refusal") throw new Error("The AI chef declined this request.");
  const text = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  return JSON.parse(text);
}

function bytesToBase64(bytes: Uint8Array) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    if (!Deno.env.get("ANTHROPIC_API_KEY")) {
      return json({ error: "AI is not configured yet: add the ANTHROPIC_API_KEY secret in Supabase." }, 503);
    }
    // Act as the signed-in user so RLS applies to everything we read.
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user }, error: authErr } = await supabase.auth.getUser();
    if (authErr || !user || user.is_anonymous) return json({ error: "Please sign in with an account." }, 401);

    const body = await req.json();
    const household = body.household_id as string;

    if (body.action === "suggest") {
      const [{ data: pantry }, { data: list }] = await Promise.all([
        supabase.from("pantry_items").select("quantity, created_at, ingredients(name, perishable)").eq("household_id", household).order("created_at"),
        supabase.from("shopping_items").select("ingredients(name)").eq("household_id", household),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const pantryLines = (pantry ?? []).map((p: any) =>
        `- ${p.ingredients?.name}${p.quantity ? ` (${p.quantity})` : ""}${p.ingredients?.perishable ? ", fresh" : ""}, added ${String(p.created_at).slice(0, 10)}`).join("\n") || "(empty)";
      const listLines = (list ?? []).map((s: any) => `- ${s.ingredients?.name}`).join("\n") || "(empty)";
      const prompt = `Today is ${today}.
Pantry:
${pantryLines}

Shopping list (about to be bought):
${listLines}

Meal: ${body.meal_type || "any"}. Cooking for: ${body.audience || "adults"}.
${body.notes ? `Extra requests: ${body.notes}` : ""}

Suggest 3 recipes. Prioritise fresh (perishable) pantry items, oldest first, so nothing is wasted, then other pantry items, then list items. Put the pantry items each recipe uses up in "uses_expiring". Keep extra purchases to a minimum. Use simple lowercase ingredient names (e.g. "spinach", "eggs") and US kitchen measures for quantities (cups, tbsp, tsp, oz, lb, or a count such as "2 eggs"). For toddlers and infants follow age-appropriate guidance (no honey under 12 months, no whole nuts, soft textures, low salt). "why" is one short sentence on how it reduces waste.`;
      const out = await askClaude([{ type: "text", text: prompt }],
        "You are a practical home cook and family nutrition assistant who helps households cut food waste.", RECIPE_SCHEMA);
      return json(out);
    }

    if (body.action === "scan" || body.action === "scan_list" || body.action === "scan_label") {
      const path = body.path as string;
      if (!path?.startsWith(`${household}/`)) return json({ error: "Bad photo path" }, 400);
      const { data: file, error } = await supabase.storage.from("receipts").download(path);
      if (error || !file) return json({ error: "Could not read photo" }, 404);
      const mediaType = (file.type || "image/jpeg") as "image/jpeg" | "image/png" | "image/webp";
      const b64 = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
      if (body.action === "scan_label") {
        const out = await askClaude([
          { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
          { type: "text", text: `This is a photo of a bottle or its label: wine, spirits, beer, cider or sake. Read what is printed; do not guess what isn't there. Give: "is_label", false if the picture is not a drink bottle or label; "name", the bottle's name as a shopper would say it (e.g. "Small Batch Bourbon", "Dry Riesling", "Reposado"), without the producer; "producer", the winery, distillery or brand; "kind", the closest kind from the list; "style", the grape, blend, cask or mash bill if printed (e.g. "Pinot Noir", "bottled in bond", "sherry cask"), else ""; "vintage", the harvest year for wine, else null; "age_years", a stated age for spirits (e.g. 12 for "12 Year Old"), else null; "region" and "country" if printed or certain from an official appellation (e.g. "Napa Valley", "Kentucky", "Islay"), else ""; "abv", the alcohol percentage (convert proof to ABV by halving), else null; "size_ml", the bottle size in milliliters (750 for 75 cl, 1750 for 1.75 L), else null.` },
        ], "You read wine, beer and spirits labels accurately and never invent details.", LABEL_SCHEMA);
        return json(out);
      }
      if (body.action === "scan_list") {
        const out = await askClaude([
          { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
          { type: "text", text: `This is a photo or screenshot of a shopping list: handwritten on paper, printed, on a whiteboard or fridge note, or typed in a phone app. Read every line in order. For each thing to buy give: "wrote", the line exactly as written (fix nothing); "name", a simple lowercase generic grocery name (e.g. "ground beef", "paper towels", "spaghetti"; drop brand names and sizes, expand abbreviations like "OJ" to "orange juice" and fix spelling); "quantity", the amount written in US store units if any (e.g. "2 lb", "1 dozen", "3", "1 gallon"), else ""; and "crossed_off", true if the line is struck through, ticked or checked off. Split lines that list several things ("eggs + milk") into separate items. Include non-food household items too. Skip headings, dates, store names and doodles. If the picture is not a shopping list, return no items.` },
        ], "You read shopping lists, including messy handwriting, accurately.", LIST_SCHEMA);
        return json(out);
      }
      const out = await askClaude([
        { type: "image", source: { type: "base64", media_type: mediaType, data: b64 } },
        { type: "text", text: `This is a grocery receipt or a photo of food in a fridge or pantry. List each distinct food item. Use simple lowercase generic names (e.g. "strawberries", not brand names or SKU codes), a quantity if visible in US store units that fit the item (e.g. "1 dozen" eggs, "1 gallon" milk, "2 lb" chicken, "1 bunch" cilantro, "1 can", "1 jar"), a category (produce, fruit, dairy, meat, seafood, bakery, pantry, frozen, deli, other), and a typical shelf life in days from today for how it is normally stored. Skip non-food items.` },
      ], "You extract grocery items from photos accurately.", SCAN_SCHEMA);
      return json(out);
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
