// Shared helper for the Wikibooks Cookbook batches (recipes_wikibooks*.mjs).
// Wikibooks text is CC BY-SA 4.0: credit the page and its contributors, link the license, and share our version under
// the same license. Every recipe here is therefore CC BY-SA 4.0 too. Ingredients and amounts follow the page, converted
// to US measures and mapped to the catalog; some batches are scaled. Directions are rewritten in our own words, with
// food-safety temperatures added. No photos are used. Nutrition and cost are our estimates, and so are servings, amounts
// or times the page left out.
const AD = "adult_18_64", OL = "older_65", TE = "teen_13_17", CH = "child_6_12", PS = "preschool_2_5";
export const AUD = {
  F: [PS, CH, TE, AD, OL, "family_friendly"], // whole family
  K: [CH, TE, AD, OL, "family_friendly"], // school age and up
  G: [TE, AD, OL], // spicy, rich or salty
};
// "lemon juice" and "lime juice" are written as such and stored as the fruit, which is what people buy
const JUICE = { "lemon juice": "lemon", "lime juice": "lime" };
const list = (s) => (s ? s.split(" ") : []);

// ing is written as "name|amount|note|?" joined by "; " ("?" marks an optional item); m, eq, cat, occ, sea, diets are
// space-separated slugs.
export const wiki = (page, r) => ({
  ...r,
  source_id: "wikibooks-cookbook",
  source_url: `https://en.wikibooks.org/wiki/Cookbook:${encodeURIComponent(page.replace(/ /g, "_")).replace(/%2C/g, ",").replace(/'/g, "%27")}`,
  source_author: "Wikibooks contributors", modified: true, collected_on: "2026-12-21",
  attribution: `Adapted from "${page}" by Wikibooks contributors, Wikibooks Cookbook. Changed from the original; this version is CC BY-SA 4.0 too.`,
  cat: list(r.cat), aud: AUD[r.aud], sk: r.sk ?? "easy", m: list(r.m), eq: list(r.eq),
  ...(r.occ ? { occ: list(r.occ) } : {}), ...(r.sea ? { sea: list(r.sea) } : {}), ...(r.diets ? { diets: list(r.diets) } : {}),
  ing: r.ing.split(";").map((x) => {
    let [name, qty, note, opt] = x.trim().split("|");
    if (JUICE[name]) [name, note] = [JUICE[name], note ? `juice, ${note}` : "juice"];
    return opt ? [name, qty, note || null, true] : note ? [name, qty, note] : [name, qty];
  }),
});
