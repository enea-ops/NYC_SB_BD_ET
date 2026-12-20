// Faster photo lookup: the lead photo of the Wikipedia article named after the dish.
//
//   node supabase/library/photos/fetch_pages.mjs supabase/library/photos/recipes.json pages.json [dish_names.txt]
//
// dish_names.txt (optional): lines "Recipe title=>Wikipedia article", a plain dish name for
// recipes whose own title isn't an article ("Sheet-Pan Sausage & Vegetables=>Sheet pan dinner").
// With it, only the recipes it names are looked up, by that article alone.
//
// Commons full-text search is often "too busy" for tools, so this avoids search entirely:
// for each recipe it tries article titles made from the dish name ("Shakshuka",
// "Chicken tikka masala", then the last 3 and 2 words), asks English Wikipedia for each
// article's lead image (50 titles a request), then asks Commons for each image's license and
// author (50 files a request). About 100 requests in all, one every 2 seconds.
// Output has the same shape as fetch.mjs, so pick.mjs reads either.
import fs from "node:fs";
import { query } from "./fetch.mjs";

const [, , inFile, outFile, namesFile] = process.argv;
if (!inFile || !outFile) { console.error("usage: fetch_pages.mjs recipes.json pages.json"); process.exit(1); }
const UA = "ToteAndTablePhotoMatcher/0.1 (https://toteandtable.com)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (html) => (html ?? "").replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

async function api(host, params) {
  const u = new URL(`https://${host}/w/api.php`);
  Object.entries({ format: "json", formatversion: "2", maxlag: "5", ...params }).forEach(([k, v]) => u.searchParams.set(k, v));
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(2000);
    const res = await fetch(u, { headers: { "User-Agent": UA, "Api-User-Agent": UA } });
    if (res.status === 429 || res.status >= 500) { await sleep(15000 * (attempt + 1)); continue; }
    const j = await res.json();
    if (j.error?.code === "maxlag" || /too busy/i.test(j.error?.info ?? "")) { await sleep(15000 * (attempt + 1)); continue; }
    if (j.error) throw new Error(j.error.info);
    return j;
  }
  throw new Error(`${host} kept refusing; try again later`);
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
let recipes = JSON.parse(fs.readFileSync(inFile, "utf8"));
// recipe id -> article titles to try, best first
const tries = new Map();
if (namesFile) {
  const names = new Map(fs.readFileSync(namesFile, "utf8").trim().split("\n").map((l) => l.split("=>").map((x) => x.trim())));
  recipes = recipes.filter((r) => names.has(r.title));
  for (const r of recipes) tries.set(r.id, [names.get(r.title)]);
}
for (const r of namesFile ? [] : recipes) {
  const w = query(r.title).split(" ").filter(Boolean);
  const t = [w.join(" "), w.slice(-3).join(" "), w.slice(-2).join(" ")].filter(Boolean).map(cap);
  tries.set(r.id, [...new Set(t)]);
}

// 1. Article lead images
const allTitles = [...new Set([...tries.values()].flat())];
const leadOf = new Map();  // asked title -> File:...
for (let i = 0; i < allTitles.length; i += 50) {
  const batch = allTitles.slice(i, i + 50);
  const j = await api("en.wikipedia.org", { action: "query", titles: batch.join("|"), redirects: "1", prop: "pageimages", piprop: "name", pilicense: "free" });
  const to = new Map(batch.map((t) => [t, t]));
  for (const n of j.query?.normalized ?? []) for (const [k, v] of to) if (v === n.from) to.set(k, n.to);
  for (const n of j.query?.redirects ?? []) for (const [k, v] of to) if (v === n.from) to.set(k, n.to);
  const img = new Map((j.query?.pages ?? []).filter((p) => p.pageimage).map((p) => [p.title, { page: p.title, file: `File:${p.pageimage}` }]));
  for (const [asked, final] of to) if (img.has(final)) leadOf.set(asked, img.get(final));
  console.log(`articles ${Math.min(i + 50, allTitles.length)}/${allTitles.length}`);
}

// 2. License and author of each image, from Commons
const files = [...new Set([...leadOf.values()].map((x) => x.file))];
const info = new Map();
for (let i = 0; i < files.length; i += 50) {
  const j = await api("commons.wikimedia.org", {
    action: "query", titles: files.slice(i, i + 50).join("|"), prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "800",
    iiextmetadatafilter: "LicenseShortName|LicenseUrl|Artist|Credit|ImageDescription|Categories",
  });
  const norm = new Map((j.query?.normalized ?? []).map((n) => [n.to, n.from]));
  for (const p of j.query?.pages ?? []) {
    const ii = p.imageinfo?.[0]; if (!ii) continue;  // not on Commons (a local, likely non-free file)
    const m = ii.extmetadata ?? {};
    info.set(norm.get(p.title) ?? p.title, {
      file: p.title, page: ii.descriptionurl, thumb: ii.thumburl, width: ii.width, height: ii.height, mime: ii.mime,
      license: m.LicenseShortName?.value ?? null, license_url: m.LicenseUrl?.value ?? null,
      artist: strip(m.Artist?.value), credit: strip(m.Credit?.value),
      description: strip(m.ImageDescription?.value).slice(0, 300), categories: m.Categories?.value ?? "",
    });
  }
  console.log(`images ${Math.min(i + 50, files.length)}/${files.length}`);
}

const out = {};
for (const r of recipes) {
  const sets = tries.get(r.id).map((t) => {
    const lead = leadOf.get(t), f = lead && info.get(lead.file);
    // The article title counts as the photo's subject, so pick.mjs can match on it
    return { query: t, ...(namesFile ? { named: true } : {}), files: f ? [{ ...f, description: `${lead.page}. ${f.description}`, article: lead.page }] : [] };
  });
  out[r.id] = { title: r.title, sets };
}
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(`done: ${Object.values(out).filter((x) => x.sets.some((s) => s.files.length)).length}/${recipes.length} recipes have an article photo`);
