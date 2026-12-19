// Fetches the open lists behind Recipes > Bottles > Directory and saves them as JSON in supabase/library/bottle-data/.
// Needs query.wikidata.org and data.iowa.gov to be reachable. Then `node supabase/library/bottles_build.mjs`
// turns the JSON into a seed migration.
//  - Wikidata (CC0): wineries, distilleries, breweries and cideries, with country and region.
//  - Iowa Alcoholic Beverages Division, Iowa Liquor Products (CC BY 4.0): spirits sold in Iowa, with size, proof, age, UPC.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "bottle-data");
mkdirSync(OUT, { recursive: true });
const UA = "ToteAndTable-bottle-directory/1.0 (https://github.com/enea-ops/NYC_SB_BD_ET)";
const log = [];
const say = (...a) => { const s = a.join(" "); console.log(s); log.push(s); };
const get = (url, headers = {}) => fetch(url, { headers: { "user-agent": UA, ...headers }, redirect: "follow" });

// ---- Wikidata ----
const CLASSES = { winery: "wine", distillery: "spirit", brewery: "beer_cider", cidery: "beer_cider" };
async function wikidata() {
  const out = [];
  for (const [label, family] of Object.entries(CLASSES)) {
    const q = `
SELECT ?item ?itemLabel ?countryLabel ?placeLabel WHERE {
  ?cls rdfs:label "${label}"@en .
  ?item wdt:P31/wdt:P279* ?cls .
  ?item rdfs:label ?en . FILTER(LANG(?en) = "en")
  OPTIONAL { ?item wdt:P17 ?country . }
  OPTIONAL { ?item wdt:P131 ?place . }
  FILTER NOT EXISTS { ?item wdt:P576 ?dissolved . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}`;
    const r = await get("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q), { accept: "application/sparql-results+json" });
    if (!r.ok) { say(`wikidata ${label}: HTTP ${r.status}`); continue; }
    const j = await r.json();
    const seen = new Map();
    for (const b of j.results.bindings) {
      const id = b.item.value.split("/").pop();
      const name = b.itemLabel?.value;
      if (seen.has(id) || !name || /^Q\d+$/.test(name)) continue; // several regions: keep the first
      seen.set(id, { wikidata_id: id, name, family, country: b.countryLabel?.value ?? null, region: b.placeLabel?.value ?? null });
    }
    say(`wikidata ${label}: ${seen.size} items`);
    out.push(...seen.values());
  }
  writeFileSync(join(OUT, "wikidata_producers.json"), JSON.stringify(out));
}

// ---- Iowa Liquor Products (Socrata API on data.iowa.gov) ----
async function iowa() {
  const rows = [];
  for (let offset = 0; ; offset += 50000) {
    const r = await get(`https://data.iowa.gov/resource/gckp-fe7r.json?$limit=50000&$offset=${offset}&$order=:id`);
    if (!r.ok) { say(`iowa: HTTP ${r.status} at offset ${offset}`); break; }
    const page = await r.json();
    rows.push(...page);
    if (page.length < 50000) break;
  }
  say(`iowa rows: ${rows.length}; columns: ${Object.keys(rows[0] ?? {}).join(", ")}`);
  if (rows.length) writeFileSync(join(OUT, "iowa_products.json"), JSON.stringify(rows));
}

await wikidata().catch((e) => say("wikidata failed:", e));
await iowa().catch((e) => say("iowa failed:", e));
writeFileSync(join(OUT, "fetch-log.txt"), log.join("\n") + "\n");
