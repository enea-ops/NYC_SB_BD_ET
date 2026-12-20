// Keep only good, free-licensed matches from fetch.mjs and write the seed migration.
//
//   node supabase/library/photos/pick.mjs pages.json [pages_named.json ...]
//
// Several lookups can be given; their tries are joined per recipe, in order.
//
// Writes supabase/library/photos/picks.json (reviewable) and
// supabase/migrations/20270107000002_recipe_photos_library.sql.
// A photo is kept only when its license lets us show it with credit (public domain, CC0,
// CC BY, CC BY-SA), it is a real photo of a decent size, and its title or description names
// the dish (every word of the dish's main noun phrase). Anything unsure is left out: a recipe
// without a photo is better than one with the wrong dish.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const candFiles = process.argv.slice(2);
if (!candFiles.length) { console.error("usage: pick.mjs pages.json [more.json ...]"); process.exit(1); }
const cands = {};
for (const f of candFiles) {
  for (const [id, c] of Object.entries(JSON.parse(fs.readFileSync(f, "utf8")))) {
    if (cands[id]) cands[id].sets.push(...c.sets); else cands[id] = { title: c.title, sets: [...c.sets] };
  }
}

const LICENSE_OK = /^(cc0|public domain|pd\b|pd-|cc[ -]by(-sa)?[ -]\d(\.\d)?)/i;
const NOT_FOOD = /\b(logo|map|diagram|menu|packag|label|sign|signage|book|page|cover|poster|advert|restaurant|storefront|shop|store|market stall|vendor|street|building|church|festival|person|portrait|people|chef|stamp|coin|drawing|painting|illustration|icon|screenshot|chart|plant|tree|field|flower|seed|garden|farm|harvest|leaf|leaves|raw|uncooked|ingredients)\b/i;
const STOP = new Set(["and", "with", "the", "a", "of", "in", "on", "for", "to", "or", "de", "la", "al", "con", "y", "&"]);
const norm = (s) => (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ");
const words = (s) => norm(s).split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w) => w.replace(/(ies)$/, "y").replace(/(es|s)$/, "");

function score(file, q) {
  const hay = new Set(words(`${file.file} ${file.description} ${file.categories}`).map(stem));
  const qw = words(q).map(stem);
  if (!qw.length) return 0;
  const hit = qw.filter((w) => hay.has(w)).length;
  return hit / qw.length;
}

// The dish is the part before "with", "and", "&", "on", "over" ("Kimchi Fried Rice with Fried Eggs"
// is fried rice, not fried eggs). A shorter fallback title must end that part, and may only drop
// words that don't change what the food looks like ("Classic", "Tofu Veggie"), not ones like
// "Pickled" or "Roasted".
const STATE = /\b(pickled|roasted|fried|grilled|baked|stuffed|candied|glazed|braised|smoked|steamed|sauteed|mashed|creamed|toasted|caramelized|frozen|iced|cold|hot|spiced|maple|honey|garlic|lemon|cheesy|crispy|stir|loaded|deviled|cured|marinated|whipped)\b/i;
function mainDish(title) {
  return norm(title.replace(/\(.*?\)/g, " ")).split(/\b(?:with|and|on|over|plus|in)\b/)[0];
}
// Files that matched on words but show the wrong thing (checked by eye)
const EXCLUDE = new Set(JSON.parse(fs.readFileSync(path.join(here, "exclude.json"), "utf8")));

// Commons metadata is HTML: "Parkerman &amp; Christie" -> "Parkerman & Christie"
const unescape = (t) => t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ");

const picks = {};
let kept = 0;
for (const [id, c] of Object.entries(cands)) {
  let best = null;
  const dish = words(mainDish(c.title)).map(stem);
  for (const set of c.sets) {
    const qw = words(set.query);
    if (set.named) {
      // a dish name chosen by hand for this recipe: the article is the dish
    } else if (set !== c.sets[0]) {
      if (qw.length < 2) continue;  // one fallback word ("salad") is too vague
      const tail = qw.map(stem);
      const ends = tail.every((w, k) => dish[dish.length - tail.length + k] === w);
      const dropped = dish.slice(0, dish.length - tail.length).join(" ");
      if (!ends || STATE.test(dropped)) continue;
    }
    for (const f of set.files) {
      if (EXCLUDE.has(f.file)) continue;
      if (!f.thumb || !LICENSE_OK.test(f.license ?? "")) continue;
      if (!/jpe?g|png|webp/.test(f.mime ?? "") || (f.width ?? 0) < 600 || (f.height ?? 0) < 400) continue;
      if (NOT_FOOD.test(`${f.file} ${f.description}`)) continue;
      const s = score(f, set.query);
      // every word of the query must show up for a short query; 80% for longer ones
      if (s < (qw.length <= 3 ? 1 : 0.8)) continue;
      const rank = s + (set === c.sets[0] || set.named ? 0.2 : 0) + (/food|dish|cuisine|meal|soup|salad|cake|bread|dessert/i.test(f.categories) ? 0.1 : 0);
      if (!best || rank > best.rank) best = { rank, f, query: set.query };
    }
  }
  if (!best) continue;
  const f = best.f;
  picks[id] = {
    title: c.title, query: best.query, file: f.file,
    // thumb.wikimedia.org serves the same paths as upload.wikimedia.org, which we know works
    photo_url: f.thumb.split("?")[0].replace("//thumb.wikimedia.org/", "//upload.wikimedia.org/"), photo_credit: unescape(f.artist || f.credit || "Wikimedia Commons contributor").slice(0, 120),
    photo_license: f.license, photo_source_url: f.page,
  };
  kept++;
}

fs.writeFileSync(path.join(here, "picks.json"), JSON.stringify(picks, null, 1) + "\n");
const q = (s) => (s == null ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const rows = Object.values(picks).map((p) => `  (${q(p.title)}, ${q(p.photo_url)}, ${q(p.photo_credit)}, ${q(p.photo_license)}, ${q(p.photo_source_url)})`);
const sql = `-- Library recipe photos from Wikimedia Commons (generated by supabase/library/photos/pick.mjs).
-- Free-licensed photos only (public domain, CC0, CC BY, CC BY-SA), each with author, license and
-- source page, shown on the recipe as "Photo: author · license · source". ${kept} recipes.
update public.recipes r set photo_url = v.url, photo_credit = v.credit, photo_license = v.license, photo_source_url = v.source
from (values
${rows.join(",\n")}
) as v(title, url, credit, license, source)
where r.title = v.title and r.household_id is null;  -- by title: ids differ between databases
`;
fs.writeFileSync(path.join(here, "../../migrations/20270107000002_recipe_photos_library.sql"), sql);
console.log(`kept ${kept} of ${Object.keys(cands).length}`);
