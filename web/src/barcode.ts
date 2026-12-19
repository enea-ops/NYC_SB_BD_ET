// Barcode scanning helpers for the pantry (supabase/migrations/20261231000001_pantry_barcodes.sql).
//
// Reading the barcode: the browser's own BarcodeDetector where it has one (Chrome on Android, some desktops),
// otherwise the barcode-detector ponyfill (ZXing compiled to WebAssembly), which is what iPhones use.
// The WebAssembly file ships with the app and only loads the first time someone scans.
//
// Looking it up: the household's own saved barcodes first, then the product-lookup Edge Function
// (Open Food Facts, cached in barcode_products).
import { supabase, type Ingredient } from "./supabase";
import { nameForms } from "./components/AddItem";
import { parseAmount } from "./storeUnits";

export const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"] as const;

interface Detector { detect(src: ImageBitmapSource): Promise<{ rawValue: string; format: string }[]> }

let detector: Promise<Detector> | null = null;
export function getDetector(): Promise<Detector> {
  if (detector) return detector;
  detector = (async () => {
    const Native = (globalThis as unknown as { BarcodeDetector?: { new(o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
    if (Native) {
      try {
        const have = await Native.getSupportedFormats();
        if (FORMATS.some((f) => have.includes(f))) return new Native({ formats: FORMATS.filter((f) => have.includes(f)) });
      } catch { /* fall through to the ponyfill */ }
    }
    const [{ BarcodeDetector, setZXingModuleOverrides }, wasm] = await Promise.all([
      import("barcode-detector/ponyfill"),
      import("zxing-wasm/reader/zxing_reader.wasm?url"),
    ]);
    setZXingModuleOverrides({ locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm.default : prefix + path) });
    return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
  })();
  detector.catch(() => { detector = null; });
  return detector;
}

// One spelling per code: UPC-A (12 digits) is stored as EAN-13 with a leading zero, like the lookup does.
export function normalizeBarcode(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length < 8 || d.length > 14) return null;
  return d.length === 12 ? "0" + d : d;
}

// GTIN check digit, so a mistyped code is caught before it's looked up. UPC-E (8 digits starting with 0 or 1)
// is skipped: its check digit belongs to the expanded code.
export function checkDigitOk(code: string): boolean {
  if (code.length === 8 && /^[01]/.test(code)) return true;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

export interface Product {
  barcode: string; found: boolean; name: string | null; brand: string | null; size: string | null;
  ingredients_text: string | null; allergens: string[]; categories: string[]; image_url: string | null;
  source: "openfoodfacts" | null;
  // From the household's own saved barcodes: the pantry item it was added as last time
  saved_as?: string | null;
}

export async function lookUp(householdId: string, code: string): Promise<Product> {
  const { data: mine } = await supabase.from("household_barcodes")
    .select("product_name,brand,size,ingredients_text,ingredients(name)").eq("household_id", householdId).eq("barcode", code).maybeSingle();
  const { data, error } = await supabase.functions.invoke("product-lookup", { body: { barcode: code } });
  let p: Product | null = null;
  if (error) {
    if (!mine) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? "Couldn’t look that up. Type in what it is instead.");
  } else p = data as Product;
  if (!mine) return p!;
  const m = mine as unknown as { product_name: string | null; brand: string | null; size: string | null; ingredients_text: string | null; ingredients: { name: string } | null };
  return {
    barcode: code, found: true, allergens: p?.allergens ?? [], categories: p?.categories ?? [], image_url: p?.image_url ?? null,
    source: p?.found ? "openfoodfacts" : null,
    name: m.product_name ?? p?.name ?? null, brand: m.brand ?? p?.brand ?? null, size: m.size ?? p?.size ?? null,
    ingredients_text: m.ingredients_text ?? p?.ingredients_text ?? null, saved_as: m.ingredients?.name ?? null,
  };
}

// Which pantry item a product most likely is: the longest catalog name (or other name for it) found as whole
// words in the product name ("Barilla Spaghetti No. 5" -> spaghetti), else the most specific Open Food Facts
// category that is a catalog name ("whole-milks" -> whole milk).
export function guessItem(ctx: { catalog: Ingredient[]; aliases: Record<string, number> }, p: Pick<Product, "name" | "categories">): string | null {
  const names = new Map<string, string>();
  const byId = new Map(ctx.catalog.map((i) => [i.id, i.name]));
  for (const i of ctx.catalog) names.set(i.name.toLowerCase(), i.name);
  for (const [a, id] of Object.entries(ctx.aliases)) { const n = byId.get(id); if (n && !names.has(a)) names.set(a, n); }

  const title = ` ${(p.name ?? "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim()} `;
  let best: string | null = null; let bestLen = 0;
  if (title.trim()) {
    for (const [key, name] of names) {
      if (key.length <= bestLen || key.length < 3) continue;
      if (nameForms(key).some((f) => title.includes(` ${f} `))) { best = name; bestLen = key.length; }
    }
  }
  if (best) return best;
  for (const c of [...p.categories].reverse()) {
    const words = c.replace(/-/g, " ");
    for (const f of nameForms(words)) { const hit = names.get(f); if (hit) return hit; }
  }
  return null;
}

// "16 oz (454 g)" -> amount 16, unit oz. Only US units the pantry uses; anything else is left blank.
export function sizeToQty(size: string | null): { amount: string; unit: string | null } {
  const m = (size ?? "").toLowerCase().match(/(\d+(?:\.\d+)?)\s*(fl\.? ?oz|oz|lbs?|gal(?:lons?)?|qt|quarts?|pints?|pt)\b/);
  if (!m || parseAmount(m[1]) === null) return { amount: "", unit: null };
  const u = m[2].replace(/\./g, "");
  const unit = /^fl ?oz$/.test(u) ? "fl oz" : u === "oz" ? "oz" : /^lbs?$/.test(u) ? "lb" : /^gal/.test(u) ? "gallon" : /^(qt|quart)/.test(u) ? "quart" : "pint";
  return { amount: m[1], unit };
}

// Open Food Facts allergen tags -> the app's allergen slugs (public.allergens), to warn about the person's own.
const ALLERGEN: Record<string, string[]> = {
  peanuts: ["peanut"], nuts: ["tree_nut"], milk: ["milk"], eggs: ["egg"], soybeans: ["soy"], gluten: ["wheat", "gluten"],
  fish: ["fish"], crustaceans: ["shellfish"], molluscs: ["shellfish"], "sesame-seeds": ["sesame"],
};
const LABEL: Record<string, string> = {
  peanuts: "peanuts", nuts: "tree nuts", milk: "milk", eggs: "eggs", soybeans: "soy", gluten: "gluten",
  fish: "fish", crustaceans: "shellfish", molluscs: "shellfish", "sesame-seeds": "sesame", mustard: "mustard",
  celery: "celery", lupin: "lupin", "sulphur-dioxide-and-sulphites": "sulfites",
};
export function allergenInfo(tags: string[], avoid: string[]) {
  const labels = [...new Set(tags.map((t) => LABEL[t]).filter(Boolean))];
  const clash = [...new Set(tags.filter((t) => ALLERGEN[t]?.some((a) => avoid.includes(a))).map((t) => LABEL[t]))];
  return { labels, clash };
}
