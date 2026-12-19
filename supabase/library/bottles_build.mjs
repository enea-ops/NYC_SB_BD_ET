// Turns the starter list plus the JSON that bottles_fetch.mjs saved (if any) into a seed migration for the Bottles directory:
//   supabase/migrations/20270105000002_bottle_directory_seed.sql
// Upserts only (no deletes), so it can be re-run after a refresh. Usage:
//   node supabase/library/bottles_build.mjs [data dir] [out file]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import STARTER from "./bottle_producers_starter.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = process.argv[2] ?? join(HERE, "bottle-data");
const OUT = process.argv[3] ?? join(HERE, "..", "migrations", "20270105000002_bottle_directory_seed.sql");

const read = (f) => (existsSync(join(DATA, f)) ? JSON.parse(readFileSync(join(DATA, f), "utf8")) : []);
const q = (v) => (v == null || v === "" ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const clip = (s, n) => (s == null ? null : String(s).replace(/\s+/g, " ").trim().slice(0, n) || null);

// "JIM BEAM WHITE" -> "Jim Beam White" (Iowa's list is all capitals)
const SMALL = new Set(["and", "of", "the", "de", "la", "le", "du", "di", "da", "y", "en"]);
function tidy(s) {
  if (!s) return s;
  if (s !== s.toUpperCase()) return s.trim();
  return s.toLowerCase().trim().split(/\s+/).map((w, i) => {
    if (i > 0 && SMALL.has(w)) return w;
    if (/^(xo|vs|vsop|ipa|usa|uk|st\.?|ltd|llc|inc)$/i.test(w)) return w.length <= 4 && !/^(st\.?|ltd|llc|inc)$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1);
    return w.replace(/^([("'-]*)(\p{L})/u, (_, p, c) => p + c.toUpperCase()).replace(/(['’])S\b/g, "$1s").replace(/^(O|D|Mc)(['’]?)(\p{Ll})/u, (_, a, b, c) => a + b + c.toUpperCase());
  }).join(" ");
}

const RULES = [
  [/bourbon/, "bourbon"], [/\brye\b/, "rye"], [/scotch|single malt|blended malt/, "scotch"], [/irish/, "irish_whiskey"],
  [/japanese/, "japanese_whisky"], [/whisk/, "other_whiskey"], [/mezcal/, "mezcal"], [/tequila/, "tequila"], [/\brum/, "rum"],
  [/\bgin\b|gins\b/, "gin"], [/vodka/, "vodka"], [/brand(y|ies)|cognac|armagnac|calvados|pisco|grappa/, "brandy"],
  [/liqueur|cordial|schnapps|amaro|triple sec|creme|cr[eè]me|vermouth|aperitif|bitters/, "liqueur"],
  [/wine/, "red_wine"], [/sake/, "sake"], [/cider/, "cider"], [/beer|ale\b|lager/, "beer"],
];
const kindOf = (t) => { const s = (t ?? "").toLowerCase(); for (const [re, k] of RULES) if (re.test(s)) return k; return "other_spirit"; };

// GTIN check digit (UPC-A kept as 13 digits with a leading 0, the same as the pantry scanner)
function barcode(raw) {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (d.length < 8 || d.length > 14 || /^0+$/.test(d)) return null;
  const code = d.length === 12 ? "0" + d : d;
  const digits = code.split("").map(Number);
  const check = digits.pop();
  const sum = digits.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check ? code : null;
}

const pick = (row, ...names) => { for (const n of names) if (row[n] != null && row[n] !== "") return row[n]; return null; };
const int = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

// ---- producers ----
const producers = new Map(); // family|lower(name) -> producer
function addProducer(p) {
  const key = `${p.family}|${p.name.toLowerCase()}`;
  const had = producers.get(key);
  if (!had) producers.set(key, p);
  else if (!had.wikidata_id && p.wikidata_id) producers.set(key, { ...had, wikidata_id: p.wikidata_id, country: had.country ?? p.country, region: had.region ?? p.region });
}
for (const [name, family, country, region] of STARTER) addProducer({ name, family, country, region, wikidata_id: null, source_id: "tote-and-table" });
const usedQ = new Set();
for (const w of read("wikidata_producers.json")) {
  const name = clip(w.name, 200);
  if (!name || usedQ.has(w.wikidata_id) || !/^Q\d+$/.test(w.wikidata_id)) continue;
  usedQ.add(w.wikidata_id);
  addProducer({ name, family: w.family, country: clip(w.country, 80), region: clip(w.region, 120), wikidata_id: w.wikidata_id, source_id: "wikidata" });
}

// ---- Iowa spirits ----
const products = [];
const refs = new Set();
const seenCodes = new Set();
for (const r of read("iowa_products.json")) {
  const ref = clip(pick(r, "item_number", "itemno", "item_no", "item"), 80);
  const name = clip(tidy(pick(r, "item_description", "im_desc", "description", "itemdescription")), 200);
  if (!ref || !name || refs.has(ref)) continue;
  refs.add(ref);
  const vendor = clip(tidy(pick(r, "vendor_name", "vendor", "vendorname")), 200);
  if (vendor) addProducer({ name: vendor, family: "spirit", country: null, region: null, wikidata_id: null, source_id: "iowa-abd" });
  let code = barcode(pick(r, "upc", "upc_code"));
  if (code && seenCodes.has(code)) code = null; else if (code) seenCodes.add(code);
  products.push({
    ref, name, producer: vendor, kind: (() => { const c = kindOf(pick(r, "category_name", "category")); return c === "other_spirit" ? kindOf(name) : c; })(),
    size_ml: int(pick(r, "bottle_volume_ml", "bottle_size", "volume"), 20, 20000),
    proof: (() => { const n = Number(pick(r, "proof")); return Number.isFinite(n) && n > 0 && n <= 200 ? Math.round(n * 10) / 10 : null; })(),
    age_years: int(pick(r, "age"), 1, 100), barcode: code,
  });
}

// ---- SQL ----
const lines = [
  "-- Bottles directory seed, generated by supabase/library/bottles_build.mjs from supabase/library/bottle-data/.",
  "-- Wikidata (CC0) wineries, distilleries, breweries and cideries; Iowa Liquor Products (CC BY 4.0) spirits.",
  "-- Upserts only, so it can be re-run after a refresh.",
  "",
];
const prods = [...producers.values()];
for (let i = 0; i < prods.length; i += 1000) {
  lines.push("insert into public.bottle_producers(name, family, country, region, wikidata_id, source_id) values");
  lines.push(prods.slice(i, i + 1000).map((p) => `  (${q(p.name)}, ${q(p.family)}, ${q(p.country)}, ${q(p.region)}, ${q(p.wikidata_id)}, ${q(p.source_id)})`).join(",\n"));
  lines.push("on conflict (family, name) do update set country = coalesce(excluded.country, bottle_producers.country),");
  lines.push("  region = coalesce(excluded.region, bottle_producers.region), wikidata_id = coalesce(bottle_producers.wikidata_id, excluded.wikidata_id);");
  lines.push("");
}
for (let i = 0; i < products.length; i += 1000) {
  lines.push("insert into public.bottle_products(producer_id, name, kind, size_ml, proof, age_years, barcode, source_id, source_ref)");
  lines.push("select pr.id, v.name, v.kind, v.size_ml, v.proof, v.age_years, v.barcode, 'iowa-abd', v.ref from (values");
  lines.push(products.slice(i, i + 1000).map((p) => `  (${q(p.ref)}, ${q(p.name)}, ${q(p.producer)}, ${q(p.kind)}, ${p.size_ml ?? "null"}::int, ${p.proof ?? "null"}::numeric, ${p.age_years ?? "null"}::smallint, ${q(p.barcode)})`).join(",\n"));
  lines.push(") as v(ref, name, producer, kind, size_ml, proof, age_years, barcode)");
  lines.push("left join public.bottle_producers pr on pr.family = 'spirit' and pr.name = v.producer");
  lines.push("on conflict (source_id, source_ref) do update set producer_id = excluded.producer_id, name = excluded.name, kind = excluded.kind,");
  lines.push("  size_ml = excluded.size_ml, proof = excluded.proof, age_years = excluded.age_years, barcode = excluded.barcode;");
  lines.push("");
}
writeFileSync(OUT, lines.join("\n"));
console.log(`${prods.length} producers (${prods.filter((p) => p.wikidata_id).length} from Wikidata), ${products.length} Iowa bottles (${products.filter((p) => p.barcode).length} with a barcode) -> ${OUT}`);
