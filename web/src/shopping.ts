// Market list helpers: store sections in walking order, exports, and online search links.
// Store layouts are typical, not exact: every branch differs, so the list is a good default
// that shoppers can still scan quickly.

import type { ShoppingItem } from "./supabase";

export type Section =
  | "produce" | "bulk" | "bakery" | "deli" | "cheese" | "meat" | "seafood" | "dairy" | "fridge"
  | "frozen" | "grains" | "canned" | "condiments" | "baking" | "spices" | "snacks" | "breakfast"
  | "drinks" | "other";

export const SECTION_LABEL: Record<Section, string> = {
  produce: "Produce", bulk: "Bulk bins", bakery: "Bakery & bread", deli: "Deli & prepared",
  cheese: "Cheese", meat: "Meat", seafood: "Seafood", dairy: "Dairy & eggs", fridge: "Refrigerated",
  frozen: "Frozen", grains: "Pasta, rice & grains", canned: "Canned & jarred", condiments: "Oils, sauces & condiments",
  baking: "Baking", spices: "Spices", snacks: "Snacks, nuts & dried fruit", breakfast: "Breakfast & spreads",
  drinks: "Drinks", other: "Everything else",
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
};

export function sectionOf(i: { name: string; category: string }): Section {
  return BY_NAME[i.name.toLowerCase()] ?? BY_CATEGORY[i.category] ?? "other";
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
      "baking", "spices", "breakfast", "snacks", "drinks", "dairy", "frozen", "other"],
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
    // No fish counter: fresh fish is in the meat case, most seafood is frozen.
    remap: { seafood: "meat", bulk: "snacks" },
    label: { fridge: "Refrigerated: dips, tofu & fresh pasta", deli: "Deli & ready meals", meat: "Meat & fish case", cheese: "Cheese case" },
  },
  {
    id: "any",
    name: "Any store",
    note: "A common supermarket path: fresh foods around the edge first, then the center aisles, frozen last so it stays cold.",
    order: ["produce", "bakery", "deli", "cheese", "meat", "seafood", "fridge", "dairy", "grains", "canned", "condiments",
      "baking", "spices", "breakfast", "snacks", "drinks", "frozen", "other"],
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

const line = (i: ShoppingItem) => `${i.ingredients.name}${i.quantity ? ` (${i.quantity})` : ""}`;

export function toText(stops: Stop[], title: string, checkboxes = false): string {
  const parts = [title];
  for (const s of stops) {
    parts.push("", s.label.toUpperCase());
    for (const i of s.items) parts.push(`${checkboxes ? "[ ] " : "- "}${line(i)}`);
  }
  return parts.join("\n");
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function toCSV(stops: Stop[]): string {
  const rows = [["section", "item", "quantity", "for_recipe"]];
  for (const s of stops) for (const i of s.items) rows.push([s.label, i.ingredients.name, i.quantity ?? "", i.for_recipe ?? ""]);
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
