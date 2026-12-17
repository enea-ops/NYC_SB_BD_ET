// Product lookup by barcode, for the pantry's barcode scanner.
//
//   { barcode: "0076808280739" } -> { found, barcode, name, brand, size, ingredients_text, allergens, categories, image_url }
//
// Looks in the shared barcode_products cache first, then asks Open Food Facts (open data, ODbL;
// the app credits it wherever the data is shown) and caches the answer, including "not found",
// so each barcode is asked about at most once a month. Open Food Facts allows 15 product reads a
// minute per address, and every lookup from here shares one address, so the cache matters.
//
// Nothing is added to the pantry here: the app shows the product, the person checks which pantry
// item it is, and saving goes through the add_scanned_item database function.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const OFF_URL = "https://world.openfoodfacts.org/api/v2/product/";
const FIELDS = "code,product_name,product_name_en,generic_name,brands,quantity,ingredients_text,ingredients_text_en,allergens_tags,categories_tags,image_front_small_url";
// Open Food Facts asks every app to name itself.
const USER_AGENT = "ToteAndTable/1.0 (https://enea-ops.github.io/NYC_SB_BD_ET/)";
const FRESH_DAYS = 30;       // re-check a known product after a month
const MISS_DAYS = 3;         // re-check an unknown barcode sooner: people add products to Open Food Facts all the time
const TIMEOUT_MS = 8000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// UPC-A (12 digits) and EAN-13 with a leading zero are the same code: keep one spelling.
export function normalize(raw: string): string | null {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (d.length < 8 || d.length > 14) return null;
  return d.length === 12 ? "0" + d : d;
}

const clean = (s: unknown, max: number) => {
  if (typeof s !== "string") return null;
  const t = s.replace(/\s+/g, " ").trim();
  return t ? t.slice(0, max) : null;
};
const tags = (a: unknown) =>
  Array.isArray(a) ? [...new Set(a.filter((t) => typeof t === "string").map((t: string) => t.replace(/^[a-z]{2}:/, "")))].slice(0, 40) : [];

interface Product {
  barcode: string; found: boolean; name: string | null; brand: string | null; size: string | null;
  ingredients_text: string | null; allergens: string[]; categories: string[]; image_url: string | null;
}

async function fromOFF(code: string): Promise<Product | "busy"> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${OFF_URL}${code}?fields=${FIELDS}`, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: ctl.signal });
    if (res.status === 429 || res.status === 503) return "busy";
    const body = await res.json().catch(() => null);
    const p = body?.product;
    if (!res.ok && res.status !== 404) return "busy";
    if (!p || body?.status === 0) {
      return { barcode: code, found: false, name: null, brand: null, size: null, ingredients_text: null, allergens: [], categories: [], image_url: null };
    }
    const img = clean(p.image_front_small_url, 500);
    return {
      barcode: code, found: true,
      name: clean(p.product_name_en, 200) ?? clean(p.product_name, 200) ?? clean(p.generic_name, 200),
      brand: clean(String(p.brands ?? "").split(",")[0], 200),
      size: clean(p.quantity, 80),
      ingredients_text: clean(p.ingredients_text_en, 4000) ?? clean(p.ingredients_text, 4000),
      allergens: tags(p.allergens_tags),
      categories: tags(p.categories_tags),
      image_url: img && img.startsWith("https://") ? img : null,
    };
  } catch {
    return "busy";
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const userClient = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user || user.is_anonymous) return json({ error: "Please sign in with an account." }, 401);

    const body = await req.json().catch(() => ({}));
    const code = normalize(body?.barcode);
    if (!code) return json({ error: "That barcode doesn't look right: it should be 8 to 14 digits." }, 400);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cached } = await admin.from("barcode_products")
      .select("barcode,found,name,brand,size,ingredients_text,allergens,categories,image_url,fetched_at").eq("barcode", code).maybeSingle();
    if (cached) {
      const age = (Date.now() - new Date(cached.fetched_at).getTime()) / 86400000;
      if (age < (cached.found ? FRESH_DAYS : MISS_DAYS)) {
        const { fetched_at: _, ...p } = cached;
        return json({ ...p, source: cached.found ? "openfoodfacts" : null });
      }
    }

    const p = await fromOFF(code);
    if (p === "busy") {
      // Serve a stale answer rather than nothing.
      if (cached) { const { fetched_at: _, ...rest } = cached; return json({ ...rest, source: cached.found ? "openfoodfacts" : null }); }
      return json({ error: "The product database is busy. Try again in a minute, or type in what it is." }, 503);
    }
    await admin.from("barcode_products").upsert({ ...p, source: "openfoodfacts", fetched_at: new Date().toISOString() });
    return json({ ...p, source: p.found ? "openfoodfacts" : null });
  } catch (e) {
    console.error(e);
    return json({ error: "Couldn't look that up. Try again, or type in what it is." }, 500);
  }
});
