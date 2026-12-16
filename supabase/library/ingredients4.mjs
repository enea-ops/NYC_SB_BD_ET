// Batch 4 (December 2026): the canned, jarred and frozen backups people keep for nights they don't shop,
// plus a few everyday gaps (nacho cheese sauce, condensed soups, chili beans, pie fillings...).
// Same row format as ingredients3.mjs. Many "canned X" names people type are aliases of items that already exist.

const SALT = "Salty: no added salt before 12 months, keep it low for toddlers.";
const SUGAR = "Sweetened: no added sugar before 2 years.";
const CURED = "Processed and very salty. During pregnancy, heat until steaming.";
const DAIRY = { a: "dairy", c: ["milk"] };
const FISH = { a: "fish", c: ["fish"] };
const SHELL = { a: "shellfish", c: ["shellfish"], note: "Shellfish is a common allergen; introduce on its own and cook fully." };

const g = (category, aisle, guide, shelf, per, rows) =>
  rows.map((r) => {
    const [name, attrs = {}, o = {}] = Array.isArray(r) ? r : [r];
    return { name, category, aisle: o.aisle ?? aisle, guide: o.guide ?? guide, shelf: o.shelf ?? shelf, per: o.per ?? per, attrs };
  });

export const ingredients = [
  // ---- cans and jars ----
  ...g("pantry", "canned", "canned", 730, false, [
    ["nacho cheese sauce", { ...DAIRY, inf: 12, note: SALT }],
    ["cream of mushroom soup", { ...DAIRY, c: ["milk", "wheat"], inf: 12, note: SALT }],
    ["cream of chicken soup", { a: "poultry", c: ["milk", "wheat"], inf: 12, note: SALT }],
    ["cream of celery soup", { ...DAIRY, c: ["milk", "wheat"], inf: 12, note: SALT }],
    ["condensed tomato soup", { m: ["milk", "wheat"], inf: 12, note: SALT }],
    ["chicken noodle soup", { a: "poultry", c: ["wheat", "egg"], inf: 12, note: SALT }],
    ["minestrone soup", { m: ["wheat"], inf: 12, note: SALT }],
    ["lentil soup", { inf: 12, note: SALT }],
    ["split pea soup", { m: ["milk"], inf: 12, note: SALT }],
    ["canned ravioli", { a: "meat", c: ["wheat"], m: ["milk", "egg"], inf: 12, note: SALT }],
    ["spaghetti rings", { c: ["wheat"], inf: 12, note: SALT }],
    ["vienna sausages", { a: "meat", inf: 12, note: CURED }],
    ["canned ham", { a: "pork", inf: 12, note: CURED }],
    ["canned shrimp", SHELL],
    ["canned yams", { sugar: true, inf: 24, note: SUGAR }],
    ["diced tomatoes with green chilies", { inf: 12, note: "Spicy and salty." }],
    ["canned black-eyed peas", {}],
    ["chili beans", { inf: 12, note: SALT }],
    ["vegetarian chili", { inf: 12, note: SALT }],
    ["turkey chili", { a: "poultry", inf: 12, note: SALT }],
    ["chili with beans", { a: "meat", inf: 12, note: SALT }],
    ["sloppy joe sauce", { sugar: true, inf: 12, note: SALT }],
    ["canned mixed vegetables", {}],
    ["creamed corn", { m: ["milk"] }],
    ["canned asparagus", { inf: 12, note: SALT }],
    ["canned mango", { sugar: true, inf: 24, note: SUGAR }],
    ["canned apricots", {}],
    ["cherry pie filling", { sugar: true, inf: 24, note: SUGAR }],
    ["apple pie filling", { sugar: true, inf: 24, note: SUGAR }],
    ["pumpkin pie filling", { sugar: true, inf: 24, note: SUGAR }],
    ["canned roasted green chiles", {}],
    ["canned refried black beans", { inf: 12, note: SALT }],
    ["canned whole potatoes", {}],
  ]),
  // ---- frozen ----
  ...g("frozen", "frozen", "frozen", 270, false, [
    ["frozen chicken breasts", { a: "poultry" }],
    ["frozen ground turkey", { a: "poultry" }],
    ["frozen edamame", { c: ["soy"] }],
    ["frozen brussels sprouts", {}],
    ["frozen tater tots", {}],
    ["frozen garlic bread", { c: ["wheat", "milk"] }],
    ["frozen burger patties", { a: "meat" }],
    ["frozen turkey meatballs", { a: "poultry", m: ["wheat", "egg", "milk"] }],
    ["frozen mac and cheese", { ...DAIRY, c: ["milk", "wheat"], inf: 12, note: SALT }],
    ["frozen enchiladas", { ...DAIRY, m: ["wheat"], inf: 12, note: SALT }],
    ["frozen raspberries", {}],
  ]),
  // ---- everyday gaps ----
  ...g("baking", "baking", "baking_dry", 365, false, [
    ["cornbread mix", { c: ["wheat"], m: ["milk"], sugar: true }],
    ["biscuit mix", { c: ["wheat", "milk"] }],
    ["muffin mix", { c: ["wheat"], m: ["milk", "egg", "soy"], sugar: true }],
  ]),
  ...g("spices", "spices", "spices", 1095, false, [
    ["seasoned salt", { inf: 12, note: SALT }],
    ["old bay seasoning", { inf: 12, note: SALT }],
    ["sazon seasoning", { inf: 12, note: SALT }],
    ["ranch seasoning mix", { m: ["milk"], inf: 12, note: SALT }],
  ]),
  ...g("produce", "produce", "melons", 7, true, [
    ["coconut", {}, { guide: "melons" }],
  ]),
];

// alias -> catalog name
export const aliases = {
  "cheese sauce": "nacho cheese sauce", "nacho cheese": "nacho cheese sauce", "cheese dip": "queso dip",
  "canned nacho cheese": "nacho cheese sauce",
  "cream of mushroom": "cream of mushroom soup", "cream of chicken": "cream of chicken soup",
  "tomato soup": "condensed tomato soup", "canned tomato soup": "condensed tomato soup",
  "canned chicken noodle soup": "chicken noodle soup", "canned chili": "chili, canned", "chili con carne": "chili, canned",
  "canned vegetarian chili": "vegetarian chili", "canned turkey chili": "turkey chili", "canned chili beans": "chili beans",
  "canned sweet potatoes": "canned yams", "rotel": "diced tomatoes with green chilies",
  "canned diced tomatoes": "diced tomatoes", "canned crushed tomatoes": "crushed tomatoes",
  "canned whole tomatoes": "whole peeled tomatoes", "canned tomato sauce": "tomato sauce",
  "canned navy beans": "navy beans", "canned cannellini beans": "cannellini beans",
  "canned great northern beans": "great northern beans", "canned refried beans": "refried beans",
  "canned evaporated milk": "evaporated milk", "canned chicken broth": "chicken stock", "canned cranberry sauce": "cranberry sauce",
  "canned fruit cocktail": "fruit cocktail", "canned mandarin oranges": "mandarin oranges, canned",
  "canned pie filling": "pie filling", "canned whole kernel corn": "canned corn", "whole kernel corn": "canned corn",
  "cream-style corn": "creamed corn", "canned cream-style corn": "creamed corn", "canned sauerkraut": "sauerkraut",
  "canned anchovies": "anchovies", "canned tuna in water": "canned tuna", "tuna": "canned tuna",
  "canned corned beef": "corned beef", "canned hearts of palm": "hearts of palm", "canned roasted red peppers": "roasted red peppers",
  "canned jalapenos": "pickled jalapenos", "canned olives": "olives", "black olives": "olives",
  "canned coconut cream": "coconut cream", "canned coconut milk": "coconut milk", "canned pumpkin pie filling": "pumpkin pie filling",
  "canned green chiles": "canned green chilies", "green chiles": "canned green chilies",
  "frozen fries": "frozen french fries", "french fries": "frozen french fries", "tater tots": "frozen tater tots",
  "frozen chicken": "frozen chicken breasts", "frozen chicken breast": "frozen chicken breasts",
  "frozen veggies": "frozen mixed vegetables", "frozen vegetables": "frozen mixed vegetables",
  "frozen berries": "frozen mixed berries", "frozen fruit": "frozen mixed berries",
  "habanero": "habanero peppers", "artichoke": "artichokes",
  "dried pinto beans": "pinto beans", "dried black beans": "black beans", "green lentils": "lentils", "brown lentils": "lentils",
  "shortening": "vegetable shortening", "crisco": "vegetable shortening", "relish": "sweet relish", "pickle relish": "sweet relish",
  "jelly": "jam", "grape jelly": "jam", "old bay": "old bay seasoning", "seasoning salt": "seasoned salt",
  "jiffy mix": "cornbread mix", "bisquick": "biscuit mix",
};
