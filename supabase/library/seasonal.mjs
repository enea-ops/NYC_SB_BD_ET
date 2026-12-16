// What's in season, for New York City and the Northeast (NY, NJ, PA, New England). Batch 9.
//
// Months are approximate harvest windows for the region, compiled for Tote & Table in our own words from
// general growing-season knowledge. Weather, farm and microclimate shift them by a few weeks either way, so
// the app says "around now" and points people to their market. Some crops are harvested in autumn and sold
// from storage through winter and spring (apples, potatoes, onions, roots, winter squash): those months are
// listed in `stored`, so the app can say "local, from storage". Citrus and a few other fruit don't grow here
// but are at their best (and cheapest) when shipped in from warmer states in winter: those are grown: "shipped".
//
// Each entry: [catalog item, months in season, peak months, options]
//   options.stored: months it comes from storage rather than the field (a subset of months)
//   options.grown:  "shipped" when it is not grown in the region
//   options.basic:  an everyday kitchen basic; it gets an in-season tag but doesn't make a recipe "seasonal"
//   options.note:   a short tip in our own words
export const REGION = "northeast";
export const SOURCE = "Approximate Northeast (NYC area) harvest windows compiled by Tote & Table; timing varies by year and farm";

const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const span = (a, b) => (a <= b ? ALL.slice(a - 1, b) : [...ALL.slice(a - 1), ...ALL.slice(0, b)]);

export const produce = [
  // ---------------------------------------------------------------- spring
  ["ramps", span(4, 5), [4, 5], { note: "Wild spring onions with a short season. Use leaves and bulbs; they're strong, so a little goes far." }],
  ["dandelion greens", span(4, 5), [4, 5], { note: "Youngest leaves are least bitter. Good wilted with garlic or in a salad with a warm dressing." }],
  ["pea shoots", span(4, 6), [5], { note: "Tender tendrils that taste like peas. Toss raw into salads or stir in at the end of a stir-fry." }],
  ["watercress", [...span(4, 6), 9, 10], [5], {}],
  ["asparagus", span(4, 6), [5], { note: "Snap off the woody ends. Thin spears roast in 8 minutes; thick ones are best peeled at the base." }],
  ["rhubarb", span(5, 6), [5, 6], { note: "Only the stalks are edible; throw away the leaves." }],
  ["radishes", [5, 6, 9, 10], [5, 6], { note: "Spring and fall crops. Roasting turns them mild and juicy." }],
  ["spinach", [...span(4, 6), ...span(9, 11)], [5, 10], { note: "Cool-weather crop, sweetest in spring and fall." }],
  ["arugula", [5, 6, 9, 10], [5, 6, 9], {}],
  ["lettuce", span(5, 10), [6, 9], {}],
  ["romaine lettuce", span(5, 10), [6, 9], {}],
  ["bok choy", [5, 6, 9, 10], [5, 9], {}],
  ["scallions", span(5, 10), [5, 6], { basic: true }],
  ["strawberries", span(6, 7), [6], { note: "Local berries are soft and very sweet; eat within a day or two and wash just before eating." }],
  ["peas", span(6, 7), [6], { note: "Shell them the day you buy them; their sugar turns starchy fast." }],
  ["snap peas", span(6, 7), [6], {}],
  ["snow peas", span(6, 7), [6], {}],
  ["fava beans", span(6, 7), [6], {}],
  ["garlic scapes", [6], [6], { note: "The curly flower stalks of garlic. Chop into stir-fries or blend into pesto." }],
  ["kohlrabi", [6, 7, 9, 10], [6, 10], {}],

  // ---------------------------------------------------------------- summer
  ["cherries", span(6, 7), [7], {}],
  ["apricots", [7], [7], {}],
  ["currants", [7], [7], {}],
  ["gooseberries", [7], [7], {}],
  ["blueberries", span(7, 8), [7, 8], { note: "Freeze extras on a tray, then bag them, for smoothies and baking all winter." }],
  ["raspberries", span(7, 9), [7], {}],
  ["blackberries", span(7, 8), [8], {}],
  ["peaches", span(7, 9), [8], { note: "Ripe peaches smell sweet at the stem and give a little. Ripen hard ones on the counter, not in the fridge." }],
  ["nectarines", span(7, 9), [8], {}],
  ["plums", span(8, 9), [8, 9], {}],
  ["watermelon", span(8, 9), [8], {}],
  ["cantaloupe", span(8, 9), [8], {}],
  ["honeydew", span(8, 9), [8, 9], {}],
  ["zucchini", span(6, 9), [7, 8], { note: "Smaller ones have fewer seeds and more flavor." }],
  ["yellow squash", span(6, 9), [7, 8], {}],
  ["swiss chard", span(6, 11), [7, 8, 9], {}],
  ["basil", span(7, 9), [7, 8], { note: "Keep it like flowers, stems in a glass of water on the counter; the fridge turns it black." }],
  ["cucumber", span(7, 9), [7, 8], {}],
  ["persian cucumbers", span(7, 9), [7, 8], {}],
  ["green beans", span(7, 9), [7, 8], {}],
  ["corn on the cob", span(7, 9), [8], { note: "Sweetest the day it's picked. Keep it cold and cook it soon." }],
  ["tomatoes", span(7, 10), [8, 9], { note: "Never refrigerate a ripe summer tomato; it goes mealy. Keep stem side down on the counter." }],
  ["cherry tomatoes", span(7, 10), [8, 9], {}],
  ["heirloom tomatoes", span(8, 9), [8, 9], {}],
  ["beefsteak tomatoes", span(8, 9), [8, 9], {}],
  ["roma tomatoes", span(8, 9), [8, 9], {}],
  ["eggplant", span(8, 9), [8, 9], {}],
  ["bell pepper", span(8, 10), [8, 9], {}],
  ["red bell pepper", span(8, 10), [8, 9], {}],
  ["green bell pepper", span(7, 10), [8, 9], {}],
  ["jalapeno", span(8, 10), [8, 9], {}],
  ["poblano peppers", span(8, 10), [8, 9], {}],
  ["tomatillos", span(8, 9), [8, 9], {}],
  ["okra", span(8, 9), [8], {}],
  ["edamame", span(8, 9), [9], {}],
  ["lima beans", span(8, 9), [9], {}],

  // ---------------------------------------------------------------- autumn (many keep through winter)
  ["garlic", span(7, 3), [7, 8], { stored: span(10, 3), basic: true }],
  ["onion", span(7, 4), [8, 9], { stored: span(11, 4), basic: true }],
  ["yellow onion", span(7, 4), [8, 9], { stored: span(11, 4), basic: true }],
  ["red onion", span(7, 4), [8, 9], { stored: span(11, 4), basic: true }],
  ["shallots", span(8, 3), [8, 9], { stored: span(11, 3), basic: true }],
  ["potatoes", span(7, 5), [9, 10], { stored: span(12, 5), basic: true }],
  ["baby potatoes", span(7, 9), [7, 8], { note: "Early, thin-skinned potatoes. No need to peel." }],
  ["red potatoes", span(7, 5), [9, 10], { stored: span(12, 5), basic: true }],
  ["yukon gold potatoes", span(7, 5), [9, 10], { stored: span(12, 5), basic: true }],
  ["carrots", span(7, 4), [9, 10, 11], { stored: span(12, 4), basic: true }],
  ["beets", span(6, 4), [9, 10], { stored: span(12, 4), note: "Cook the greens like chard." }],
  ["cabbage", span(7, 4), [9, 10, 11], { stored: span(12, 4) }],
  ["red cabbage", span(8, 3), [9, 10, 11], { stored: span(12, 3) }],
  ["napa cabbage", [6, 7, 9, 10, 11], [9, 10], {}],
  ["broccoli", [6, 7, 9, 10, 11], [9, 10], {}],
  ["cauliflower", [6, 7, 9, 10, 11], [9, 10], {}],
  ["fennel", span(7, 10), [9, 10], {}],
  ["leeks", span(8, 12), [10, 11], { note: "Grit hides between the layers: slice first, then swish in a bowl of water." }],
  ["kale", span(6, 12), [10, 11, 12], { note: "A frost makes it sweeter. Strip the leaves off tough stems." }],
  ["collard greens", span(6, 12), [10, 11], {}],
  ["brussels sprouts", span(9, 12), [10, 11], { note: "Roast cut side down in a hot oven until dark brown." }],
  ["escarole", span(9, 11), [10], {}],
  ["radicchio", span(9, 11), [10], {}],
  ["endive", span(9, 11), [10], {}],
  ["daikon", span(9, 12), [10, 11], {}],
  ["turnips", [5, 6, ...span(9, 2)], [10, 11], { stored: span(12, 2) }],
  ["rutabaga", span(10, 3), [11, 12, 1], { stored: span(12, 3) }],
  ["parsnips", span(10, 4), [11, 12, 1], { stored: span(1, 4), note: "Cold makes them sweeter. Roast with carrots, or mash with potatoes." }],
  ["celery root", span(10, 3), [10, 11], { stored: span(12, 3) }],
  ["horseradish", [10, 11, 3, 4], [10], {}],
  ["apples", span(8, 5), [9, 10], { stored: span(12, 5), note: "New York grows dozens of kinds. Store them cold, away from other produce." }],
  ["honeycrisp apples", span(9, 3), [9, 10], { stored: span(12, 3) }],
  ["gala apples", span(9, 4), [9, 10], { stored: span(12, 4) }],
  ["fuji apples", span(10, 5), [10, 11], { stored: span(12, 5) }],
  ["pears", span(8, 1), [9, 10], { stored: span(12, 1), note: "Pears ripen off the tree: leave them on the counter until the neck gives." }],
  ["bosc pears", span(9, 1), [9, 10], { stored: span(12, 1) }],
  ["grapes", span(9, 10), [9], {}],
  ["quince", span(10, 11), [10], { note: "Too hard and sour to eat raw; poach or bake it and it turns pink and fragrant." }],
  ["cranberries", span(9, 12), [10, 11], { note: "Grown in Massachusetts and New Jersey bogs. Freeze bags whole; they keep for a year." }],
  ["pumpkin", span(9, 11), [10], { note: "For cooking, pick small sugar or pie pumpkins, not big carving ones." }],
  ["butternut squash", span(9, 3), [10, 11], { stored: span(12, 3) }],
  ["acorn squash", span(9, 2), [10, 11], { stored: span(12, 2) }],
  ["delicata squash", span(9, 12), [9, 10], { note: "Thin skin you can eat, so just seed, slice and roast." }],
  ["spaghetti squash", span(9, 12), [10], {}],
  ["sweet potato", span(9, 3), [10, 11], { stored: span(12, 3) }],

  // ---------------------------------------------------------------- winter, shipped in from warmer states
  ["navel oranges", span(11, 4), [12, 1, 2], { grown: "shipped" }],
  ["oranges", span(11, 4), [12, 1, 2], { grown: "shipped" }],
  ["blood oranges", span(12, 3), [1, 2], { grown: "shipped" }],
  ["clementines", span(11, 2), [12, 1], { grown: "shipped" }],
  ["mandarins", span(11, 2), [12, 1], { grown: "shipped" }],
  ["grapefruit", span(11, 4), [1, 2], { grown: "shipped" }],
  ["meyer lemons", span(12, 3), [1, 2], { grown: "shipped", note: "Sweeter and more floral than regular lemons; use the zest too." }],
  ["pomegranate", span(10, 1), [11, 12], { grown: "shipped", note: "Score the skin, break it open in a bowl of water, and the seeds sink while the pith floats." }],
  ["persimmons", span(10, 12), [11], { grown: "shipped" }],
  ["artichokes", span(3, 5), [4], { grown: "shipped" }],
];

// Calendar seasons used by recipe tags
export const SEASON_MONTHS = { winter: [12, 1, 2], spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11] };
// The season an item belongs to for recipes: the one holding most of its peak months (ties go to the earlier
// peak month), so tomatoes peaking in August and September count as summer, not fall.
export const peakSeason = (peak) => {
  const score = (s) => peak.filter((m) => SEASON_MONTHS[s].includes(m)).length;
  const best = Math.max(...Object.keys(SEASON_MONTHS).map(score));
  return Object.keys(SEASON_MONTHS).find((s) => score(s) === best && SEASON_MONTHS[s].includes(peak[0]))
    ?? Object.keys(SEASON_MONTHS).find((s) => score(s) === best);
};
