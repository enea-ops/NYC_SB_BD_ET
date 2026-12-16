// Freezer guidance for each storage guide: how long it keeps frozen (for best quality) and the best way to freeze it.
// Written in our own words from the same public U.S. government sources as storage.mjs:
//   FoodSafety.gov cold storage chart and USDA FSIS "Freezing and Food Safety"
//   (https://www.fsis.usda.gov/food-safety/safe-food-handling-and-preparation/food-safety-basics/freezing-and-food-safety),
//   USDA FoodKeeper, the National Center for Home Food Preservation (University of Georgia, USDA-funded)
//   for blanching, and CDC breast milk and infant formula guidance.
// Food kept at 0°F (-18°C) stays safe indefinitely; these times are for best taste and texture.
// keeps: short text, or "Don't freeze". tip: how to freeze and thaw it.
export const SOURCE = "Adapted from FoodSafety.gov, USDA FSIS Freezing and Food Safety, USDA FoodKeeper, the National Center for Home Food Preservation and CDC guidance";

export const freezer = {
  // ---- produce ----
  leafy_greens: ["8 to 12 months, for cooking", "Salad leaves turn limp, so only freeze greens you'll cook. Blanch sturdy greens like kale or collards for 2 minutes, chill in ice water, squeeze dry and freeze in portions. Spinach can go straight into smoothies from frozen."],
  tender_herbs: ["about 6 months", "Chop and pack into ice cube trays, then top with water or olive oil and freeze. Drop a cube straight into soups, sauces and stir-fries."],
  basil: ["about 6 months", "Blend basil with olive oil (or make pesto without the cheese) and freeze it in ice cube trays. Whole leaves turn black in the freezer."],
  hardy_herbs: ["about 6 months", "Freeze sprigs flat in a bag, or chopped in oil in ice cube trays. Drying is just as good: hang small bunches somewhere airy for a week or two."],
  scallions: ["3 to 6 months, for cooking", "Slice, spread on a tray to freeze, then bag. Use straight from frozen in cooked dishes; they lose their crunch."],
  berries: ["8 to 12 months", "Rinse, dry well, and freeze in a single layer on a lined tray before bagging, so they don't clump. Great in smoothies, oats and baking straight from frozen."],
  grapes_cherries: ["10 to 12 months", "Pit cherries and tray-freeze them, then bag. Frozen grapes make a sweet, icy snack (halve them for small children)."],
  bananas: ["2 to 3 months", "Peel first, then freeze in chunks or halves in a bag. The peel turns black and is hard to remove once frozen. Perfect for smoothies and banana bread."],
  ripen_then_chill: ["8 to 12 months, sliced", "Peel and slice ripe peaches, mangoes or pears and tray-freeze. Mash avocado with a little lemon or lime juice and freeze flat in a bag for 4 to 6 months."],
  apples: ["about 8 months, sliced", "Slices brown and soften, so toss them with lemon juice first and use them for baking. Applesauce freezes even better."],
  citrus: ["3 to 4 months (juice and zest)", "Whole citrus turns mushy. Zest it first, then juice it into ice cube trays. Freeze the zest flat in a small bag."],
  melons: ["8 to 12 months, cubed", "Cube and tray-freeze. Thawed melon is soft, so use it in smoothies or frozen drinks."],
  tomatoes: ["about 2 months", "Freeze whole tomatoes on a tray: the skins slip off under warm water when you use them. Frozen tomatoes are for sauces and soups, not salads."],
  potatoes: ["Raw: don't freeze. Cooked: 10 to 12 months", "Raw potatoes turn grainy and dark in the freezer. Freeze mashed potatoes, or par-cooked wedges and fries spread on a tray."],
  onions_garlic: ["about 8 months, chopped", "Chop and freeze flat in a double-bagged freezer bag (the smell travels). Use straight from frozen in cooking. Peeled garlic cloves freeze well too."],
  winter_squash: ["8 to 12 months, cooked or cubed", "Cube raw squash and tray-freeze it, or roast and mash it first and freeze in portions."],
  root_veg: ["8 to 12 months, blanched", "Peel and cut into pieces, blanch 2 to 3 minutes, chill in ice water, dry, and tray-freeze. Roast from frozen."],
  crucifers: ["8 to 12 months, blanched", "Cut into florets, blanch for 3 minutes, chill in ice water, dry well, then tray-freeze. Blanching stops the enzymes that make frozen vegetables taste off."],
  cabbage: ["8 to 12 months, for cooking", "Blanch wedges or shredded cabbage for 1 to 2 minutes before freezing. Frozen cabbage leaves soften, which makes them easy to roll for stuffed cabbage."],
  summer_veg: ["8 to 12 months (not cucumbers)", "Dice peppers and freeze raw on a tray. Blanch green beans and zucchini slices first. Cucumbers and eggplant don't freeze well raw."],
  asparagus: ["8 to 12 months, blanched", "Blanch spears 2 to 4 minutes depending on thickness, chill in ice water, dry, and freeze flat."],
  mushrooms: ["10 to 12 months, cooked", "Raw mushrooms turn rubbery. Sauté them first, cool, and freeze in portions for soups, sauces and omelets."],
  corn_peas: ["8 to 12 months, blanched", "Blanch corn on the cob 4 minutes, then cut the kernels off. Shell peas and blanch for 90 seconds. Chill, dry and tray-freeze."],
  celery: ["8 to 12 months, for cooking", "Chop and freeze for soups and stews; it won't be crisp again."],
  fresh_roots_spice: ["about 6 months", "Freeze ginger and turmeric whole in a bag and grate it straight from frozen, skin and all."],
  hot_climate_produce: ["8 to 12 months, peeled", "Peel and cut yuca or taro and freeze. Peel very ripe plantains and freeze them whole for frying later."],
  sprouts: ["Don't freeze", "Sprouts and microgreens turn to mush in the freezer. Buy small amounts and eat them within a few days."],

  // ---- dairy and eggs ----
  milk: ["about 3 months", "Pour off a little to leave room for expansion. Thaw in the fridge and shake well: it may separate slightly but is fine to drink and cook with."],
  cream: ["3 to 4 months, for cooking", "Frozen cream works in cooking and baking but won't whip well. Freeze in small portions or ice cube trays."],
  cultured_dairy: ["1 to 2 months", "Yogurt freezes but turns grainy; use it in smoothies and baking. Sour cream and cottage cheese separate, so they're only good for cooked dishes."],
  hard_cheese: ["about 6 months", "Freeze in blocks of a half pound or less, or shredded. It crumbles once thawed, so it's best melted or cooked."],
  soft_cheese: ["about 3 months, for cooking", "Mozzarella and feta freeze for cooking; they turn crumbly. Cream cheese and fresh ricotta get grainy, so only freeze them for baked dishes."],
  butter: ["6 to 9 months", "Freeze butter in its wrapper inside a freezer bag so it doesn't pick up smells. Thaw sticks in the fridge, or grate frozen butter straight into pastry."],
  eggs: ["about 12 months, out of the shell", "Never freeze eggs in the shell: they crack. Beat whole eggs with a pinch of salt or sugar and freeze in portions. Whites freeze well on their own."],
  plant_milk: ["1 to 3 months", "Plant milks separate when frozen. Freeze them in ice cube trays for smoothies and cooking, and shake or blend after thawing."],
  juice: ["8 to 12 months", "Leave room at the top of the container for it to expand. Juice ice cubes are handy for smoothies and kids' drinks."],

  // ---- meat, fish and plant protein ----
  raw_poultry: ["9 months in pieces, 1 year whole", "Freeze it in the store tray only for a few weeks; for longer, overwrap or move it to freezer bags with the air pressed out. Thaw in the fridge (about a day per 5 lb) or in cold water, never on the counter."],
  ground_meat: ["3 to 4 months", "Press it flat in a freezer bag, about half an inch thick, so it freezes and thaws fast. Mark the date on the bag."],
  whole_cuts: ["4 to 12 months", "Steaks and roasts keep 4 to 12 months, chops 4 to 6. Wrap tightly in freezer paper or bags with no air to prevent freezer burn, which dries the surface but isn't unsafe."],
  cured_meat: ["1 to 2 months", "Bacon and sausages freeze for 1 to 2 months; their salt makes them go rancid faster. Freeze bacon in small stacks or rolled slices so you can take a few at a time."],
  deli_meat: ["1 to 2 months", "Freeze sliced meat in small portions with parchment between layers. It gets a little watery once thawed, so use it in cooked dishes or sandwiches."],
  fish: ["6 to 8 months lean, 2 to 3 months oily", "Wrap fillets tightly or vacuum seal. Thaw overnight in the fridge, or in its sealed bag under cold water. Lean fish such as cod keeps longer than oily fish such as salmon."],
  shellfish: ["3 to 6 months", "Freeze raw shrimp and scallops in sealed bags; buy them already frozen when you can. Don't freeze live clams or mussels in the shell at home."],
  smoked_fish: ["about 2 months", "Wrap tightly. The texture softens a little once thawed; it's still good on bagels or in dips."],
  tofu: ["3 to 5 months", "Drain, cube and freeze. Thawed tofu turns firm and spongy and soaks up marinades, which many people prefer for stir-fries."],

  // ---- bakery ----
  bread: ["about 3 months", "Slice before freezing so you can take what you need, and toast slices straight from frozen. Wrap loaves in a bag with the air squeezed out."],
  wraps: ["about 6 months", "Freeze tortillas and flatbreads with parchment between them so they peel apart. Warm in a dry pan from frozen."],
  fresh_dough: ["1 to 3 months", "Shape pizza dough into balls, oil lightly and freeze in bags. Thaw overnight in the fridge, then let it come to room temperature before stretching."],

  // ---- prepared and fermented ----
  dips: ["about 3 months (hummus, guacamole, pesto)", "Hummus, guacamole and pesto freeze well in small containers; stir after thawing. Dips made with sour cream, mayonnaise or cream cheese separate and don't freeze well."],
  fermented: ["Not needed", "Pickles, kimchi and miso already keep for months in the fridge. Freezing ruins pickles' crunch."],
  fresh_pasta: ["1 to 2 months", "Freeze fresh or filled pasta on a floured tray, then bag it. Cook straight from frozen, adding a minute or two."],

  // ---- frozen ----
  frozen: ["8 to 12 months for best quality", "Keep it at 0°F (-18°C). Press the air out of opened bags and clip them tight. Ice crystals inside the bag mean it partly thawed at some point; it's still safe if it stayed frozen, just drier."],
  ice_cream: ["2 to 4 months once opened", "Press parchment or wrap onto the surface before closing the lid to stop ice crystals."],

  // ---- cupboard ----
  dry_goods: ["Cooked rice and beans: about 6 months", "Dry rice, pasta and beans don't need the freezer. Cooked rice, grains and beans freeze well flat in bags in meal-size portions: reheat straight from frozen."],
  whole_grain: ["up to 1 year", "The freezer stops whole-grain flours, brown rice and nut flours going rancid. Let flour come to room temperature before baking."],
  baking_dry: ["White flour: 1 to 2 years", "Flour and sugar are fine in the cupboard. Freezing new flour for a few days is a common way to stop pantry moths if you've had them before."],
  canned: ["Leftovers: 1 to 2 months", "Never freeze food in the can. Move leftover beans, tomatoes, coconut milk or sauce into a freezer container or ice cube tray and freeze."],
  stock: ["2 to 3 months", "Freeze stock in ice cube trays or 1-cup containers so you can use a little at a time. Leave room at the top for it to expand."],
  nuts_seeds: ["up to 1 year", "Nuts and seeds stay fresh far longer in a sealed bag in the freezer and can be used straight from frozen."],
  nut_butter: ["Not needed", "Nut butters keep for months without freezing."],
  oils: ["Not needed", "Oils don't need freezing; keep them away from heat and light."],
  condiments_fridge: ["Don't freeze mayo", "Mayonnaise and creamy dressings separate. Leftover tomato paste, curry paste and pesto freeze well by the tablespoon on a lined tray."],
  shelf_condiments: ["Not needed", "These keep for a year or more in the cupboard."],
  syrups: ["Not needed", "Maple syrup can be frozen if you buy a big jug, but it keeps for a year in the fridge anyway."],
  spices: ["Not needed", "Spices fade rather than spoil, so buy small jars of the ones you use less often."],
  dried_fruit: ["up to 1 year", "The freezer keeps dried fruit soft for months; it doesn't freeze solid."],
  snacks: ["Not needed", "Keep chips and crackers sealed; stale ones crisp up in a low oven."],
  coffee_tea: ["unopened beans: 1 to 2 months", "Only freeze coffee beans in a sealed, unopened bag, and don't put them back once opened: moisture from thawing dulls the flavor."],
  drinks: ["Not needed", "Never freeze canned or bottled drinks: they can burst."],
  chocolate: ["up to 1 year", "Wrap well. Let it come to room temperature before unwrapping so moisture doesn't form on it."],

  // ---- baby ----
  baby_jar: ["Homemade purees: 1 to 2 months", "Freeze homemade purees in ice cube trays, then pop the cubes into a labeled bag. Thaw in the fridge. Don't freeze opened store jars or pouches."],
  baby_dry: ["Not needed", "Keep the box or tub sealed and dry."],
  formula: ["Don't freeze", "Never freeze infant formula, powdered or prepared: it can separate and lose nutrients. Make each bottle fresh."],
  breast_milk: ["6 months best, up to 12", "Freeze in small, dated portions (2 to 4 oz) at the back of the freezer. Thaw in the fridge or under warm water, never in the microwave, and use within 24 hours once thawed. Don't refreeze."],
};

// General ways to make food last longer, shown in the pantry. Own words from the same sources.
export const keepLonger = [
  ["Freeze it the right way", "Cool food quickly, then freeze it in airtight bags or containers with the air pressed out. Freeze flat so it stacks and thaws fast. Label everything with the name and date."],
  ["Blanch vegetables first", "A quick boil (1 to 4 minutes) and an ice bath before freezing keeps vegetables' color, flavor and texture for months."],
  ["Tray-freeze fruit and small pieces", "Spread berries, chopped fruit, meatballs or cookie dough on a lined tray, freeze until hard, then bag them. They stay loose so you can take a handful."],
  ["Thaw safely", "Thaw in the fridge, in cold water (sealed, changing the water every 30 minutes) or in the microwave if you'll cook it right away. Never on the counter. Food thawed in the fridge can be refrozen."],
  ["Cook once, eat three times", "Soups, stews, chili, sauces, cooked grains and casseroles freeze well for 2 to 3 months. Freeze in single portions for nights you don't cook."],
  ["Quick pickles", "Sliced cucumbers, onions, carrots or peppers in a jar of hot vinegar, water, salt and a little sugar keep 2 to 4 weeks in the fridge."],
  ["First in, first out", "Put new groceries behind the old ones so the oldest gets used first, and keep a running list of what's in the freezer."],
  ["Home canning", "Canning low-acid food (vegetables, beans, meat) needs a pressure canner and a tested recipe. Follow the USDA Complete Guide to Home Canning; never improvise."],
];
