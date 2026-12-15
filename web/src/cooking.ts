// Same format as library.ts fmtMinutes, kept here so this file has no imports.
function fmtMinutes(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

// ---------------------------------------------------------------------------
// Skill tiers: what each one means, in plain words
// ---------------------------------------------------------------------------
export const SKILL_TIERS = ["beginner", "easy", "intermediate", "advanced"] as const;
export type Skill = (typeof SKILL_TIERS)[number];
export const tierIndex = (s: string) => Math.max(0, SKILL_TIERS.indexOf(s as Skill));

export const TIER_INFO: Record<Skill, { label: string; you: string; recipes: string; skills: string[] }> = {
  beginner: {
    label: "Beginner",
    you: "You're new to cooking or cook a few simple things.",
    recipes: "One pan or no cooking, few ingredients, rough chopping, and timing that forgives a few extra minutes.",
    skills: ["Measure and follow steps in order", "Rough chop with a chef's knife", "Boil, toast, microwave, assemble"],
  },
  easy: {
    label: "Easy",
    you: "You cook most weeks and are comfortable with everyday basics.",
    recipes: "Two or three things going at once, like a sauce while the pasta boils, plus roasting and sautéing.",
    skills: ["Dice an onion evenly", "Sauté and roast to a golden color", "Season to taste as you go"],
  },
  intermediate: {
    label: "Intermediate",
    you: "You can juggle several parts of a meal and judge doneness without a timer.",
    recipes: "Several components, a hard sear, pan sauces, eggs or custards that can split, simple doughs.",
    skills: ["Sear and build a pan sauce", "Judge doneness by look, feel or thermometer", "Time several parts to finish together"],
  },
  advanced: {
    label: "Advanced",
    you: "You're confident with technique and enjoy a project.",
    recipes: "Precise temperature and timing: emulsions, yeasted or laminated doughs, braises with several stages, frying.",
    skills: ["Hold an emulsion and rescue a split one", "Work with yeast and shape dough", "Deep fry safely at a steady temperature"],
  },
};

// ---------------------------------------------------------------------------
// Tips from higher tiers, matched to a recipe's cooking methods
// Original text written for Tote & Table.
// ---------------------------------------------------------------------------
type Tip = { tier: Exclude<Skill, "beginner">; text: string; methods?: string[] };
const TIPS: Tip[] = [
  // General
  { tier: "easy", text: "Read the whole recipe first, then chop and measure everything before the heat goes on." },
  { tier: "easy", text: "Taste near the end and adjust: a pinch of salt wakes flavors up, a squeeze of lemon or splash of vinegar brightens them." },
  { tier: "intermediate", text: "Clean as you go. Wiping the board and stacking bowls while something simmers keeps the last ten minutes calm." },
  { tier: "intermediate", text: "Season in layers (a little salt at each stage) instead of all at the end, and the dish tastes seasoned all the way through." },
  { tier: "advanced", text: "Write a reverse timeline from when you want to eat, so every part finishes hot at the same moment." },
  // Stovetop and one-pot
  { tier: "easy", methods: ["stovetop", "one_pot"], text: "Let the pan heat for a minute before the oil goes in. Food sticks less and browns better in a hot pan." },
  { tier: "easy", methods: ["stovetop", "one_pot"], text: "Don't crowd the pan. If pieces touch they steam instead of browning, so cook in two batches." },
  { tier: "intermediate", methods: ["stovetop", "one_pot"], text: "After searing, pour a splash of stock, wine or water into the hot pan and scrape up the brown bits. That's your sauce base." },
  { tier: "intermediate", methods: ["stovetop"], text: "Leave meat alone while it sears. It releases from the pan by itself when the crust has formed." },
  { tier: "advanced", methods: ["stovetop", "one_pot"], text: "Finish a pan sauce off the heat with a knob of cold butter, swirled in, for a glossy sauce that won't split." },
  // Oven, roast, sheet pan
  { tier: "easy", methods: ["oven_baked", "roasted", "sheet_pan"], text: "Give vegetables space on the sheet pan and use the upper third of the oven for more browning." },
  { tier: "intermediate", methods: ["roasted", "sheet_pan", "oven_baked"], text: "Cut everything on one pan to a size that cooks in the same time: dense roots smaller, soft vegetables bigger." },
  { tier: "intermediate", methods: ["roasted", "oven_baked", "grilled"], text: "Use an instant-read thermometer: chicken is safe at 165°F, pork and fish at 145°F. Rest meat 5 minutes before cutting." },
  { tier: "advanced", methods: ["roasted", "oven_baked"], text: "Pull roasts about 5°F under your target. The heat inside keeps cooking it while it rests." },
  { tier: "advanced", methods: ["oven_baked"], text: "For baking, weigh flour if you have a scale (a cup of flour is about 4.25 oz). Scooping packs it down and makes doughs dry." },
  // Boiled, steamed
  { tier: "easy", methods: ["boiled"], text: "Salt pasta water until it tastes lightly salty, and save a mug of the starchy water before draining to loosen the sauce." },
  { tier: "intermediate", methods: ["boiled", "steamed"], text: "Shock green vegetables in ice water right after cooking to keep them bright and crisp." },
  { tier: "advanced", methods: ["boiled"], text: "Finish pasta in the sauce for the last minute with a splash of pasta water so the sauce clings." },
  // Grilled
  { tier: "intermediate", methods: ["grilled"], text: "Set up a hot side and a cooler side. Sear over high heat, then move food over to finish without burning." },
  { tier: "advanced", methods: ["grilled"], text: "Oil the food, not the grates, and wait for the grill to be fully hot so nothing sticks." },
  // Appliances
  { tier: "easy", methods: ["air_fryer"], text: "Shake the basket halfway through and don't fill it more than one layer deep." },
  { tier: "intermediate", methods: ["slow_cooker"], text: "Brown meat and onions in a pan before they go in the slow cooker. It's ten extra minutes for much deeper flavor." },
  { tier: "intermediate", methods: ["pressure_cooker"], text: "Use natural release for meats and beans so they stay tender; quick release is for vegetables and pasta." },
  { tier: "advanced", methods: ["slow_cooker", "pressure_cooker"], text: "Add delicate herbs, dairy and a squeeze of acid after cooking. Long heat dulls them or makes them curdle." },
  // No-cook
  { tier: "easy", methods: ["no_cook"], text: "Dress salads just before serving and season the dressing a little stronger than tastes right on its own." },
  { tier: "intermediate", methods: ["no_cook"], text: "Salt watery vegetables like cucumber and tomato 10 minutes ahead and drain them, so the dish doesn't go soggy." },
];

/** Tips from the tiers above `skill`, best matches first (method-specific before general). */
export function tipsFor(skill: string, methods: string[], limit = 3) {
  const mine = tierIndex(skill);
  return TIPS
    .filter((t) => tierIndex(t.tier) > mine && (!t.methods || t.methods.some((m) => methods.includes(m))))
    .sort((a, b) => (a.methods ? 0 : 1) - (b.methods ? 0 : 1) || tierIndex(a.tier) - tierIndex(b.tier))
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Scaling quantities ("1 1/2 cups", "1/2", "2-3 tbsp") to a number of people
// ---------------------------------------------------------------------------
const VULGAR: Record<string, number> = { "¼": 0.25, "½": 0.5, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const NUM = String.raw`(?:\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+(?:\s*[¼½¾⅓⅔⅛])?|[¼½¾⅓⅔⅛])`;
const LEAD = new RegExp(`^\\s*(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?`);

function parseNum(s: string): number {
  s = s.trim();
  const v = s.match(/^(\d*)\s*([¼½¾⅓⅔⅛])$/);
  if (v) return (v[1] ? Number(v[1]) : 0) + VULGAR[v[2]];
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = s.match(/^(\d+)\/(\d+)$/);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return Number(s);
}

/** Kitchen-friendly number: whole numbers plus 1/4, 1/3, 1/2, 2/3, 3/4 (1/8 for small amounts). */
export function fmtAmount(n: number): string {
  if (n <= 0) return "0";
  const whole = Math.floor(n);
  const rest = n - whole;
  const fracs: [number, string][] = [[0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [1 / 2, "1/2"], [2 / 3, "2/3"], [3 / 4, "3/4"], [1, ""]];
  const usable = whole >= 1 ? fracs.filter(([v]) => v !== 1 / 8) : fracs;
  let best = usable[0];
  for (const f of usable) if (Math.abs(f[0] - rest) < Math.abs(best[0] - rest)) best = f;
  const w = best[0] === 1 ? whole + 1 : whole;
  if (w >= 10) return String(Math.round(n));
  if (!best[1]) return w ? String(w) : "1/8";
  return w ? `${w} ${best[1]}` : best[1];
}

/** Scales the leading amount of a quantity string. Text without a number ("to taste") is left alone. */
export function scaleQuantity(q: string | null, factor: number): string | null {
  if (!q || factor === 1) return q;
  const m = q.match(LEAD);
  if (!m) return q;
  const a = fmtAmount(parseNum(m[1]) * factor);
  const top = parseNum(m[2] ?? m[1]) * factor;
  const b = m[2] ? fmtAmount(top) : null;
  return (b ? `${a}–${b}` : a) + fixPlural(q.slice(m[0].length), top > 1);
}

// "2 can" -> "2 cans", "1/2 cups" -> "1/2 cup", for countable kitchen units only
const UNITS = ["cup", "can", "clove", "slice", "piece", "bunch", "stalk", "sprig", "jar", "package", "head", "stick", "pinch", "handful", "fillet", "link", "pound", "ounce", "quart", "pint", "gallon", "bag", "box", "bottle", "loaf", "sheet", "ear", "leaf"];
function fixPlural(rest: string, many: boolean) {
  return rest.replace(/^(\s+)([a-z]+)\b/i, (all, sp: string, w: string) => {
    const lower = w.toLowerCase();
    const plural = (u: string) => (/(ch|sh|x)$/.test(u) ? `${u}es` : u === "leaf" ? "leaves" : u === "loaf" ? "loaves" : `${u}s`);
    const unit = UNITS.find((u) => lower === u || lower === plural(u));
    return unit ? sp + (many ? plural(unit) : unit) : all;
  });
}

// ---------------------------------------------------------------------------
// Timing
// ---------------------------------------------------------------------------
/** Hands-on prep, cooking, and waiting shown as separate parts. */
export function timeParts(r: { prep_minutes: number; cook_minutes: number; rest_minutes: number; overnight: boolean }) {
  const parts: { label: string; value: string; wait?: boolean }[] = [];
  if (r.prep_minutes) parts.push({ label: "Prep", value: fmtMinutes(r.prep_minutes) });
  if (r.cook_minutes) parts.push({ label: "Cook", value: fmtMinutes(r.cook_minutes) });
  if (r.overnight) parts.push({ label: "Wait", value: "overnight", wait: true });
  else if (r.rest_minutes) parts.push({ label: r.rest_minutes >= 120 ? "Wait" : "Rest", value: fmtMinutes(r.rest_minutes), wait: r.rest_minutes >= 120 });
  return parts;
}

// Salt equivalent of sodium (salt is about 40% sodium by weight)
export const saltGrams = (sodiumMg: number) => Math.round((sodiumMg * 2.5) / 100) / 10;
