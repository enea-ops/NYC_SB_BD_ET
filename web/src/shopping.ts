// Market list helpers: store sections in walking order, exports, and online search links.
// Store layouts are typical, not exact: every branch differs, so the list is a good default
// that shoppers can still scan quickly.

import type { ShoppingItem } from "./supabase";
import { shownQty } from "./storeUnits";
import { prefText, type Prefs } from "./itemPrefs";

export type Section =
  | "produce" | "bulk" | "bakery" | "deli" | "cheese" | "meat" | "seafood" | "dairy" | "fridge"
  | "frozen" | "grains" | "canned" | "condiments" | "baking" | "spices" | "snacks" | "breakfast"
  | "drinks" | "international" | "baby" | "other";

export const SECTION_LABEL: Record<Section, string> = {
  produce: "Produce", bulk: "Bulk bins", bakery: "Bakery & bread", deli: "Deli & prepared",
  cheese: "Cheese", meat: "Meat", seafood: "Seafood", dairy: "Dairy & eggs", fridge: "Refrigerated",
  frozen: "Frozen", grains: "Pasta, rice & grains", canned: "Canned & jarred", condiments: "Oils, sauces & condiments",
  baking: "Baking", spices: "Spices", snacks: "Snacks, nuts & dried fruit", breakfast: "Breakfast & spreads",
  drinks: "Drinks", international: "International foods", baby: "Baby", other: "Everything else",
};

// Ingredient names that belong somewhere other than their catalog category suggests.
const BY_NAME: Record<string, Section> = {
  // cheese counter
  "cheddar cheese": "cheese", parmesan: "cheese", mozzarella: "cheese", feta: "cheese", ricotta: "cheese",
  paneer: "cheese", "cream cheese": "dairy",
  // refrigerated case
  tofu: "fridge", hummus: "fridge", kimchi: "fridge", "miso paste": "fridge", "pizza dough": "fridge",
  "wonton wrappers": "fridge", salsa: "fridge", "orange juice": "drinks",
  // baking aisle
  flour: "baking", sugar: "baking", "powdered sugar": "baking", "brown sugar": "baking", "baking powder": "baking",
  "baking soda": "baking", yeast: "baking", cornstarch: "baking", "vanilla extract": "baking", "chocolate chips": "baking",
  "cocoa powder": "baking", molasses: "baking", "evaporated milk": "baking", "shredded coconut": "baking",
  breadcrumbs: "grains", cornmeal: "baking", "puff pastry": "frozen",
  // oils, sauces and condiments
  "olive oil": "condiments", "neutral oil": "condiments", "sesame oil": "condiments", vinegar: "condiments",
  "rice vinegar": "condiments", "dijon mustard": "condiments", mayonnaise: "condiments", "soy sauce": "condiments",
  "fish sauce": "condiments", gochujang: "condiments", "green curry paste": "condiments", "worcestershire sauce": "condiments",
  "hoisin sauce": "condiments", "sweet and sour sauce": "condiments", "hot sauce": "condiments", ketchup: "condiments",
  tahini: "condiments",
  // breakfast and spreads
  granola: "breakfast", "rolled oats": "breakfast", honey: "breakfast", "maple syrup": "breakfast", jam: "breakfast",
  "peanut butter": "breakfast", "almond butter": "breakfast",
  // snacks, nuts and dried fruit
  walnuts: "snacks", "pine nuts": "snacks", almonds: "snacks", cashews: "snacks", peanuts: "snacks",
  "pumpkin seeds": "snacks", "sunflower seeds": "snacks", "chia seeds": "snacks", "sesame seeds": "snacks",
  "ground flaxseed": "snacks", "tortilla chips": "snacks", crackers: "snacks", "popcorn kernels": "snacks",
  raisins: "snacks", "dried cranberries": "snacks", dates: "snacks", "rice paper": "grains",
  // drinks
  "sparkling water": "drinks", "apple juice": "drinks", "black tea": "drinks", "green tea": "drinks", coffee: "drinks",
};

const BY_CATEGORY: Record<string, Section> = {
  produce: "produce", fruit: "produce", bakery: "bakery", dairy: "dairy", meat: "meat", seafood: "seafood",
  protein: "fridge", deli: "deli", frozen: "frozen", grains: "grains", pantry: "canned", spices: "spices",
  condiments: "condiments", baking: "baking", snacks: "snacks", drinks: "drinks", international: "international", baby: "baby",
};

// The ingredient's own aisle wins (set on the newer catalog items and on items people add themselves).
export function sectionOf(i: { name: string; category: string; aisle?: string | null }): Section {
  if (i.aisle && i.aisle in SECTION_LABEL) return i.aisle as Section;
  return BY_NAME[i.name.toLowerCase()] ?? BY_CATEGORY[i.category] ?? "other";
}

// Best guess at the aisle for a name the app doesn't know yet. The person can change it before adding.
const GUESS: [RegExp, Section][] = [
  [/\b(baby|infant|toddler|formula|teething)\b/, "baby"],
  [/\b(frozen|ice cream|popsicle|gelato)\b/, "frozen"],
  [/\b(peanut|almond|cashew|sunflower|nut|seed) butter\b|\b(jam|jelly|preserves|spread)\b/, "breakfast"],
  [/\b(spice|seasoning|powder|cumin|paprika|cinnamon|masala|salt|peppercorn|oregano|thyme)\b/, "spices"],
  [/\b(sauce|oil|vinegar|ketchup|mustard|mayo|mayonnaise|dressing|paste|syrup|honey)\b/, "condiments"],
  [/\b(canned|can of|beans|soup|broth|stock|tomatoes)\b/, "canned"],
  [/\b(cheese|brie|gouda|cheddar|parm)/, "cheese"],
  [/\b(milk|yogurt|yoghurt|butter|cream|egg|eggs|kefir)\b/, "dairy"],
  [/\b(chicken|beef|pork|lamb|turkey|steak|sausage|bacon|veal|duck|ribs|mince|brisket|goat)\b/, "meat"],
  [/\b(fish|salmon|tuna|cod|shrimp|prawn|crab|lobster|clam|mussel|oyster|scallop|squid|tilapia|halibut)\b/, "seafood"],
  [/\b(bread|bun|buns|roll|rolls|bagel|tortilla|pita|croissant|muffin|baguette|loaf)\b/, "bakery"],
  [/\b(apple|banana|berry|berries|lettuce|greens|onion|garlic|pepper|tomato|potato|carrot|herb|fruit|squash|melon|grape|lemon|lime|orange|kale|spinach|cabbage|mushroom|cucumber|zucchini|celery|avocado|mango|pear|peach|plum|cilantro|parsley|basil|mint)\w*\b/, "produce"],
  [/\b(hummus|dip|salsa|tofu|tempeh|kimchi|pickle|deli|salami|prosciutto|ham)\b/, "fridge"],
  [/\b(pasta|noodle|noodles|rice|quinoa|oats|couscous|spaghetti|penne|grain|cereal)\b/, "grains"],
  [/\b(flour|sugar|baking|yeast|cocoa|chocolate chips|extract|sprinkles)\b/, "baking"],
  [/\b(chips|crackers|nuts|almond|cashew|pistachio|cookie|cookies|candy|snack|bar|bars|popcorn|pretzel|jerky)\b/, "snacks"],
  [/\b(juice|soda|water|coffee|tea|wine|beer|kombucha|drink|seltzer)\b/, "drinks"],
  [/\b(miso|nori|masa|gochu|dashi|sriracha|tahini|harissa|curry|plantain|yuca|dal)\w*/, "international"],
];
export function guessAisle(name: string): Section {
  const n = name.toLowerCase();
  return GUESS.find(([re]) => re.test(n))?.[1] ?? "other";
}

export interface StoreLayout {
  id: string;
  name: string;
  note: string;
  order: Section[];
  // Where a store has no such section, send its items to one it does have.
  remap?: Partial<Record<Section, Section>>;
  label?: Partial<Record<Section, string>>;
}

export const STORES: StoreLayout[] = [
  {
    id: "wholefoods",
    name: "Whole Foods",
    note: "Typical Whole Foods path: produce and bulk by the entrance, bakery, prepared foods and cheese, the meat and seafood counters along the back, then the center aisles, dairy and frozen last.",
    order: ["produce", "fridge", "bulk", "bakery", "deli", "cheese", "meat", "seafood", "grains", "canned", "condiments",
      "international", "baking", "spices", "breakfast", "snacks", "drinks", "baby", "dairy", "frozen", "other"],
    // Nuts, seeds, oats and dried fruit are usually cheaper from the bulk bins.
    remap: { snacks: "bulk" },
    label: { deli: "Prepared foods & deli", cheese: "Specialty cheese", fridge: "Refrigerated (by produce)", bulk: "Bulk bins", meat: "Meat counter", seafood: "Seafood counter" },
  },
  {
    id: "traderjoes",
    name: "Trader Joe's",
    note: "Typical Trader Joe's path: produce and flowers up front, bread, the long refrigerated wall (dips, cheese, dairy, packaged meat), the frozen aisles, then the center aisles with snacks and nuts near the registers.",
    order: ["produce", "bakery", "fridge", "deli", "cheese", "dairy", "meat", "frozen", "grains", "canned", "condiments",
      "baking", "spices", "breakfast", "drinks", "snacks", "other"],
    // No fish counter: fresh fish is in the meat case, most seafood is frozen. No international or baby aisle.
    remap: { seafood: "meat", bulk: "snacks", international: "canned", baby: "other" },
    label: { fridge: "Refrigerated: dips, tofu & fresh pasta", deli: "Deli & ready meals", meat: "Meat & fish case", cheese: "Cheese case" },
  },
  {
    id: "any",
    name: "Any store",
    note: "A common supermarket path: fresh foods around the edge first, then the center aisles, frozen last so it stays cold.",
    order: ["produce", "bakery", "deli", "cheese", "meat", "seafood", "fridge", "dairy", "grains", "canned", "condiments",
      "international", "baking", "spices", "breakfast", "snacks", "drinks", "baby", "frozen", "other"],
    remap: { bulk: "snacks" },
  },
];

export interface Stop { section: Section; label: string; items: ShoppingItem[] }

export function route(items: ShoppingItem[], store: StoreLayout): Stop[] {
  const by = new Map<Section, ShoppingItem[]>();
  for (const i of items) {
    let s = sectionOf(i.ingredients);
    s = store.remap?.[s] ?? s;
    if (!store.order.includes(s)) s = "other";
    by.set(s, [...(by.get(s) ?? []), i]);
  }
  return store.order.filter((s) => by.has(s)).map((s) => ({
    section: s,
    label: store.label?.[s] ?? SECTION_LABEL[s],
    items: by.get(s)!.sort((a, b) => a.ingredients.name.localeCompare(b.ingredients.name)),
  }));
}

const qtyText = (i: ShoppingItem) => {
  const q = shownQty(i.ingredients, i.quantity);
  return q.main ? (q.note ? `${q.main}; ${q.note}` : q.main) : "";
};
// Brand, qualities and store from the household's preferences: "Kirkland, cage free at Costco".
const howText = (i: ShoppingItem, prefs?: Prefs) => {
  const p = prefs?.get(i.ingredients.id);
  if (!p) return "";
  return [prefText(p), p.store ? `at ${p.store}` : ""].filter(Boolean).join(" ");
};
const line = (i: ShoppingItem, prefs?: Prefs) => {
  const extra = [qtyText(i), howText(i, prefs)].filter(Boolean).join("; ");
  return `${i.ingredients.name}${extra ? ` (${extra})` : ""}`;
};

export function toText(stops: Stop[], title: string, checkboxes = false, prefs?: Prefs): string {
  const parts = [title];
  for (const s of stops) {
    parts.push("", s.label.toUpperCase());
    for (const i of s.items) parts.push(`${checkboxes ? "[ ] " : "- "}${line(i, prefs)}`);
  }
  return parts.join("\n");
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCSV(stops: Stop[], prefs?: Prefs): string {
  const rows = [["section", "item", "quantity", "for_recipe", "brand_and_quality", "store"]];
  for (const s of stops) for (const i of s.items) {
    const p = prefs?.get(i.ingredients.id);
    rows.push([s.label, i.ingredients.name, qtyText(i), i.for_recipe ?? "", prefText(p), p?.store ?? ""]);
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

export function download(filename: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function mailto(subject: string, body: string) {
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// Retailer search pages. None of these need an account or API key; each opens a search for one item.
// Amazon, Walmart and Instacart do not offer a public "add this whole list to a cart" link today.
export interface Retailer { id: string; name: string; note: string; url: (q: string) => string }

export const RETAILERS: Retailer[] = [
  { id: "wholefoods", name: "Whole Foods (Amazon)", note: "Delivery or pickup from Whole Foods via Amazon", url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}&i=wholefoods` },
  { id: "amazonfresh", name: "Amazon Fresh", note: "Amazon's own grocery delivery", url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}&i=amazonfresh` },
  { id: "instacart", name: "Instacart", note: "Pick a store near you (many NYC markets)", url: (q) => `https://www.instacart.com/store/s?k=${encodeURIComponent(q)}` },
  { id: "walmart", name: "Walmart", note: "Walmart grocery delivery or pickup", url: (q) => `https://www.walmart.com/search?q=${encodeURIComponent(q)}` },
];
