// Which stores carry each store-bought item that a shortcut meal is built on (checked 2026-12-16).
//
// A shortcut meal is listed under a store only when that store carries every one of its store-bought items,
// so build.mjs works out each meal's stores from this table instead of trusting a hand-written list.
// Items not listed here are everyday groceries that every store in the list sells.
// "any_supermarket" means a typical full-service supermarket (Kroger, Safeway, Stop & Shop and the like).
//
// What we checked, in short:
// - Whole hot rotisserie chickens: Costco, Wegmans, Whole Foods and most supermarkets. Trader Joe's doesn't
//   sell them (only a pre-shredded rotisserie-style chicken), and Aldi has no hot case (it sells raw or
//   oven-ready whole chickens and a packaged pulled chicken). A whole bird is needed for the carcass broth.
// - Oven-ready pans (chicken parmesan, stuffed peppers, seasoned salmon, shrimp skewers) are Wegmans' Gold Pan
//   line in the prepared foods case. Costco's deli sells stuffed peppers and a ready-to-bake salmon, and the
//   Whole Foods seafood counter sells seasoned, ready-to-cook salmon and shrimp skewers.
// - Trader Joe's: frozen and refrigerated items from its own lineup (see storehacks_tj.mjs); no deli counter.

export const ALL = ["any_supermarket", "costco", "trader_joes", "wegmans", "whole_foods", "aldi"];
const NOT_TJ = ALL.filter((m) => m !== "trader_joes");
const BIG = ["any_supermarket", "wegmans", "whole_foods"];

export const STOCKED = {
  // whole birds and hot or deli counters
  "rotisserie chicken": ["any_supermarket", "costco", "wegmans", "whole_foods"],
  "prepared mac and cheese": ["any_supermarket", "costco", "wegmans", "whole_foods"],
  "prepared mashed potatoes": ["any_supermarket", "costco", "wegmans", "whole_foods", "aldi"],
  "deli roasted vegetables": BIG,
  "prepared tabbouleh": ["trader_joes", ...BIG],
  // oven-ready pans
  "oven-ready chicken parmesan": ["wegmans"],
  "oven-ready stuffed peppers": ["wegmans", "costco"],
  "oven-ready seasoned salmon": ["wegmans", "costco", "whole_foods"],
  "oven-ready shrimp skewers": ["wegmans", "whole_foods"],
  // refrigerated meat case
  "cooked gyro slices": ["trader_joes", "any_supermarket"],
  "fully cooked pulled pork": ["any_supermarket", "costco", "trader_joes", "wegmans", "aldi"],
  "marinated shawarma chicken thighs": ["trader_joes"],
  "marinated carne asada": ["trader_joes", "costco", "any_supermarket"],
  "marinated pollo asado": ["trader_joes", "any_supermarket"],
  "soy chorizo": ["trader_joes", ...BIG],
  // freezer case
  "frozen orange chicken": ["trader_joes", "costco", "any_supermarket", "wegmans", "aldi"],
  "frozen teriyaki chicken": ["trader_joes", "costco", "any_supermarket", "aldi"],
  "frozen kimchi fried rice": ["trader_joes", "any_supermarket"],
  "frozen cooked jasmine rice": NOT_TJ.filter((m) => m !== "costco").concat("trader_joes"),
  "frozen cooked brown rice": NOT_TJ.filter((m) => m !== "costco").concat("trader_joes"),
  "frozen cauliflower gnocchi": ["trader_joes", "aldi", ...BIG],
  "frozen falafel": ["trader_joes", "wegmans", "whole_foods"],
  "frozen fire-roasted corn": ["trader_joes", "aldi", ...BIG],
  "frozen soup dumplings": ["trader_joes", "any_supermarket"],
  "frozen butter chicken with rice": ["trader_joes", "any_supermarket", "whole_foods"],
  "frozen chicken tikka masala with rice": ["trader_joes", "any_supermarket", "whole_foods"],
  "frozen garlic naan": ["trader_joes", "costco", ...BIG],
  "frozen japchae noodles": ["trader_joes"],
  "frozen pork fried rice": ["trader_joes", "any_supermarket"],
  "frozen spinach artichoke dip": ["trader_joes", "any_supermarket"],
  "frozen spanakopita": ["trader_joes", ...BIG],
  "frozen spanish tortilla": ["trader_joes"],
  "frozen chiles rellenos": ["trader_joes"],
  "frozen seasoned green beans": ["trader_joes"],
  "frozen cheese-filled flatbread": ["trader_joes"],
  "frozen gnocchi in tomato sauce": ["trader_joes"],
  // fresh, dips and sauces
  "pizza dough": ["trader_joes", ...BIG],
  "green goddess dressing": ["trader_joes", ...BIG],
  "ready-to-eat lentils": ["trader_joes", "costco", "wegmans", "whole_foods"],
  "ready-to-heat chickpea curry": ["trader_joes", "costco", ...BIG],
  "ready-to-heat dal": ["trader_joes", "costco", ...BIG],
  "halloumi": ["trader_joes", "costco", ...BIG],
  "mirepoix mix": ["trader_joes", ...BIG],
  "shredded kale and brussels sprouts mix": ["trader_joes", "aldi", ...BIG],
  "corn and flour tortillas": ["trader_joes", "any_supermarket"],
  "zhoug": ["trader_joes"],
  "toum garlic spread": ["trader_joes", "costco", "any_supermarket", "whole_foods"],
  "calabrian chili spread": ["trader_joes", ...BIG],
  "bruschetta topping": ["trader_joes", ...BIG],
  "thai green curry simmer sauce": ["trader_joes", ...BIG],
  "peanut sauce": ["trader_joes", "aldi", ...BIG],
  "boxed tomato and red pepper soup": ["trader_joes", "costco", "aldi", ...BIG],
};

// The stores that carry every one of these items, in the usual order.
export const marketsFor = (items) => ALL.filter((m) => items.every((i) => (STOCKED[i] ?? ALL).includes(m)));
