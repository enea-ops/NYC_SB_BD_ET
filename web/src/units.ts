// US kitchen measures for recipe ingredients. An amount plus a unit is stored as one readable
// string ("1 1/2 cups"), the same shape the seeded library uses.

export interface Unit { id: string; one: string; many: string; group: "volume" | "weight" | "count" | "other" }

export const UNITS: Unit[] = [
  { id: "", one: "", many: "", group: "count" },                       // "2 carrots"
  { id: "tsp", one: "tsp", many: "tsp", group: "volume" },
  { id: "tbsp", one: "tbsp", many: "tbsp", group: "volume" },
  { id: "cup", one: "cup", many: "cups", group: "volume" },
  { id: "fl oz", one: "fl oz", many: "fl oz", group: "volume" },
  { id: "pint", one: "pint", many: "pints", group: "volume" },
  { id: "quart", one: "quart", many: "quarts", group: "volume" },
  { id: "gallon", one: "gallon", many: "gallons", group: "volume" },
  { id: "oz", one: "oz", many: "oz", group: "weight" },
  { id: "lb", one: "lb", many: "lb", group: "weight" },
  { id: "pinch", one: "pinch", many: "pinches", group: "other" },
  { id: "dash", one: "dash", many: "dashes", group: "other" },
  { id: "clove", one: "clove", many: "cloves", group: "count" },
  { id: "slice", one: "slice", many: "slices", group: "count" },
  { id: "stick", one: "stick", many: "sticks", group: "count" },
  { id: "can", one: "can", many: "cans", group: "count" },
  { id: "jar", one: "jar", many: "jars", group: "count" },
  { id: "package", one: "package", many: "packages", group: "count" },
  { id: "bunch", one: "bunch", many: "bunches", group: "count" },
  { id: "head", one: "head", many: "heads", group: "count" },
  { id: "sprig", one: "sprig", many: "sprigs", group: "count" },
  { id: "handful", one: "handful", many: "handfuls", group: "count" },
  { id: "small", one: "small", many: "small", group: "count" },
  { id: "medium", one: "medium", many: "medium", group: "count" },
  { id: "large", one: "large", many: "large", group: "count" },
  { id: "to taste", one: "to taste", many: "to taste", group: "other" },
];

export const UNIT_GROUP_LABEL: Record<Unit["group"], string> = {
  count: "Count", volume: "Spoons and cups", weight: "Weight", other: "Other",
};

// A sensible first unit for a catalog category, so "cumin" starts at tsp and "chicken thighs" at lb.
export function defaultUnit(category: string | undefined, name = ""): string {
  const n = name.toLowerCase();
  if (/\b(garlic)\b/.test(n)) return "clove";
  if (/\b(oil|vinegar|sauce|syrup|honey|extract|juice)\b/.test(n)) return "tbsp";
  if (/\b(salt|pepper|baking (soda|powder))\b/.test(n)) return "tsp";
  if (/\b(milk|broth|stock|water|cream)\b/.test(n)) return "cup";
  switch (category) {
    case "spices": return "tsp";
    case "meat": case "seafood": case "deli": return "lb";
    case "grains": case "dairy": return "cup";
    case "pantry": return "cup";
    default: return "";
  }
}

const VULGAR: Record<string, string> = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅛": "1/8" };

// "1 1/2", "1.5", "½", "2-3" -> kept as typed but tidied; returns "" if it isn't an amount.
export function tidyAmount(a: string): string {
  let s = a.trim();
  for (const [k, v] of Object.entries(VULGAR)) s = s.replace(new RegExp(`(\\d)${k}`, "g"), `$1 ${v}`).replace(new RegExp(k, "g"), v);
  s = s.replace(/\s+/g, " ").replace(/\s*-\s*/g, "-").replace(/\s*to\s*/g, " to ");
  return /^[\d./ ]+(?:(?:-| to )[\d./ ]+)?$/.test(s) ? s : "";
}

function amountValue(a: string): number {
  const first = a.split(/-| to /)[0].trim();
  return first.split(" ").reduce((sum, part) => {
    if (part.includes("/")) { const [n, d] = part.split("/").map(Number); return sum + (d ? n / d : 0); }
    return sum + (Number(part) || 0);
  }, 0);
}

export function formatQuantity(amount: string, unit: string): string {
  const a = tidyAmount(amount);
  const u = UNITS.find((x) => x.id === unit);
  if (unit === "to taste") return "to taste";
  if (!a) return amount.trim() || (u?.one ?? "");
  if (!u || !u.id) return a;
  const plural = amountValue(a) > 1 || /-| to /.test(a);
  return `${a} ${plural ? u.many : u.one}`;
}

// Split a stored quantity back into amount + unit for the editor. Anything unrecognized stays in amount.
export function parseQuantity(q: string | null | undefined): { amount: string; unit: string } {
  const s = (q ?? "").trim();
  if (!s) return { amount: "", unit: "" };
  if (/^to taste$/i.test(s)) return { amount: "", unit: "to taste" };
  const m = s.match(/^([\d./½⅓⅔¼¾⅛ -]+(?:to [\d./ ]+)?)\s*(.*)$/);
  if (!m) return { amount: s, unit: "" };
  const rest = m[2].trim().toLowerCase().replace(/\.$/, "");
  const alias: Record<string, string> = {
    teaspoon: "tsp", teaspoons: "tsp", t: "tsp", tablespoon: "tbsp", tablespoons: "tbsp", tbs: "tbsp", tbl: "tbsp",
    c: "cup", ounce: "oz", ounces: "oz", pound: "lb", pounds: "lb", lbs: "lb", "fluid ounce": "fl oz", "fluid ounces": "fl oz",
  };
  const id = alias[rest] ?? UNITS.find((u) => u.id && (u.one === rest || u.many === rest))?.id;
  if (id !== undefined) return { amount: m[1].trim(), unit: id };
  if (!rest) return { amount: m[1].trim(), unit: "" };
  return { amount: s, unit: "" };
}
