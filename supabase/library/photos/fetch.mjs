// Find free-licensed photos for library recipes on Wikimedia Commons.
//
//   node supabase/library/photos/fetch.mjs supabase/library/photos/recipes.json candidates.json
//
// recipes.json: [{ "id": 1, "title": "Chicken Tikka Masala" }, ...] (the catalog recipes)
// Writes, per recipe, up to 8 Commons files with their license, author and a 800px thumbnail.
// photos/pick.mjs then keeps only good matches with licenses we can show with credit.
//
// Wikimedia asks automated tools to name themselves and go slowly: one search every two seconds,
// a descriptive User-Agent, maxlag. Resumable: recipes already in candidates.json are skipped.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const UA = "ToteAndTablePhotoMatcher/0.1 (https://toteandtable.com)";
const API = "https://commons.wikimedia.org/w/api.php";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Words that describe a recipe more than the dish in a photo
const NOISE = /\b(easy|quick|simple|weeknight|one[- ]pan|sheet[- ]pan|slow[- ]cooker|instant pot|pressure[- ]cooker|air[- ]fryer|overnight|no[- ]knead|healthy|homemade|classic|three ways|two ways|for one|for two|mini|baby|toddler|kid[- ]friendly|lighter|budget|make[- ]ahead|freezer|5[- ]ingredient|15[- ]minute|20[- ]minute|30[- ]minute|in (?:fifteen|ten|twenty|thirty) minutes|for (?:baby|babies|kids)|pantry|holiday|harvest|dipping night|night|lunchbox|copycat|inspired|style)\b/gi;
export function query(title) {
  return title.replace(/\(.*?\)/g, " ").replace(NOISE, " ").replace(/[^\p{L}\p{N}' -]/gu, " ").replace(/\s+/g, " ").trim();
}

const strip = (html) => (html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function search(q) {
  const u = new URL(API);
  Object.entries({
    action: "query", format: "json", formatversion: "2", maxlag: "5",
    generator: "search", gsrsearch: q, gsrnamespace: "6", gsrlimit: "8",
    prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "800",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|Categories|UsageTerms",
  }).forEach(([k, v]) => u.searchParams.set(k, v));
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(u, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(5000 * (attempt + 1)); continue; }
    const j = await res.json();
    // "Search is currently too busy": Commons' search pool is full; back off and try again
    if (j.error?.code === "maxlag" || /too busy/i.test(j.error?.info ?? "")) { await sleep(15000 * (attempt + 1)); continue; }
    if (j.error) throw new Error(j.error.info);
    return (j.query?.pages ?? []).map((p) => {
      const ii = p.imageinfo?.[0] ?? {}, m = ii.extmetadata ?? {};
      return {
        file: p.title, page: ii.descriptionurl, thumb: ii.thumburl, width: ii.width, height: ii.height, mime: ii.mime,
        license: m.LicenseShortName?.value ?? null, license_url: m.LicenseUrl?.value ?? null,
        artist: strip(m.Artist?.value), credit: strip(m.Credit?.value),
        description: strip(m.ImageDescription?.value).slice(0, 300), categories: m.Categories?.value ?? "",
      };
    });
  }
  throw new Error("Commons kept refusing; try again later");
}

// Run only when called directly (fetch_pages.mjs imports query())
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();

async function main() {
  const [, , inFile, outFile] = process.argv;
  if (!inFile || !outFile) { console.error("usage: fetch.mjs recipes.json candidates.json"); process.exit(1); }
  const recipes = JSON.parse(fs.readFileSync(inFile, "utf8"));
  const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, "utf8")) : {};
  let n = 0;
  for (const r of recipes) {
    if (out[r.id]) continue;
    // Commons wants every word to match, so long titles fall back to their last words (usually the dish)
    const words = query(r.title).split(" ");
    const tries = [...new Set([words.join(" "), words.slice(-3).join(" "), words.slice(-2).join(" ")])].filter(Boolean);
    try {
      const sets = [];
      for (const q of tries) {
        const files = await search(q); sets.push({ query: q, files });
        if (files.length >= 4) break;
        await sleep(2000);
      }
      out[r.id] = { title: r.title, sets };
    }
    catch (e) { console.error(`${r.id} ${r.title}: ${e.message}`); await sleep(10000); continue; }
    fs.writeFileSync(outFile, JSON.stringify(out));
    if (++n % 25 === 0) console.log(`${Object.keys(out).length}/${recipes.length}`);
    await sleep(2000);
  }
  fs.writeFileSync(outFile, JSON.stringify(out));
  console.log(`done: ${Object.keys(out).length}/${recipes.length}`);
}
