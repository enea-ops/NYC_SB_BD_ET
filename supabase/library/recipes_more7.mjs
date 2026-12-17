// Tote & Table originals, batch 10: filling the thinnest parts of the library.
//   - Spring: the season had the fewest recipes (asparagus, peas, ramps, rhubarb, radishes, watercress, greens)
//   - More world cuisines that were thin: Vietnamese, Korean, Japanese, Thai, African, Australian
//   - Pressure cooker, air fryer and slow cooker recipes
//   - Cooking for one
//   - Babies and toddlers (same conservative rules as earlier infant batches)
//   - Sauces, condiments and drinks
// Every recipe here was written from scratch for Tote & Table: no recipe text, ingredient list or method was copied or
// paraphrased from any site, book, show or chef. Classic dish names (chakalaka, yassa, harira, shogayaki) are generic
// and marked "-style" where our version is a simplified home take. Nutrition and cost are per-serving estimates.
// Infant recipes: no honey, added salt or added sugar, cow's milk only in cooking, everything soft enough to squash
// between two fingers, allergens named and introduced one at a time, checked against CDC guidance.

const AD = "adult_18_64", OL = "older_65", TE = "teen_13_17", CH = "child_6_12", PS = "preschool_2_5",
  TD = "toddler_12_24", I6 = "infant_6_8", I9 = "infant_9_11";
const GROWN = [TE, AD, OL];
const FAMILY = [PS, CH, TE, AD, OL, "family_friendly"];
const KIDS = [CH, TE, AD, OL, "family_friendly"];
const LITTLE = [TD, PS, CH, AD, OL, "family_friendly"];
const BUSY = "busy_professionals", ONE = "cooking_for_one";
const KEEPS3 = "Fridge 3 to 4 days in a covered container.";
const FREEZES = "Fridge 4 days, or freeze up to 3 months.";
const BABY_STORE = "Refrigerate in a covered container and use within 2 days, or freeze in small portions for up to 1 month. Serve from a separate bowl, not the storage container.";
const FRESH = "Best made fresh. Discard leftovers from baby's bowl.";
const TEMP = "Test the temperature on the inside of your wrist before serving.";
const NONE = "No major allergens.";

export const recipes = [
  // =================================================================== SPRING
  {
    t: "Ramp & Potato Hash with Fried Eggs", d: "Crisp potatoes tossed with garlicky spring ramps and topped with runny-yolk eggs. A short-season brunch.",
    cat: ["breakfast", "lunch"], aud: [...GROWN, PS, CH], cu: "american", sk: "easy",
    prep: 10, cook: 25, sv: 4, cost: 2.2, m: ["stovetop"], eq: ["skillet", "knife_board"], kd: 2, st: "Hash keeps 2 days; fry fresh eggs to serve.", sea: ["spring"],
    ing: [["yukon gold potatoes", "1 1/2 lb", "cut in 1/2-inch cubes"], ["ramps", "1 bunch", "bulbs and leaves separated, chopped"], ["olive oil", "2 tbsp"], ["butter", "1 tbsp"], ["eggs", "4"], ["smoked paprika", "1/2 tsp"], ["salt", "1/2 tsp"], ["black pepper", "1/2 tsp"], ["hot sauce", "to serve", "", true]],
    steps: ["Cover the potatoes with salted water, bring to a boil and cook 4 minutes until just tender at the edges. Drain well and let them steam dry.", "Heat the oil in a large skillet over medium-high. Spread the potatoes out and leave them 5 to 6 minutes until browned underneath, then turn and brown 6 minutes more.", "Add the ramp bulbs, paprika, salt and pepper and cook 2 minutes. Stir in the ramp leaves until just wilted.", "Push the hash to the sides, melt the butter in the middle and fry the eggs until the whites are set. Serve with hot sauce. For anyone pregnant or very young, cook the yolks firm."],
    n: [300, 11, 31, 15, 4, 2, 420],
  },
  {
    t: "Lemony Asparagus Pasta with Ricotta", d: "Spring asparagus cooked with the pasta, then tossed with lemon, ricotta and Parmesan for a creamy no-cream sauce.",
    cat: ["dinner"], aud: [...FAMILY, BUSY], cu: "italian", sk: "beginner",
    prep: 10, cook: 15, sv: 4, cost: 2.0, m: ["boiled", "stovetop"], eq: ["stockpot", "mixing_bowl", "grater"], kd: 2, st: "Fridge 2 days; loosen with a splash of water when reheating.", sea: ["spring"], diets: ["mediterranean"],
    ing: [["penne", "12 oz"], ["asparagus", "1 lb", "woody ends snapped off, cut in 1-inch pieces"], ["ricotta", "1 cup"], ["parmesan", "1/2 cup", "finely grated"], ["lemon", "1", "zest and juice"], ["garlic", "1 clove", "grated"], ["olive oil", "2 tbsp"], ["black pepper", "1/2 tsp"], ["salt", "1/2 tsp"], ["basil", "a handful", "torn", true]],
    steps: ["Boil the pasta in well-salted water. Add the asparagus for the last 3 minutes.", "Meanwhile stir the ricotta, Parmesan, lemon zest, garlic, oil, salt and pepper in a big bowl.", "Scoop out 1 cup of the pasta water, then drain. Whisk about 1/2 cup of the hot water into the ricotta to make it creamy.", "Toss in the pasta and asparagus, adding more water until glossy. Finish with lemon juice and basil."],
    n: [480, 21, 68, 14, 5, 4, 440],
  },
  {
    t: "Spring Pea & Mint Soup", d: "Bright green, silky soup that takes 20 minutes. Fresh peas in season, frozen any other time.",
    cat: ["lunch", "soup_stew"], aud: [...FAMILY], cu: "british", sk: "beginner",
    prep: 10, cook: 15, sv: 4, cost: 1.4, m: ["stovetop"], eq: ["saucepan", "blender", "knife_board"], fz: true, kd: 3, st: FREEZES, sea: ["spring"], diets: ["reduced_sodium"],
    ing: [["fresh peas", "4 cups", "or frozen"], ["leeks", "1", "white and light green parts, sliced and rinsed"], ["potatoes", "1 small", "peeled, diced"], ["low-sodium chicken broth", "3 cups", "or vegetable stock"], ["mint", "1/4 cup", "leaves"], ["butter", "1 tbsp"], ["lemon", "1/2", "juiced"], ["plain yogurt", "4 tbsp", "to serve", true], ["salt", "1/4 tsp"], ["black pepper", "1/4 tsp"]],
    steps: ["Melt the butter in a saucepan over medium and soften the leek 5 minutes without browning.", "Add the potato and broth, simmer 8 minutes until the potato is soft.", "Add the peas and simmer 3 minutes, just until tender and still bright green. Take off the heat and add the mint.", "Blend until very smooth (let it cool a little first and leave the lid vented). Season with lemon, salt and pepper and swirl in yogurt."],
    n: [190, 10, 29, 4, 8, 10, 260],
  },
  {
    t: "Roasted Radishes with Butter & Chives", d: "Roasting tames the bite of radishes and turns them juicy and mellow. A surprise side for spring.",
    cat: ["side"], aud: GROWN, cu: "french", sk: "beginner",
    prep: 5, cook: 20, sv: 4, cost: 1.0, m: ["roasted", "oven_baked"], eq: ["sheet_pan", "knife_board"], kd: 2, st: "Fridge 2 days.", sea: ["spring"],
    ing: [["radishes", "2 bunches", "trimmed and halved"], ["olive oil", "1 tbsp"], ["butter", "1 tbsp"], ["chives", "2 tbsp", "snipped"], ["lemon", "1/2", "zest"], ["flaky sea salt", "a pinch"], ["black pepper", "1/4 tsp"]],
    steps: ["Heat the oven to 425°F. Toss the radishes with the oil and pepper and spread cut side down on a sheet pan.", "Roast 18 to 20 minutes until the cut sides are golden and a knife slides in easily.", "Toss with the butter while hot, then the chives, lemon zest and flaky salt."],
    n: [70, 1, 3, 6, 1, 2, 130],
  },
  {
    t: "Watercress, Radish & Egg Salad with Buttermilk Dressing", d: "Peppery cress, crisp radishes and jammy eggs in a tangy herb dressing.",
    cat: ["lunch", "salad"], aud: GROWN, cu: "american", sk: "beginner",
    prep: 15, cook: 10, sv: 4, cost: 1.8, m: ["boiled", "no_cook"], eq: ["saucepan", "mixing_bowl", "whisk", "knife_board"], kd: 1, st: "Dress just before eating; dressing keeps 4 days.", sea: ["spring"],
    ing: [["watercress", "2 bunches", "thick stems trimmed"], ["radishes", "6", "thinly sliced"], ["eggs", "4"], ["buttermilk", "1/3 cup"], ["mayonnaise", "2 tbsp"], ["dill", "1 tbsp", "chopped"], ["chives", "1 tbsp", "snipped"], ["lemon", "1/2", "juiced"], ["garlic", "1/2 clove", "grated"], ["black pepper", "1/2 tsp"], ["salt", "1/4 tsp"]],
    steps: ["Lower the eggs into boiling water and cook 8 minutes for jammy yolks (10 for firm). Cool in cold water and peel.", "Whisk the buttermilk, mayonnaise, dill, chives, lemon, garlic, salt and pepper.", "Toss the watercress and radishes with half the dressing. Top with the halved eggs and spoon the rest over."],
    n: [170, 9, 5, 13, 1, 3, 310],
  },
  {
    t: "Snap Pea & Chicken Ginger Stir-Fry", d: "Crunchy sugar snaps and tender chicken in a quick ginger-garlic sauce.",
    cat: ["dinner"], aud: [...FAMILY, BUSY], cu: "chinese", sk: "easy",
    prep: 15, cook: 10, sv: 4, cost: 2.6, m: ["stovetop"], eq: ["wok", "knife_board", "mixing_bowl"], kd: 3, st: KEEPS3, sea: ["spring"],
    ing: [["chicken breast", "1 1/4 lb", "thinly sliced"], ["snap peas", "3 cups", "strings pulled"], ["scallions", "4", "cut in 2-inch lengths"], ["ginger", "2 tbsp", "cut in matchsticks"], ["garlic", "3 cloves", "sliced"], ["low-sodium soy sauce", "2 tbsp"], ["oyster sauce", "1 tbsp"], ["cornstarch", "2 tsp"], ["toasted sesame oil", "1 tsp"], ["vegetable oil", "2 tbsp"], ["jasmine rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Toss the chicken with 1 tablespoon soy sauce and 1 teaspoon cornstarch. Stir the rest of the soy, oyster sauce, cornstarch and 1/3 cup water in a cup.", "Heat 1 tablespoon oil in a wok over high. Spread out the chicken and sear 2 minutes, then stir-fry 2 minutes until just cooked (165°F). Move to a plate.", "Add the rest of the oil, then the ginger, garlic and white parts of the scallions for 30 seconds. Add the snap peas and toss 2 minutes until bright.", "Return the chicken, pour in the sauce and toss until glossy. Add the scallion greens and sesame oil and serve over rice."],
    n: [380, 34, 38, 10, 3, 5, 620],
  },
  {
    t: "Garlicky Dandelion Greens with White Beans", d: "Young spring greens wilted with garlic and chili, then tossed with creamy beans. Great on toast.",
    cat: ["side", "lunch"], aud: GROWN, cu: "italian", sk: "beginner",
    prep: 10, cook: 10, sv: 4, cost: 1.5, m: ["stovetop", "boiled"], eq: ["skillet", "stockpot", "knife_board"], kd: 3, st: KEEPS3, sea: ["spring"], diets: ["mediterranean"],
    ing: [["dandelion greens", "2 bunches", "thick stems trimmed, cut in 2-inch pieces"], ["cannellini beans", "1 can (15 oz)", "rinsed"], ["garlic", "4 cloves", "sliced"], ["chili flakes", "1/4 tsp"], ["extra virgin olive oil", "3 tbsp"], ["lemon", "1/2", "juiced"], ["salt", "1/4 tsp"], ["sourdough bread", "4 slices", "toasted, to serve", true]],
    steps: ["Blanch the greens in boiling salted water 2 minutes to soften their bitterness. Drain and squeeze out the water.", "Warm the oil with the garlic and chili flakes in a skillet over medium until the garlic just turns golden.", "Add the beans and a splash of water and warm through, then the greens. Toss 2 minutes.", "Finish with lemon and salt. Eat as a side or piled onto toast."],
    n: [210, 8, 22, 11, 7, 1, 290],
  },
  {
    t: "Asparagus & Goat Cheese Puff Pastry Tart", d: "Store-bought puff pastry, a lemony goat cheese layer and a row of spears. Looks fancy, takes minutes.",
    cat: ["lunch", "appetizer"], aud: GROWN, cu: "french", sk: "easy",
    prep: 15, cook: 25, sv: 6, cost: 2.4, m: ["oven_baked"], eq: ["sheet_pan", "mixing_bowl"], kd: 2, st: "Best the day it's baked; fridge 2 days and re-crisp in the oven.", sea: ["spring"], occ: ["picnic", "holiday"],
    ing: [["puff pastry", "1 sheet", "thawed"], ["asparagus", "1 lb", "thin spears, woody ends snapped off"], ["goat cheese", "4 oz", "softened"], ["ricotta", "1/2 cup"], ["lemon", "1", "zest"], ["eggs", "1", "beaten, for brushing"], ["olive oil", "1 tbsp"], ["black pepper", "1/2 tsp"], ["fresh thyme", "1 tsp", "leaves", true]],
    steps: ["Heat the oven to 400°F. Unroll the pastry onto a lined sheet pan and score a 1-inch border without cutting through. Prick the middle all over with a fork.", "Mash the goat cheese, ricotta, lemon zest and pepper and spread it inside the border.", "Lay the asparagus over it in a row, alternating tips, and brush them with the oil. Brush the border with egg.", "Bake 22 to 25 minutes until the pastry is puffed and deep golden. Scatter thyme and cut into squares."],
    n: [330, 11, 21, 23, 2, 2, 300],
  },
  {
    t: "Spring Vegetable Fried Rice", d: "Day-old rice fried with asparagus, peas, scallions and eggs. Clears out the spring vegetable drawer.",
    cat: ["dinner", "lunch"], aud: [...FAMILY, BUSY], cu: "chinese", sk: "beginner",
    prep: 10, cook: 12, sv: 4, cost: 1.6, m: ["stovetop"], eq: ["wok", "knife_board"], kd: 3, st: KEEPS3, sea: ["spring"],
    ing: [["white rice", "4 cups", "cooked and chilled"], ["asparagus", "1/2 lb", "sliced 1/2 inch"], ["peas", "1 cup", "fresh or frozen"], ["snap peas", "1 cup", "sliced"], ["scallions", "4", "sliced"], ["eggs", "3", "beaten"], ["garlic", "2 cloves", "minced"], ["low-sodium soy sauce", "2 tbsp"], ["toasted sesame oil", "1 tsp"], ["vegetable oil", "2 tbsp"], ["white pepper", "1/4 tsp"]],
    steps: ["Heat 1 tablespoon oil in a wok over high. Scramble the eggs until just set, then move to a plate.", "Add the rest of the oil, then the asparagus and snap peas. Stir-fry 2 minutes, add the garlic and white parts of the scallions for 30 seconds.", "Add the rice, pressing out any clumps, and let it sit 1 minute to toast before tossing. Repeat twice.", "Add the peas, soy sauce, white pepper and eggs and toss until hot. Finish with sesame oil and scallion greens."],
    n: [360, 12, 56, 10, 4, 4, 420],
  },
  {
    t: "Rhubarb Oat Crumble", d: "Tart pink rhubarb under a buttery oat and brown sugar topping. Serve warm with yogurt or ice cream.",
    cat: ["dessert"], aud: FAMILY, cu: "british", sk: "beginner",
    prep: 15, cook: 40, sv: 6, cost: 1.5, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl", "knife_board"], ma: true, kd: 4, st: "Room temperature 1 day, fridge 4 days.", sea: ["spring"],
    ing: [["rhubarb", "1 1/2 lb", "stalks only, cut in 1-inch pieces"], ["strawberries", "1 cup", "halved", true], ["sugar", "1/2 cup"], ["cornstarch", "1 tbsp"], ["orange juice", "2 tbsp"], ["rolled oats", "3/4 cup"], ["flour", "1/2 cup"], ["brown sugar", "1/3 cup"], ["cinnamon", "1/2 tsp"], ["butter", "6 tbsp", "cold, cubed"], ["salt", "a pinch"]],
    steps: ["Heat the oven to 375°F. Toss the rhubarb (and strawberries if using) with the sugar, cornstarch and orange juice in a baking dish. Throw away any rhubarb leaves: they are not edible.", "Rub the oats, flour, brown sugar, cinnamon, salt and butter together with your fingers until clumpy.", "Scatter the topping over the fruit and bake 35 to 40 minutes until bubbling at the edges and golden on top. Cool 10 minutes."],
    n: [300, 4, 47, 12, 3, 29, 70],
  },
  {
    t: "Strawberry Rhubarb Compote", d: "A quick spoonable sauce for yogurt, oatmeal, pancakes or ice cream.",
    cat: ["sauce_condiment", "breakfast"], aud: FAMILY, cu: "american", sk: "beginner",
    prep: 5, cook: 15, sv: 8, cost: 0.6, m: ["stovetop"], eq: ["saucepan", "knife_board"], fz: true, ma: true, kd: 7, st: "Fridge 1 week in a jar, or freeze 3 months.", sea: ["spring", "summer"],
    ing: [["rhubarb", "3 stalks", "sliced"], ["strawberries", "2 cups", "hulled, quartered"], ["sugar", "1/3 cup"], ["lemon", "1/2", "juiced"], ["vanilla extract", "1/2 tsp"]],
    steps: ["Put the rhubarb, strawberries, sugar and 2 tablespoons water in a saucepan.", "Simmer over medium-low 10 to 12 minutes, stirring now and then, until the rhubarb collapses.", "Stir in the lemon and vanilla. It thickens as it cools."],
    n: [55, 0, 14, 0, 1, 12, 2],
  },
  {
    t: "Sheet-Pan Salmon with Asparagus & Dill Yogurt", d: "Salmon and asparagus roast together in 15 minutes; a cool dill yogurt goes on top.",
    cat: ["dinner"], aud: [...GROWN, "pregnant", BUSY], cu: "mediterranean", sk: "beginner",
    prep: 10, cook: 15, sv: 4, cost: 4.2, m: ["sheet_pan", "roasted"], eq: ["sheet_pan", "mixing_bowl"], kd: 2, st: "Fridge 2 days; good cold over greens.", sea: ["spring"], diets: ["mediterranean"],
    ing: [["salmon", "4 fillets (5 oz each)"], ["asparagus", "1 lb", "woody ends snapped off"], ["olive oil", "2 tbsp"], ["lemon", "1", "half sliced, half juiced"], ["greek yogurt", "1/2 cup"], ["dill", "2 tbsp", "chopped"], ["garlic", "1 clove", "grated"], ["salt", "1/2 tsp"], ["black pepper", "1/2 tsp"]],
    steps: ["Heat the oven to 425°F. Toss the asparagus with 1 tablespoon oil, a pinch of salt and pepper and spread on a sheet pan.", "Nestle in the salmon, brush with the rest of the oil, season and top with lemon slices.", "Roast 12 to 15 minutes until the salmon flakes and reaches 145°F.", "Stir the yogurt, dill, garlic, lemon juice and a pinch of salt. Spoon over to serve."],
    n: [360, 35, 7, 21, 3, 3, 400],
  },

  // =================================================================== VIETNAMESE
  {
    t: "Caramel Ginger Chicken", d: "Chicken thighs simmered in a dark, savory caramel with fish sauce and lots of ginger. A Vietnamese home-style braise.",
    cat: ["dinner"], aud: KIDS, cu: "vietnamese", sk: "easy",
    prep: 10, cook: 30, sv: 4, cost: 2.0, m: ["stovetop", "one_pot"], eq: ["skillet", "knife_board"], ma: true, kd: 4, st: KEEPS3,
    ing: [["chicken thighs", "1 1/2 lb", "boneless, cut in bite-size pieces"], ["brown sugar", "3 tbsp"], ["fish sauce", "2 tbsp"], ["ginger", "3 tbsp", "cut in matchsticks"], ["shallots", "2", "sliced"], ["garlic", "3 cloves", "minced"], ["black pepper", "1 tsp"], ["vegetable oil", "1 tbsp"], ["scallions", "2", "sliced"], ["jasmine rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Heat the oil and sugar in a large skillet over medium, swirling, until the sugar melts and turns deep amber, about 3 minutes. Watch closely: it goes from brown to burnt fast.", "Carefully add the shallots, ginger and garlic (it will sputter) and stir 1 minute.", "Add the chicken, fish sauce, pepper and 1/3 cup water. Stir to coat, cover and simmer 15 minutes.", "Uncover and simmer 8 to 10 minutes more, stirring, until the sauce is thick and sticky and the chicken is 165°F. Top with scallions and serve with rice and a crisp vegetable."],
    n: [400, 34, 46, 9, 1, 11, 890],
  },
  {
    t: "Tofu Banh Mi Sandwiches", d: "Crispy soy-glazed tofu in a crusty roll with quick-pickled carrots, cucumber, cilantro and sriracha mayo.",
    cat: ["lunch", "dinner"], aud: [...GROWN, "students"], cu: "vietnamese", sk: "easy",
    prep: 20, cook: 15, sv: 4, cost: 2.3, m: ["stovetop", "no_cook"], eq: ["skillet", "mixing_bowl", "knife_board", "grater"], kd: 1, st: "Pickles keep 1 week; build sandwiches fresh.",
    ing: [["extra firm tofu", "14 oz", "pressed, sliced 1/2 inch"], ["baguette", "1", "cut in 4 and split"], ["carrots", "1", "shredded"], ["daikon", "1 cup", "shredded"], ["rice vinegar", "1/3 cup"], ["sugar", "1 tbsp"], ["cucumber", "1/2", "cut in spears"], ["cilantro", "1 bunch"], ["jalapeno", "1", "thinly sliced", true], ["mayonnaise", "1/4 cup"], ["sriracha", "1 tbsp"], ["low-sodium soy sauce", "2 tbsp"], ["vegetable oil", "2 tbsp"]],
    steps: ["Stir the vinegar, sugar and a pinch of salt until dissolved. Add the carrot and daikon and leave 15 minutes.", "Pat the tofu very dry. Fry in the oil over medium-high 3 to 4 minutes a side until golden. Add the soy sauce and turn to glaze.", "Mix the mayonnaise and sriracha. Warm the bread in the oven for a crisp crust.", "Spread the bread with sriracha mayo and fill with tofu, drained pickles, cucumber, cilantro and jalapeno."],
    n: [430, 19, 48, 19, 3, 7, 760],
  },
  {
    t: "Vietnamese-Style Chicken & Cabbage Salad", d: "Shredded chicken, cabbage, herbs and peanuts in a bright lime and fish sauce dressing. Crunchy and light.",
    cat: ["lunch", "salad", "meal_prep"], aud: [...GROWN, BUSY], cu: "vietnamese", sk: "beginner",
    prep: 20, cook: 0, sv: 4, cost: 2.0, m: ["no_cook"], eq: ["mixing_bowl", "knife_board", "whisk"], kd: 2, st: "Undressed salad keeps 2 days; dress when serving.", occ: ["lunchbox", "picnic"],
    ing: [["rotisserie chicken", "3 cups", "shredded"], ["cabbage", "1/2 small head", "very thinly sliced"], ["red cabbage", "1 cup", "thinly sliced"], ["carrots", "1", "shredded"], ["red onion", "1/4", "very thinly sliced"], ["mint", "1/2 cup", "leaves"], ["cilantro", "1/2 cup", "leaves"], ["roasted peanuts", "1/4 cup", "chopped"], ["lime", "2", "juiced"], ["fish sauce", "2 tbsp"], ["sugar", "1 tbsp"], ["garlic", "1 clove", "minced"], ["thai chilies", "1", "minced", true]],
    steps: ["Soak the sliced onion in cold water 10 minutes to soften its bite, then drain.", "Stir the lime juice, fish sauce, sugar, garlic, chili and 2 tablespoons water until the sugar dissolves.", "Toss the cabbages, carrot, onion and chicken with the dressing. Let sit 5 minutes.", "Add the herbs, toss again and top with peanuts."],
    n: [300, 31, 16, 13, 4, 9, 720],
  },
  {
    t: "Tofu in Tomato Sauce", d: "Golden tofu simmered in a quick, garlicky tomato and scallion sauce. A Vietnamese family-table favorite style, great over rice.",
    cat: ["dinner"], aud: [...FAMILY], cu: "vietnamese", sk: "beginner",
    prep: 10, cook: 20, sv: 4, cost: 1.3, m: ["stovetop"], eq: ["skillet", "knife_board"], kd: 3, st: KEEPS3,
    ing: [["tofu", "28 oz", "firm, cubed and patted dry"], ["tomatoes", "4", "chopped"], ["scallions", "4", "sliced"], ["garlic", "3 cloves", "minced"], ["low-sodium soy sauce", "1 tbsp"], ["fish sauce", "1 tbsp", "or more soy sauce for vegetarian"], ["sugar", "1 tsp"], ["vegetable oil", "3 tbsp"], ["black pepper", "1/4 tsp"], ["jasmine rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Heat 2 tablespoons oil in a nonstick skillet over medium-high and fry the tofu, turning, until golden on most sides, 8 to 10 minutes. Move to a plate.", "Add the rest of the oil, the garlic and white parts of the scallions and stir 30 seconds.", "Add the tomatoes, sugar, soy sauce, fish sauce and 1/4 cup water. Simmer 5 to 6 minutes, mashing some tomatoes, into a chunky sauce.", "Return the tofu and simmer 3 minutes to soak up the sauce. Top with scallion greens and pepper."],
    n: [360, 22, 36, 15, 3, 5, 560],
  },
  {
    t: "Lemongrass Beef & Green Bean Stir-Fry", d: "Thin-sliced beef with fragrant lemongrass, garlic and crisp green beans.",
    cat: ["dinner"], aud: [...GROWN, BUSY], cu: "vietnamese", sk: "easy",
    prep: 20, cook: 10, sv: 4, cost: 3.4, m: ["stovetop"], eq: ["wok", "knife_board", "mixing_bowl"], kd: 3, st: KEEPS3,
    ing: [["flank steak", "1 lb", "very thinly sliced across the grain"], ["lemongrass", "2 stalks", "tender inner part, minced very fine"], ["green beans", "3/4 lb", "trimmed, halved"], ["garlic", "3 cloves", "minced"], ["shallots", "1", "sliced"], ["fish sauce", "1 tbsp"], ["low-sodium soy sauce", "1 tbsp"], ["brown sugar", "2 tsp"], ["cornstarch", "1 tsp"], ["vegetable oil", "2 tbsp"], ["black pepper", "1/2 tsp"], ["rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Toss the beef with the lemongrass, half the garlic, fish sauce, sugar, cornstarch and pepper. Leave 10 minutes.", "Blanch the green beans in boiling water 2 minutes and drain.", "Heat 1 tablespoon oil in a wok over high. Sear the beef in one layer 1 minute, toss 1 minute more and move to a plate.", "Add the rest of the oil, shallot and garlic for 30 seconds, then the beans and soy sauce. Toss 2 minutes, return the beef and serve with rice."],
    n: [380, 28, 40, 12, 3, 5, 580],
  },
  {
    t: "Nuoc Cham Dipping Sauce", d: "The sweet, sour, salty dipping sauce for rolls, noodle bowls and grilled meat.",
    cat: ["sauce_condiment"], aud: [...GROWN, CH], cu: "vietnamese", sk: "beginner",
    prep: 5, cook: 0, sv: 8, cost: 0.2, m: ["no_cook"], eq: ["jar", "knife_board"], ma: true, kd: 7, st: "Fridge 1 week in a jar.",
    ing: [["fish sauce", "3 tbsp"], ["lime", "2", "juiced"], ["sugar", "3 tbsp"], ["garlic", "1 clove", "minced"], ["thai chilies", "1", "thinly sliced", true], ["carrots", "1 tbsp", "finely shredded", true]],
    steps: ["Stir the sugar into 1/2 cup warm water until dissolved.", "Add the fish sauce and lime juice and taste: it should be balanced, with no one flavor shouting. Adjust with more lime or sugar.", "Add the garlic, chili and carrot. Let sit 10 minutes before using."],
    n: [25, 1, 6, 0, 0, 5, 520],
  },

  // =================================================================== KOREAN
  {
    t: "Seasoned Spinach with Sesame", d: "Blanched spinach dressed with sesame oil, garlic and toasted seeds. A Korean banchan side ready in 10 minutes.",
    cat: ["side"], aud: [...FAMILY], cu: "korean", sk: "beginner",
    prep: 5, cook: 2, sv: 4, cost: 0.9, m: ["boiled", "no_cook"], eq: ["stockpot", "mixing_bowl"], ma: true, kd: 3, st: "Fridge 3 days; serve cold or room temperature.",
    ing: [["spinach", "1 lb", "mature leaves, washed"], ["toasted sesame oil", "2 tsp"], ["low-sodium soy sauce", "2 tsp"], ["garlic", "1 small clove", "grated"], ["scallions", "1", "minced"], ["sesame seeds", "1 tbsp", "toasted"]],
    steps: ["Blanch the spinach in boiling water 30 seconds, then plunge into cold water.", "Squeeze out as much water as you can, in handfuls. Cut the ball in 2 or 3 pieces and loosen it apart.", "Toss with the sesame oil, soy sauce, garlic, scallion and sesame seeds, using your hands to spread the seasoning evenly."],
    n: [60, 4, 5, 4, 3, 0, 200],
  },
  {
    t: "Doenjang Vegetable & Tofu Stew", d: "A deeply savory soybean paste stew with zucchini, potato, mushrooms and soft tofu. Warming and vegetarian.",
    cat: ["dinner", "soup_stew"], aud: GROWN, cu: "korean", sk: "easy",
    prep: 15, cook: 20, sv: 4, cost: 1.6, m: ["stovetop", "one_pot"], eq: ["saucepan", "knife_board"], kd: 3, st: KEEPS3, sea: ["autumn", "winter"],
    ing: [["doenjang", "3 tbsp"], ["gochugaru", "1 tsp", "", true], ["tofu", "14 oz", "medium or firm, cubed"], ["zucchini", "1", "cubed"], ["potatoes", "1", "peeled, cubed"], ["onion", "1/2", "chopped"], ["shiitake mushrooms", "4 oz", "sliced"], ["garlic", "2 cloves", "minced"], ["kombu", "1 piece (4 inch)", "", true], ["scallions", "2", "sliced"], ["jalapeno", "1", "sliced", true], ["rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Bring 4 cups water and the kombu to a simmer in a saucepan for 5 minutes, then lift out the kombu.", "Whisk in the doenjang until dissolved. Add the potato and onion and simmer 6 minutes.", "Add the zucchini, mushrooms, garlic and gochugaru and simmer 6 minutes more.", "Slip in the tofu and jalapeno and simmer 3 minutes. Top with scallions and serve bubbling with rice."],
    n: [330, 17, 49, 8, 5, 5, 780],
  },
  {
    t: "Gochujang Tofu & Broccoli", d: "Crisp tofu and broccoli in a sticky, sweet-spicy gochujang glaze.",
    cat: ["dinner"], aud: [...GROWN, "students"], cu: "korean", sk: "easy",
    prep: 15, cook: 20, sv: 4, cost: 1.9, m: ["stovetop"], eq: ["skillet", "mixing_bowl", "whisk"], kd: 3, st: KEEPS3,
    ing: [["extra firm tofu", "14 oz", "pressed, cubed"], ["broccoli", "1 large head", "small florets"], ["gochujang", "2 tbsp"], ["low-sodium soy sauce", "1 tbsp"], ["maple syrup", "1 tbsp"], ["rice vinegar", "1 tbsp"], ["garlic", "2 cloves", "grated"], ["cornstarch", "1 tbsp"], ["vegetable oil", "2 tbsp"], ["sesame seeds", "1 tsp"], ["rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Toss the tofu with the cornstarch. Whisk the gochujang, soy sauce, maple syrup, vinegar, garlic and 2 tablespoons water.", "Fry the tofu in the oil over medium-high, turning, until crisp all over, about 10 minutes. Move to a plate.", "Add the broccoli and 3 tablespoons water to the pan, cover and steam 3 minutes, then uncover and let the water cook off.", "Return the tofu, pour in the sauce and toss 1 minute until sticky. Top with sesame seeds and serve with rice."],
    n: [370, 18, 50, 12, 5, 8, 620],
  },
  {
    t: "Spicy Gochujang Pork Stir-Fry", d: "Thin pork tossed with onion, cabbage and a sweet-hot gochujang sauce. Wrap it in lettuce or eat it over rice.",
    cat: ["dinner"], aud: GROWN, cu: "korean", sk: "easy",
    prep: 15, cook: 12, sv: 4, cost: 2.6, m: ["stovetop"], eq: ["wok", "mixing_bowl", "knife_board", "grater"], kd: 3, st: KEEPS3,
    ing: [["pork shoulder", "1 lb", "or pork loin, very thinly sliced"], ["gochujang", "2 tbsp"], ["gochugaru", "1 tsp"], ["low-sodium soy sauce", "1 tbsp"], ["sugar", "1 tbsp"], ["garlic", "3 cloves", "grated"], ["ginger", "1 tsp", "grated"], ["onion", "1", "sliced"], ["cabbage", "2 cups", "chopped"], ["scallions", "3", "cut in 2-inch pieces"], ["vegetable oil", "1 tbsp"], ["toasted sesame oil", "1 tsp"], ["lettuce", "1 head", "leaves, for wrapping", true], ["rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Mix the gochujang, gochugaru, soy sauce, sugar, garlic and ginger. Toss with the pork and leave 10 minutes (or overnight in the fridge).", "Heat the oil in a wok over high. Add the pork in an even layer and sear 2 minutes.", "Add the onion and cabbage and stir-fry 5 to 6 minutes until the pork is cooked through (145°F) and the vegetables are tender-crisp.", "Toss in the scallions and sesame oil. Serve with rice and lettuce leaves for wrapping."],
    n: [430, 24, 46, 16, 3, 9, 600],
  },
  {
    t: "Korean-Style Ground Beef Rice Bowls", d: "Ground beef cooked in a soy, garlic and pear-sweetened sauce with quick cucumbers. Kid-friendly and fast.",
    cat: ["dinner", "meal_prep"], aud: [...FAMILY, BUSY], cu: "korean", sk: "beginner",
    prep: 10, cook: 12, sv: 4, cost: 2.4, m: ["stovetop"], eq: ["skillet", "grater", "knife_board", "mixing_bowl"], ma: true, kd: 4, st: "Beef keeps 4 days; cucumbers 2 days.",
    ing: [["lean ground beef", "1 lb"], ["asian pears", "1/2", "grated, or 1 tbsp brown sugar"], ["low-sodium soy sauce", "3 tbsp"], ["garlic", "4 cloves", "minced"], ["ginger", "1 tsp", "grated"], ["toasted sesame oil", "1 tbsp"], ["scallions", "3", "sliced"], ["persian cucumbers", "3", "thinly sliced"], ["rice vinegar", "2 tbsp"], ["sesame seeds", "1 tsp"], ["kimchi", "to serve", "", true], ["rice", "2 cups", "cooked, to serve"]],
    steps: ["Toss the cucumbers with the vinegar and a pinch of salt and set aside.", "Brown the beef in a skillet over medium-high, breaking it up, until no pink remains (160°F). Pour off extra fat.", "Add the garlic and ginger for 30 seconds, then the pear, soy sauce and sesame oil. Simmer 2 to 3 minutes until the liquid is mostly absorbed.", "Spoon over rice with the cucumbers, scallions, sesame seeds and kimchi if you like."],
    n: [450, 28, 52, 14, 2, 6, 640],
  },

  // =================================================================== JAPANESE
  {
    t: "Ginger Pork Stir-Fry", d: "Thin pork in a gingery soy and mirin glaze with onion. A Japanese home-cooking classic, shogayaki-style.",
    cat: ["dinner", "lunch"], aud: KIDS, cu: "japanese", sk: "easy",
    prep: 10, cook: 10, sv: 4, cost: 2.7, m: ["stovetop"], eq: ["skillet", "grater", "knife_board"], kd: 3, st: KEEPS3, occ: ["lunchbox"],
    ing: [["pork loin", "1 lb", "very thinly sliced"], ["ginger", "2 tbsp", "grated"], ["low-sodium soy sauce", "3 tbsp"], ["mirin", "2 tbsp"], ["sake", "1 tbsp", "or water", true], ["sugar", "1 tsp"], ["onion", "1", "thinly sliced"], ["flour", "2 tbsp"], ["vegetable oil", "1 tbsp"], ["cabbage", "2 cups", "very finely shredded, to serve"], ["rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Stir the ginger, soy sauce, mirin, sake and sugar.", "Dust the pork lightly with the flour. Heat the oil in a large skillet over medium-high and cook the pork in batches, 1 minute a side, until browned and cooked through (145°F).", "Add the onion to the pan and cook 3 minutes until soft. Return the pork, pour in the sauce and toss 1 minute until glossy.", "Serve with a mound of raw shredded cabbage and rice."],
    n: [400, 29, 44, 10, 2, 7, 690],
  },
  {
    t: "Cold Soba Noodle Salad with Edamame", d: "Chilled buckwheat noodles with edamame, cucumber and carrots in a sesame-soy dressing. Packs well for lunch.",
    cat: ["lunch", "salad", "meal_prep"], aud: [...GROWN, BUSY, "students"], cu: "japanese", sk: "beginner",
    prep: 15, cook: 8, sv: 4, cost: 1.8, m: ["boiled", "no_cook"], eq: ["stockpot", "mixing_bowl", "whisk", "knife_board"], ma: true, kd: 3, st: "Fridge 3 days; toss with a splash of water if the noodles stick.", sea: ["summer"], occ: ["lunchbox", "picnic"],
    ing: [["soba noodles", "8 oz"], ["frozen edamame, shelled", "1 1/2 cups"], ["cucumber", "1", "cut in matchsticks"], ["carrots", "1", "shredded"], ["scallions", "3", "sliced"], ["low-sodium soy sauce", "3 tbsp"], ["rice vinegar", "2 tbsp"], ["toasted sesame oil", "1 tbsp"], ["maple syrup", "1 tbsp"], ["ginger", "1 tsp", "grated"], ["sesame seeds", "1 tbsp"]],
    steps: ["Boil the soba as the package says, adding the edamame for the last 2 minutes. Drain and rinse under cold water, rubbing the noodles to wash off the starch.", "Whisk the soy sauce, vinegar, sesame oil, maple syrup and ginger.", "Toss the noodles and edamame with the cucumber, carrot, scallions and dressing. Top with sesame seeds."],
    n: [330, 16, 54, 7, 5, 6, 640],
  },
  {
    t: "Cucumber & Wakame Salad", d: "Crisp cucumber and silky seaweed in a light rice vinegar dressing. A cool side for rich dishes.",
    cat: ["side", "salad"], aud: GROWN, cu: "japanese", sk: "beginner",
    prep: 15, cook: 0, sv: 4, cost: 0.8, m: ["no_cook"], eq: ["mixing_bowl", "knife_board"], kd: 1, st: "Best the day it's made.", sea: ["summer"],
    ing: [["wakame", "2 tbsp", "dried"], ["english cucumber", "1", "very thinly sliced"], ["salt", "1/4 tsp"], ["rice vinegar", "3 tbsp"], ["sugar", "2 tsp"], ["low-sodium soy sauce", "1 tsp"], ["sesame seeds", "1 tsp", "toasted"]],
    steps: ["Soak the wakame in cold water 5 to 10 minutes until soft. Drain, squeeze and chop if large.", "Toss the cucumber with the salt and leave 10 minutes, then squeeze out the water.", "Stir the vinegar, sugar and soy sauce until dissolved. Toss with the cucumber and wakame and top with sesame seeds."],
    n: [35, 1, 6, 1, 1, 4, 280],
  },
  {
    t: "Salmon Rice Balls", d: "Hand-shaped rice balls with a flaked salmon filling and a strip of nori. Lunchbox and picnic friendly.",
    cat: ["lunch", "snack"], aud: [...FAMILY], cu: "japanese", sk: "easy",
    prep: 20, cook: 30, sv: 4, cost: 2.2, m: ["stovetop", "oven_baked"], eq: ["saucepan", "sheet_pan", "mixing_bowl"], kd: 1, st: "Best the day they're made; wrap tightly and keep cool, not in the fridge, for lunch.", occ: ["lunchbox", "picnic"],
    ing: [["sushi rice", "1 1/2 cups"], ["salmon", "6 oz", "1 fillet"], ["low-sodium soy sauce", "1 tsp"], ["nori", "2 sheets", "cut in strips"], ["sesame seeds", "1 tsp", "", true], ["furikake", "1 tbsp", "", true], ["salt", "1/2 tsp"]],
    steps: ["Rinse the rice until the water runs nearly clear, then cook it with 1 3/4 cups water: boil, cover, cook on low 15 minutes and rest 10.", "Meanwhile roast the salmon at 400°F for 12 minutes until it flakes. Remove skin and every bone, flake it and toss with the soy sauce and sesame seeds.", "Wet your hands and rub them with a little salt. Take about 1/2 cup warm rice, press a hollow, add a spoonful of salmon and close the rice over it.", "Press firmly into a triangle or ball. Wrap a nori strip around the bottom and sprinkle with furikake."],
    n: [330, 14, 57, 4, 1, 0, 380],
  },

  // =================================================================== THAI
  {
    t: "Massaman Beef & Potato Curry", d: "A mild, warmly spiced curry with tender beef, potatoes and peanuts in coconut milk.",
    cat: ["dinner", "batch_freezer"], aud: KIDS, cu: "thai", sk: "intermediate",
    prep: 15, cook: 105, sv: 6, cost: 3.6, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "knife_board"], fz: true, ma: true, kd: 4, st: FREEZES, sea: ["autumn", "winter"],
    ing: [["beef chuck", "2 lb", "cut in 1 1/2-inch cubes"], ["massaman curry paste", "4 tbsp"], ["coconut milk", "2 cans (13.5 oz)"], ["yukon gold potatoes", "1 1/2 lb", "cut in chunks"], ["onion", "1", "cut in wedges"], ["roasted peanuts", "1/3 cup"], ["fish sauce", "1 tbsp"], ["tamarind paste", "1 tbsp"], ["brown sugar", "1 tbsp"], ["cinnamon sticks", "1", "", true], ["vegetable oil", "1 tbsp"], ["jasmine rice", "2 cups", "cooked, to serve"]],
    steps: ["Brown the beef in batches in the oil in a Dutch oven over medium-high. Set aside.", "Spoon the thick cream from the top of one coconut milk can into the pot and fry the curry paste in it 2 minutes, until fragrant.", "Add the beef, the rest of the coconut milk, 1 cup water and the cinnamon. Cover and simmer gently 1 hour.", "Add the potatoes, onion and peanuts and simmer uncovered 30 to 40 minutes until the beef and potatoes are tender. Season with fish sauce, tamarind and sugar until salty, sour and sweet are in balance."],
    n: [620, 36, 45, 34, 4, 6, 620],
  },
  {
    t: "Pineapple Fried Rice with Cashews", d: "Sweet pineapple, cashews, curry powder and shrimp tossed with day-old jasmine rice.",
    cat: ["dinner"], aud: [...KIDS, BUSY], cu: "thai", sk: "easy",
    prep: 15, cook: 12, sv: 4, cost: 2.9, m: ["stovetop"], eq: ["wok", "knife_board"], kd: 2, st: "Fridge 2 days.", occ: ["date_night"],
    ing: [["jasmine rice", "4 cups", "cooked and chilled"], ["pineapple", "1 1/2 cups", "fresh, diced"], ["shrimp", "3/4 lb", "peeled, deveined"], ["cashews", "1/3 cup", "toasted"], ["eggs", "2", "beaten"], ["red onion", "1/2", "diced"], ["red bell pepper", "1", "diced"], ["garlic", "3 cloves", "minced"], ["curry powder", "1 tsp"], ["fish sauce", "1 tbsp"], ["low-sodium soy sauce", "1 tbsp"], ["vegetable oil", "2 tbsp"], ["scallions", "3", "sliced"], ["cilantro", "a handful", "", true]],
    steps: ["Heat 1 tablespoon oil in a wok over high. Cook the shrimp 2 minutes until pink, then move to a plate. Scramble the eggs and add to the plate.", "Add the rest of the oil, onion and pepper and stir-fry 2 minutes. Add the garlic and curry powder for 30 seconds.", "Add the rice and pineapple and toss 3 to 4 minutes, letting the rice toast.", "Add the fish sauce, soy sauce, shrimp, eggs and cashews and toss until hot. Finish with scallions and cilantro."],
    n: [470, 25, 63, 14, 3, 11, 760],
  },
  {
    t: "Thai-Style Green Curry Chicken with Eggplant", d: "Chicken, eggplant and green beans in a fragrant green curry coconut sauce with Thai basil.",
    cat: ["dinner"], aud: GROWN, cu: "thai", sk: "easy",
    prep: 15, cook: 20, sv: 4, cost: 3.0, m: ["stovetop", "one_pot"], eq: ["saucepan", "knife_board"], kd: 3, st: KEEPS3, sea: ["summer"],
    ing: [["chicken thighs", "1 1/4 lb", "boneless, sliced"], ["green curry paste", "3 tbsp"], ["coconut milk", "1 can (13.5 oz)"], ["japanese eggplant", "2", "cut in chunks"], ["green beans", "1 cup", "cut in 2-inch pieces"], ["fish sauce", "1 tbsp"], ["brown sugar", "2 tsp"], ["makrut lime leaves", "3", "torn", true], ["thai basil", "1 cup", "leaves"], ["vegetable oil", "1 tbsp"], ["jasmine rice", "1 1/2 cups", "cooked, to serve"]],
    steps: ["Fry the curry paste in the oil in a saucepan over medium 1 minute. Add a third of the coconut milk and cook 2 minutes until it looks oily and fragrant.", "Add the chicken and stir to coat, then the rest of the coconut milk, 1/2 cup water and the lime leaves.", "Add the eggplant and simmer 10 minutes. Add the green beans and simmer 5 minutes more, until the chicken is 165°F.", "Season with fish sauce and sugar, stir in the basil and serve with rice."],
    n: [520, 32, 46, 24, 5, 7, 720],
  },

  // =================================================================== AFRICAN
  {
    t: "Chicken Yassa", d: "Chicken braised with a mountain of lemony, mustardy onions. A Senegalese-style dish that's bright and deeply savory.",
    cat: ["dinner"], aud: GROWN, cu: "african", sk: "intermediate",
    prep: 20, cook: 50, sv: 4, cost: 2.4, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "mixing_bowl", "knife_board"], ma: true, kd: 4, st: KEEPS3,
    ing: [["bone-in chicken thighs", "2 lb", "skin removed"], ["onion", "4 large", "thinly sliced"], ["lemon", "3", "juiced"], ["dijon mustard", "2 tbsp"], ["garlic", "4 cloves", "minced"], ["habanero peppers", "1", "whole, pierced", true], ["bay leaves", "2"], ["bouillon cubes", "1", "", true], ["vegetable oil", "3 tbsp"], ["salt", "1 tsp"], ["black pepper", "1 tsp"], ["green olives", "1/3 cup", "", true], ["white rice", "2 cups", "cooked, to serve"]],
    steps: ["Mix the onions, lemon juice, mustard, garlic, salt and pepper with the chicken. Marinate at least 1 hour, or overnight in the fridge.", "Lift the chicken out, shaking off onions. Brown it in the oil in a Dutch oven over medium-high, 4 minutes a side, and set aside.", "Add the onions and marinade to the pot and cook 15 to 20 minutes, stirring often, until soft and golden.", "Return the chicken with the bay leaves, bouillon, habanero and 1/2 cup water. Cover and simmer 25 minutes until the chicken is 165°F and tender. Add olives in the last 5 minutes. Fish out the habanero before serving with rice."],
    n: [540, 36, 52, 20, 4, 8, 820],
  },
  {
    t: "Chakalaka Bean Relish", d: "A spicy South African-style vegetable and bean relish, served hot or cold with grilled meat, bread or pap.",
    cat: ["side", "sauce_condiment"], aud: GROWN, cu: "african", sk: "beginner",
    prep: 15, cook: 20, sv: 6, cost: 0.9, m: ["stovetop"], eq: ["skillet", "knife_board", "grater"], ma: true, fz: true, kd: 5, st: "Fridge 5 days, or freeze 3 months.", occ: ["game_day", "picnic"],
    ing: [["onion", "1", "chopped"], ["green bell pepper", "1", "diced"], ["carrots", "2", "grated"], ["garlic", "2 cloves", "minced"], ["ginger", "1 tsp", "grated"], ["curry powder", "2 tsp"], ["chili flakes", "1/2 tsp"], ["diced tomatoes", "1 can (14 oz)"], ["canned baked beans", "1 can (15 oz)"], ["vegetable oil", "2 tbsp"], ["salt", "1/4 tsp"]],
    steps: ["Soften the onion and pepper in the oil in a skillet over medium, 5 minutes.", "Add the garlic, ginger, curry powder and chili and stir 1 minute.", "Add the carrots and tomatoes and simmer 8 minutes until thick.", "Stir in the baked beans with their sauce and simmer 5 minutes. Season and serve warm or chilled."],
    n: [140, 5, 24, 5, 6, 9, 380],
  },
  {
    t: "Harira-Style Lentil & Chickpea Soup", d: "A Moroccan-style tomato soup thick with lentils, chickpeas, herbs and warm spices. Hearty enough for dinner.",
    cat: ["dinner", "soup_stew", "batch_freezer"], aud: [...FAMILY], cu: "african", sk: "easy",
    prep: 15, cook: 45, sv: 6, cost: 1.3, m: ["stovetop", "one_pot"], eq: ["stockpot", "knife_board"], fz: true, ma: true, kd: 4, st: FREEZES, sea: ["autumn", "winter"], diets: ["mediterranean"],
    ing: [["lentils", "3/4 cup", "brown or green, rinsed"], ["canned chickpeas", "1 can (15 oz)", "rinsed"], ["crushed tomatoes", "1 can (28 oz)"], ["onion", "1", "chopped"], ["celery", "2 stalks", "chopped"], ["cilantro", "1/2 cup", "chopped"], ["parsley", "1/2 cup", "chopped"], ["ginger", "1 tsp", "grated"], ["turmeric", "1 tsp"], ["cinnamon", "1/2 tsp"], ["cumin", "1 tsp"], ["angel hair pasta", "1/2 cup", "broken into short pieces", true], ["olive oil", "2 tbsp"], ["lemon", "1", "wedges"], ["salt", "1 tsp"]],
    steps: ["Soften the onion and celery in the oil in a stockpot, 6 minutes. Stir in the ginger, turmeric, cinnamon and cumin for 1 minute.", "Add the lentils, tomatoes, half the herbs and 7 cups water. Simmer 30 minutes until the lentils are tender.", "Add the chickpeas (and the broken pasta, if using) and simmer 10 minutes more.", "Stir in the rest of the herbs and the salt. Serve with lemon wedges to squeeze over."],
    n: [250, 12, 38, 6, 11, 7, 560],
  },
  {
    t: "East African-Style Spiced Pilau Rice", d: "Rice cooked in broth with cumin, cardamom, cinnamon and cloves until fragrant and golden.",
    cat: ["side", "dinner"], aud: [...FAMILY], cu: "african", sk: "easy",
    prep: 10, cook: 30, sv: 6, cost: 0.9, m: ["stovetop", "one_pot"], eq: ["saucepan", "knife_board"], kd: 4, st: "Fridge 4 days; reheat with a splash of water.", occ: ["holiday"],
    ing: [["basmati rice", "2 cups", "rinsed and soaked 20 minutes"], ["onion", "1", "thinly sliced"], ["garlic", "3 cloves", "minced"], ["ginger", "1 tsp", "grated"], ["cumin seeds", "1 tsp"], ["cardamom", "4 pods", "cracked"], ["cinnamon sticks", "1"], ["whole cloves", "4"], ["black peppercorns", "1/2 tsp"], ["low-sodium chicken broth", "3 cups", "or vegetable stock"], ["potatoes", "1", "cubed", true], ["vegetable oil", "2 tbsp"], ["salt", "1/2 tsp"]],
    steps: ["Fry the onion in the oil in a heavy saucepan over medium, 10 minutes, until deep golden brown. The color of the rice comes from the onions, so take your time.", "Add the cumin, cardamom, cinnamon, cloves and peppercorns for 1 minute, then the garlic and ginger.", "Add the potato if using and the drained rice and stir to coat. Pour in the broth and salt and bring to a boil.", "Cover tightly and cook on low 15 minutes. Rest off the heat 10 minutes, then fluff. Pick out the whole spices as you serve."],
    n: [290, 6, 54, 5, 2, 1, 260],
  },
  {
    t: "Red Red Black-Eyed Pea Stew with Plantains", d: "Black-eyed peas simmered in a red tomato and pepper sauce with sweet fried plantains. A Ghanaian-style vegan favorite.",
    cat: ["dinner"], aud: [...GROWN, CH], cu: "african", sk: "easy",
    prep: 15, cook: 35, sv: 4, cost: 1.4, m: ["stovetop"], eq: ["saucepan", "skillet", "knife_board", "blender"], fz: true, kd: 4, st: "Stew keeps 4 days or freezes 3 months; fry plantains fresh.",
    ing: [["canned black-eyed peas", "2 cans (15 oz)", "rinsed"], ["onion", "1", "chopped"], ["tomatoes", "3", "chopped"], ["red bell pepper", "1", "chopped"], ["scotch bonnet peppers", "1/2", "seeded, or to taste", true], ["ginger", "1 tbsp", "chopped"], ["garlic", "3 cloves"], ["tomato paste", "2 tbsp"], ["smoked paprika", "1 tsp"], ["vegetable oil", "4 tbsp", "divided"], ["sweet plantains", "2", "very ripe, sliced on the diagonal"], ["salt", "1/2 tsp"]],
    steps: ["Blend the tomatoes, red pepper, scotch bonnet, ginger and garlic until smooth.", "Soften the onion in 2 tablespoons oil in a saucepan, 5 minutes. Add the tomato paste and paprika and cook 2 minutes until brick red.", "Pour in the blended sauce and simmer 15 minutes until thick and no longer raw-tasting. Add the peas and 1/2 cup water and simmer 10 minutes, mashing a few to thicken. Season.", "Fry the plantains in the rest of the oil in a skillet over medium, 2 to 3 minutes a side, until caramelized. Serve alongside."],
    n: [430, 13, 62, 16, 11, 20, 520],
  },
  {
    t: "Moroccan-Style Carrot & Chickpea Salad", d: "Grated carrots and chickpeas in a cumin, orange and lemon dressing with mint. Holds up well for lunches.",
    cat: ["salad", "lunch", "side"], aud: [...GROWN, BUSY], cu: "african", sk: "beginner",
    prep: 15, cook: 0, sv: 4, cost: 1.0, m: ["no_cook"], eq: ["grater", "mixing_bowl", "whisk"], ma: true, kd: 3, st: "Fridge 3 days; it gets better after an hour.", occ: ["lunchbox", "picnic"], diets: ["mediterranean"],
    ing: [["carrots", "1 lb", "coarsely grated"], ["canned chickpeas", "1 can (15 oz)", "rinsed"], ["orange juice", "3 tbsp"], ["lemon", "1", "juiced"], ["extra virgin olive oil", "3 tbsp"], ["cumin", "1 tsp"], ["cinnamon", "1/4 tsp"], ["paprika", "1/2 tsp"], ["raisins", "1/4 cup", "", true], ["mint", "1/4 cup", "chopped"], ["salt", "1/2 tsp"]],
    steps: ["Whisk the orange juice, lemon, oil, cumin, cinnamon, paprika and salt.", "Toss with the carrots, chickpeas and raisins.", "Let sit at least 15 minutes, then fold in the mint."],
    n: [250, 7, 31, 12, 8, 13, 420],
  },

  // =================================================================== AUSTRALIAN
  {
    t: "Roast Pumpkin, Spinach & Feta Salad", d: "Caramelized roast squash, baby spinach, feta and toasted pepitas. An Australian cafe-style salad.",
    cat: ["salad", "lunch", "side"], aud: GROWN, cu: "australian", sk: "beginner",
    prep: 15, cook: 30, sv: 4, cost: 2.1, m: ["roasted", "oven_baked"], eq: ["sheet_pan", "knife_board", "jar"], kd: 2, st: "Store undressed 2 days.", sea: ["autumn"],
    ing: [["kabocha squash", "1 1/2 lb", "seeded, cut in wedges"], ["spinach", "4 cups", "baby leaves"], ["feta", "1/2 cup", "crumbled"], ["pepitas", "1/4 cup", "toasted"], ["red onion", "1/2", "cut in thin wedges"], ["olive oil", "3 tbsp", "divided"], ["balsamic vinegar", "1 tbsp"], ["maple syrup", "1 tsp"], ["salt", "1/2 tsp"], ["black pepper", "1/2 tsp"]],
    steps: ["Heat the oven to 425°F. Toss the squash and onion with 1 tablespoon oil, salt and pepper and roast 25 to 30 minutes, turning once, until tender and browned.", "Shake the rest of the oil, vinegar and maple syrup in a jar.", "Toss the spinach with half the dressing. Top with the warm squash and onion, feta and pepitas, and drizzle with the rest."],
    n: [260, 7, 24, 16, 5, 9, 450],
  },
  {
    t: "Smashed Pea & Feta Toast", d: "Smashed peas with lemon, mint and feta on toasted sourdough. Brunch in 10 minutes.",
    cat: ["breakfast", "lunch"], aud: [...GROWN, ONE], cu: "australian", sk: "beginner",
    prep: 5, cook: 5, sv: 2, cost: 1.5, m: ["boiled", "no_cook"], eq: ["saucepan", "mixing_bowl"], kd: 2, st: "Pea mash keeps 2 days.", sea: ["spring"],
    ing: [["peas", "1 1/2 cups", "frozen"], ["feta", "1/4 cup", "crumbled"], ["lemon", "1/2", "zest and juice"], ["mint", "1 tbsp", "chopped"], ["extra virgin olive oil", "1 tbsp"], ["chili flakes", "a pinch", "", true], ["sourdough bread", "2 slices", "toasted"], ["black pepper", "1/4 tsp"]],
    steps: ["Boil the peas 3 minutes and drain.", "Smash them with a fork with the oil, lemon zest and juice, mint and pepper, leaving some texture.", "Pile onto the toast and top with feta and chili flakes. Add a poached egg for a bigger meal."],
    n: [320, 14, 40, 12, 8, 6, 560],
  },

  // =================================================================== PRESSURE COOKER / AIR FRYER / SLOW COOKER
  {
    t: "Pressure Cooker Beef & Barley Soup", d: "Chuck, barley and vegetables in a rich broth, done in under an hour instead of three.",
    cat: ["dinner", "soup_stew", "batch_freezer"], aud: [...FAMILY], cu: "american", sk: "easy",
    prep: 15, cook: 45, sv: 6, cost: 2.8, m: ["pressure_cooker", "one_pot"], eq: ["pressure_cooker", "knife_board"], fz: true, ma: true, kd: 4, st: FREEZES, sea: ["winter"],
    ing: [["beef chuck", "1 1/2 lb", "cut in 3/4-inch cubes"], ["barley", "3/4 cup", "pearled, rinsed"], ["onion", "1", "chopped"], ["carrots", "3", "sliced"], ["celery", "2 stalks", "sliced"], ["mushrooms", "8 oz", "sliced"], ["garlic", "3 cloves", "minced"], ["tomato paste", "2 tbsp"], ["beef broth", "6 cups", "low-sodium"], ["worcestershire sauce", "1 tbsp"], ["dried thyme", "1 tsp"], ["bay leaves", "2"], ["olive oil", "1 tbsp"], ["salt", "1/2 tsp"], ["black pepper", "1/2 tsp"]],
    steps: ["On saute, brown the beef in the oil in two batches. Set aside.", "Add the onion, carrots, celery and mushrooms and cook 5 minutes. Stir in the garlic and tomato paste for 1 minute, then pour in a cup of broth and scrape the bottom clean so the cooker doesn't show a burn warning.", "Add the beef, barley, the rest of the broth, Worcestershire, thyme, bay leaves, salt and pepper.", "Lock the lid and cook on high pressure 25 minutes. Let the pressure release naturally 10 minutes, then release the rest. Remove the bay leaves and adjust the seasoning."],
    n: [360, 30, 30, 12, 6, 4, 540],
  },
  {
    t: "Pressure Cooker Chickpeas from Dry", d: "Soft, creamy chickpeas from dried in about an hour, no soaking. Cheaper than cans and freezer-friendly.",
    cat: ["meal_prep", "batch_freezer", "side"], aud: [...FAMILY, "large_families"], cu: "global", sk: "beginner",
    prep: 5, cook: 60, sv: 8, cost: 0.3, m: ["pressure_cooker"], eq: ["pressure_cooker"], fz: true, ma: true, kd: 5, st: "Fridge 5 days in their liquid, or freeze in 1 1/2-cup portions (one can's worth) up to 6 months.",
    ing: [["garbanzo beans", "1 lb", "dried, rinsed and picked over"], ["onion", "1/2", "", true], ["garlic", "2 cloves", "smashed", true], ["bay leaves", "1", "", true], ["salt", "1 tsp"]],
    steps: ["Put the chickpeas in the pressure cooker with 8 cups water, the salt and aromatics if using. Keep the water below the max-fill line for beans.", "Lock the lid and cook on high pressure 45 minutes (35 for firmer chickpeas for salads).", "Let the pressure release naturally, about 20 minutes. Don't quick-release: foamy liquid can spray out.", "Taste a few; if not soft enough, simmer on saute a few minutes. Cool in their liquid, which you can use like broth or to make hummus extra smooth."],
    n: [190, 10, 32, 3, 9, 6, 290],
  },
  {
    t: "Pressure Cooker Lentil Bolognese", d: "A meaty-tasting vegan sauce of lentils, mushrooms and tomato, ready for pasta in 30 minutes.",
    cat: ["dinner", "batch_freezer"], aud: [...FAMILY, "picky_eaters"], cu: "italian", sk: "easy",
    prep: 15, cook: 25, sv: 6, cost: 1.3, m: ["pressure_cooker"], eq: ["pressure_cooker", "food_processor", "knife_board"], fz: true, ma: true, kd: 5, st: "Fridge 5 days, or freeze up to 3 months.", diets: ["flexitarian", "mediterranean"],
    ing: [["lentils", "1 cup", "brown or green, rinsed"], ["cremini mushrooms", "8 oz", "finely chopped"], ["onion", "1", "finely chopped"], ["carrots", "1", "finely chopped"], ["celery", "1 stalk", "finely chopped"], ["garlic", "3 cloves", "minced"], ["tomato paste", "2 tbsp"], ["crushed tomatoes", "1 can (28 oz)"], ["vegetable stock", "2 cups"], ["dried oregano", "1 tsp"], ["olive oil", "2 tbsp"], ["salt", "3/4 tsp"], ["spaghetti", "1 lb", "to serve"], ["parmesan", "to serve", "", true]],
    steps: ["Chop the mushrooms, onion, carrot and celery finely (a food processor makes it quick). On saute, cook them in the oil 8 minutes until the mushrooms release and lose their liquid.", "Stir in the garlic and tomato paste for 1 minute. Add the stock and scrape the bottom clean.", "Add the lentils, oregano and salt, then pour the tomatoes on top without stirring (this helps avoid a burn warning).", "Cook on high pressure 12 minutes, release naturally 10 minutes, then stir. Simmer on saute a few minutes if you want it thicker. Toss with cooked spaghetti."],
    n: [450, 19, 84, 6, 12, 9, 520],
  },
  {
    t: "Air Fryer Zucchini Fries", d: "Panko and Parmesan crusted zucchini sticks, crisp without deep frying. Great with marinara.",
    cat: ["snack", "side", "appetizer"], aud: [...FAMILY, "picky_eaters"], cu: "american", sk: "beginner",
    prep: 15, cook: 10, sv: 4, cost: 1.2, m: ["air_fryer"], eq: ["air_fryer", "mixing_bowl", "knife_board"], kd: 0, st: "Best right away; re-crisp leftovers in the air fryer 3 minutes.", sea: ["summer"], occ: ["game_day"],
    ing: [["zucchini", "2", "cut in finger-size sticks"], ["panko", "1 cup"], ["parmesan", "1/3 cup", "finely grated"], ["eggs", "1"], ["flour", "1/4 cup"], ["garlic powder", "1/2 tsp"], ["italian seasoning", "1 tsp"], ["cooking spray", "as needed"], ["marinara sauce", "1/2 cup", "warmed, to dip", true]],
    steps: ["Pat the zucchini dry. Set out three bowls: flour, beaten egg, and panko mixed with Parmesan, garlic powder and Italian seasoning.", "Coat each stick in flour, then egg, then the crumbs, pressing so they stick.", "Heat the air fryer to 400°F. Arrange in one layer without crowding, spray lightly and cook 8 to 10 minutes, turning halfway, until golden. Work in batches.", "Serve hot with marinara."],
    n: [170, 9, 22, 6, 2, 3, 280],
  },
  {
    t: "Air Fryer Coconut Shrimp", d: "Crunchy coconut and panko shrimp with a sweet chili dip. Party food without a pot of oil.",
    cat: ["appetizer", "dinner"], aud: GROWN, cu: "caribbean", sk: "easy",
    prep: 20, cook: 10, sv: 4, cost: 3.6, m: ["air_fryer"], eq: ["air_fryer", "mixing_bowl"], kd: 1, st: "Best right away.", occ: ["game_day", "date_night"],
    ing: [["jumbo shrimp", "1 lb", "peeled, tails on, deveined"], ["sweetened coconut flakes", "3/4 cup"], ["panko", "1/2 cup"], ["flour", "1/3 cup"], ["eggs", "2"], ["salt", "1/4 tsp"], ["cayenne", "a pinch", "", true], ["cooking spray", "as needed"], ["sweet chili sauce", "1/3 cup", "to dip"], ["lime", "1", "wedges"]],
    steps: ["Pat the shrimp dry. Mix the flour with the salt and cayenne. Beat the eggs. Mix the coconut and panko.", "Coat each shrimp in flour, then egg, then press firmly into the coconut mix.", "Heat the air fryer to 380°F. Cook in one layer, sprayed lightly, 8 to 10 minutes, turning once, until golden and the shrimp are opaque.", "Serve with sweet chili sauce and lime."],
    n: [330, 27, 29, 11, 2, 15, 620],
  },
  {
    t: "Air Fryer Crispy Chicken Wings", d: "Dry-seasoned wings that crisp up in their own fat. Toss in buffalo sauce or eat them plain.",
    cat: ["appetizer", "dinner"], aud: GROWN, cu: "american", sk: "beginner",
    prep: 5, cook: 25, sv: 4, cost: 2.9, m: ["air_fryer"], eq: ["air_fryer", "mixing_bowl"], kd: 3, st: "Fridge 3 days; re-crisp in the air fryer 5 minutes.", occ: ["game_day"],
    ing: [["chicken wings", "2 lb", "split into flats and drums, patted very dry"], ["baking powder", "2 tsp", "aluminum-free"], ["garlic powder", "1 tsp"], ["smoked paprika", "1 tsp"], ["salt", "3/4 tsp"], ["black pepper", "1/2 tsp"], ["buffalo sauce", "1/3 cup", "", true], ["celery", "4 stalks", "in sticks, to serve"], ["blue cheese dressing", "1/3 cup", "to dip", true]],
    steps: ["Toss the wings with the baking powder (it helps the skin crisp), garlic powder, paprika, salt and pepper.", "Heat the air fryer to 380°F. Cook in one layer 12 minutes, flip, and cook 10 minutes more.", "Turn up to 400°F for 3 to 5 minutes until deeply golden and 175°F inside (wings are juiciest well past 165°F).", "Toss with buffalo sauce if you like and serve with celery and dressing."],
    n: [420, 34, 3, 30, 1, 1, 760],
  },
  {
    t: "Slow Cooker Chickpea & Spinach Coconut Curry", d: "Set-and-forget chickpeas in a gently spiced tomato coconut sauce, with spinach stirred in at the end.",
    cat: ["dinner", "batch_freezer"], aud: [...FAMILY, BUSY], cu: "indian", sk: "beginner",
    prep: 15, cook: 360, sv: 6, cost: 1.4, act: 15, m: ["slow_cooker"], eq: ["slow_cooker", "knife_board", "grater"], fz: true, ma: true, kd: 4, st: FREEZES,
    ing: [["canned chickpeas", "2 cans (15 oz)", "rinsed"], ["coconut milk", "1 can (13.5 oz)"], ["crushed tomatoes", "1 can (14 oz)"], ["onion", "1", "finely chopped"], ["garlic", "4 cloves", "minced"], ["ginger", "1 tbsp", "grated"], ["garam masala", "2 tsp"], ["ground coriander", "1 tsp"], ["turmeric", "1 tsp"], ["cumin", "1 tsp"], ["sweet potato", "1", "peeled, cubed"], ["spinach", "5 oz"], ["lime", "1", "juiced"], ["salt", "1 tsp"], ["basmati rice", "2 cups", "cooked, to serve"]],
    steps: ["Put everything except the spinach, lime and rice in the slow cooker and stir well.", "Cook on low 6 hours or high 3 to 4 hours, until the sweet potato is tender.", "Stir in the spinach until it wilts, then add lime juice and more salt to taste. Mash a few chickpeas against the side if you want it thicker.", "Serve with rice or naan."],
    n: [460, 13, 64, 18, 12, 9, 620],
  },
  {
    t: "Slow Cooker White Bean, Sausage & Kale Soup", d: "Italian sausage, white beans and kale in a garlicky broth. Brown the sausage first and the slow cooker does the rest.",
    cat: ["dinner", "soup_stew", "batch_freezer"], aud: [...FAMILY, BUSY], cu: "italian", sk: "beginner",
    prep: 15, cook: 360, sv: 6, cost: 2.3, act: 20, m: ["slow_cooker"], eq: ["slow_cooker", "skillet", "knife_board"], fz: true, ma: true, kd: 4, st: FREEZES, sea: ["winter", "autumn"],
    ing: [["italian sausage", "1 lb", "casings removed"], ["great northern beans", "2 cans (15 oz)", "rinsed"], ["kale", "1 bunch", "stems removed, chopped"], ["onion", "1", "chopped"], ["carrots", "2", "diced"], ["garlic", "4 cloves", "minced"], ["low-sodium chicken broth", "6 cups"], ["diced tomatoes", "1 can (14 oz)"], ["dried oregano", "1 tsp"], ["chili flakes", "1/4 tsp", "", true], ["parmesan", "to serve", "", true]],
    steps: ["Brown the sausage in a skillet, breaking it up, until no pink remains. Drain the fat.", "Put the sausage, beans, onion, carrots, garlic, broth, tomatoes, oregano and chili in the slow cooker.", "Cook on low 6 hours or high 3 hours.", "Stir in the kale for the last 20 minutes on high until tender. Serve with Parmesan."],
    n: [380, 21, 32, 18, 9, 5, 880],
  },
  {
    t: "Slow Cooker Apple Butter", d: "Apples cooked down all day into a dark, spiced spread. Makes the whole house smell like autumn.",
    cat: ["sauce_condiment", "holiday_seasonal"], aud: [...FAMILY], cu: "american", sk: "beginner",
    prep: 20, cook: 600, sv: 24, cost: 0.3, act: 25, m: ["slow_cooker"], eq: ["slow_cooker", "blender", "knife_board", "jar"], fz: true, ma: true, kd: 21, st: "Fridge 3 weeks in clean jars, or freeze up to 1 year. Not tested for shelf-stable canning.", sea: ["autumn"], occ: ["thanksgiving", "christmas"],
    ing: [["apples", "4 lb", "a mix, cored and chopped (peeling optional)"], ["brown sugar", "1/2 cup", "or less, to taste"], ["apple cider vinegar", "1 tbsp"], ["cinnamon", "2 tsp"], ["ground ginger", "1/2 tsp"], ["whole nutmeg", "1/4 tsp", "grated"], ["vanilla extract", "1 tsp"], ["salt", "a pinch"]],
    steps: ["Put the apples, sugar, vinegar, spices and salt in the slow cooker. No water needed.", "Cook on low 8 hours, stirring once or twice, until very soft and dark.", "Blend smooth with an immersion blender (or carefully in a blender).", "Cook uncovered on low 1 to 2 hours more, until thick enough to mound on a spoon. Stir in the vanilla and cool before jarring."],
    n: [50, 0, 13, 0, 1, 11, 5],
  },

  // =================================================================== COOKING FOR ONE
  {
    t: "Shakshuka for One", d: "Two eggs poached in a quick spiced tomato and pepper sauce, in a small skillet. Dinner or brunch for one.",
    cat: ["breakfast", "dinner"], aud: [...GROWN, ONE, "students"], cu: "middle_eastern", sk: "beginner",
    prep: 5, cook: 15, sv: 1, cost: 2.0, m: ["stovetop", "one_pot"], eq: ["skillet", "knife_board"], kd: 0, st: "Best right away.",
    ing: [["eggs", "2"], ["diced tomatoes", "1 can (14 oz)"], ["red bell pepper", "1/2", "sliced"], ["onion", "1/4", "sliced"], ["garlic", "1 clove", "sliced"], ["cumin", "1/2 tsp"], ["smoked paprika", "1/2 tsp"], ["chili flakes", "a pinch", "", true], ["olive oil", "1 tbsp"], ["feta", "2 tbsp", "crumbled", true], ["parsley", "1 tbsp", "chopped", true], ["pita", "1", "warmed, to serve"]],
    steps: ["Soften the onion and pepper in the oil in a small (8-inch) skillet over medium, 5 minutes. Add the garlic and spices for 30 seconds.", "Add the tomatoes and simmer 5 minutes until slightly thick.", "Make two hollows and crack in the eggs. Cover and cook on low 5 to 7 minutes, until the whites are set (longer for firm yolks).", "Top with feta and parsley and eat from the pan with pita."],
    n: [460, 20, 45, 22, 7, 14, 820],
  },
  {
    t: "Salmon & Rice Bowl for One", d: "A single salmon fillet glazed with soy and maple, over rice with avocado and quick-pickled cucumber.",
    cat: ["dinner", "lunch"], aud: [...GROWN, ONE, BUSY], cu: "japanese", sk: "beginner",
    prep: 10, cook: 12, sv: 1, cost: 5.5, m: ["oven_baked", "no_cook"], eq: ["sheet_pan", "mixing_bowl", "knife_board"], kd: 1, st: "Salmon keeps 2 days; build the bowl fresh.",
    ing: [["salmon", "1 fillet (5 oz)"], ["low-sodium soy sauce", "1 tbsp"], ["maple syrup", "1 tsp"], ["persian cucumbers", "1", "sliced"], ["rice vinegar", "1 tbsp"], ["avocado", "1/2", "sliced"], ["frozen cooked brown rice", "1 cup", "heated, or leftover rice"], ["scallions", "1", "sliced"], ["sesame seeds", "1/2 tsp"], ["sriracha", "to taste", "", true]],
    steps: ["Heat the oven (or toaster oven) to 400°F. Brush the salmon with the soy sauce and maple syrup and bake on a lined tray 10 to 12 minutes, to 145°F.", "Toss the cucumber with the vinegar and a pinch of salt.", "Heat the rice, top with the salmon, cucumber, avocado and scallion, and sprinkle with sesame seeds and sriracha."],
    n: [600, 36, 52, 27, 9, 6, 680],
  },
  {
    t: "Single-Serve Chickpea Pita Pizza", d: "A pita topped with tomato, spinach, mozzarella and chickpeas, baked crisp in a toaster oven.",
    cat: ["lunch", "dinner"], aud: [...KIDS, ONE, "students"], cu: "italian", sk: "beginner",
    prep: 5, cook: 10, sv: 1, cost: 1.8, m: ["oven_baked"], eq: ["sheet_pan"], kd: 1, st: "Best right away.",
    ing: [["pita", "1 large", "whole wheat"], ["marinara sauce", "3 tbsp"], ["shredded mozzarella", "1/3 cup"], ["canned chickpeas", "1/4 cup", "rinsed"], ["spinach", "a handful"], ["red onion", "a few slices", "", true], ["dried oregano", "a pinch"], ["chili flakes", "a pinch", "", true], ["olive oil", "1 tsp"]],
    steps: ["Heat the oven or toaster oven to 425°F. Brush the pita with the oil and toast 2 minutes.", "Spread with sauce, add the spinach, chickpeas, onion and mozzarella, and sprinkle with oregano.", "Bake 6 to 8 minutes until the cheese bubbles and the edges are crisp."],
    n: [430, 21, 55, 14, 9, 5, 780],
  },
  {
    t: "Ramen for One with Egg & Greens", d: "Upgrade a pack of instant noodles with a soft egg, bok choy, scallions and a spoon of miso.",
    cat: ["lunch", "dinner"], aud: [TE, AD, ONE, "students"], cu: "japanese", sk: "beginner",
    prep: 5, cook: 10, sv: 1, cost: 1.6, m: ["boiled", "stovetop"], eq: ["saucepan"], kd: 0, st: "Best right away.",
    ing: [["ramen noodles", "1 pack", "use half the seasoning packet or none"], ["eggs", "1"], ["bok choy, baby", "1 head", "halved"], ["miso paste", "1 tbsp"], ["scallions", "1", "sliced"], ["frozen corn", "2 tbsp", "", true], ["toasted sesame oil", "1/2 tsp"], ["chili crisp", "1 tsp", "", true]],
    steps: ["Boil the egg 7 minutes, cool under cold water and peel.", "Bring 2 cups water to a boil. Add the noodles, bok choy and corn and cook 3 minutes.", "Take off the heat. Whisk the miso with a ladle of broth and stir it back in, plus half the seasoning packet if you like.", "Pour into a bowl, top with the halved egg, scallion, sesame oil and chili crisp."],
    n: [520, 18, 62, 22, 4, 4, 1150],
  },

  // =================================================================== BABIES & TODDLERS
  {
    t: "Asparagus & Potato Puree", d: "A smooth spring green puree, mellowed with potato (6 months+).",
    cat: ["lunch", "dinner"], aud: [I6, I9], cu: "global", sk: "beginner",
    prep: 5, cook: 15, sv: 4, cost: 0.4, m: ["steamed"], eq: ["steamer_basket", "blender", "knife_board"], fz: true, kd: 2, sea: ["spring"],
    ing: [["asparagus", "6 spears", "tender tips and upper stems only, chopped"], ["potatoes", "1", "peeled, cubed"], ["breast milk", "to thin", "or infant formula or water"]],
    steps: ["Steam the potato 8 minutes, add the asparagus and steam 6 to 8 minutes more until both are very soft.", "Blend the asparagus until completely smooth (push it through a sieve if any strings remain), then mash in the potato by hand.", "Thin to a smooth, spoonable texture. " + TEMP],
    n: [35, 2, 7, 0, 1, 1, 5],
    inf: { min: 6, tex: "puree", choke: "Asparagus stems are stringy: use only tender tops, blend fully and sieve. Never offer raw asparagus.", alg: NONE, store: BABY_STORE },
  },
  {
    t: "Strawberry Banana Mash", d: "Ripe strawberries and banana mashed together, no cooking (6 months+).",
    cat: ["breakfast", "snack"], aud: [I6, I9, TD], cu: "global", sk: "beginner",
    prep: 5, cook: 0, sv: 2, cost: 0.5, m: ["no_cook"], eq: ["mixing_bowl", "blender"], kd: 0, sea: ["spring", "summer"],
    ing: [["strawberries", "4", "ripe, hulled"], ["bananas", "1/2", "ripe"]],
    steps: ["Blend the strawberries smooth for younger babies, or mash them very well with a fork for older babies.", "Mash in the banana until smooth or lightly lumpy, depending on your baby's stage.", "Serve right away; it browns as it sits."],
    n: [45, 1, 11, 0, 2, 7, 1],
    inf: { min: 6, tex: "mashed", choke: "Whole or chunky strawberries are a choking hazard: blend or mash flat. For older babies, offer only very soft, thin slices.", alg: NONE, store: FRESH },
  },
  {
    t: "Mild Chicken & Rice Porridge for Baby", d: "A soft rice porridge cooked with chicken and carrot, no salt (6 months+).",
    cat: ["lunch", "dinner"], aud: [I6, I9, TD], cu: "chinese", sk: "beginner",
    prep: 10, cook: 50, sv: 6, cost: 0.4, m: ["stovetop"], eq: ["saucepan", "blender", "knife_board"], fz: true, kd: 2,
    ing: [["white rice", "1/3 cup"], ["chicken thighs", "1", "boneless, skinless"], ["carrots", "1", "peeled, chopped"], ["ginger", "1 thin slice", "", true]],
    steps: ["Rinse the rice and put it in a saucepan with 4 cups water, the chicken, carrot and ginger.", "Simmer gently, partly covered, 45 to 50 minutes, stirring now and then, until the rice breaks down into a thick porridge and the chicken is cooked through (165°F). Add water if it gets too thick.", "Remove the ginger. Shred the chicken very finely, then blend it with the porridge until smooth for 6 months, or leave soft and lumpy from 8 to 9 months. " + TEMP],
    n: [60, 4, 9, 1, 1, 1, 20],
    inf: { min: 6, tex: "puree", choke: "Blend chicken smooth for young babies; later, shred it very finely. Check for and remove any bone or gristle.", alg: NONE, store: BABY_STORE },
  },
  {
    t: "Smooth Hummus for Baby", d: "No-salt chickpea and tahini puree, thinned to a spoonable texture (6 months+). A gentle first taste of sesame.",
    cat: ["lunch", "snack"], aud: [I6, I9, TD], cu: "middle_eastern", sk: "beginner",
    prep: 5, cook: 0, sv: 6, cost: 0.3, m: ["no_cook"], eq: ["blender"], kd: 3,
    ing: [["canned chickpeas", "1 cup", "no salt added, rinsed well"], ["tahini", "1 tbsp"], ["lemon", "1 tsp", "juice"], ["olive oil", "1 tsp"]],
    steps: ["Blend the chickpeas, tahini, lemon and oil with 4 to 5 tablespoons water until completely smooth, scraping down the sides.", "Thin with more water until it falls easily off a spoon for younger babies. Leave it thicker for spreading on toast strips for older babies.", "Introduce sesame on its own, not on the same day as another new allergen."],
    n: [50, 2, 6, 2, 2, 0, 15],
    inf: { min: 6, tex: "puree", choke: "Blend until completely smooth; whole chickpeas are a choking hazard. Never give tahini by the spoonful.", alg: "Contains sesame (tahini). Introduce it on its own and watch for 2 hours. Talk to your pediatrician first if baby has severe eczema or another food allergy.", store: "Fridge up to 3 days in a covered container, or freeze in small portions for up to 1 month." },
  },
  {
    t: "Mini Salmon Cakes for Little Hands", d: "Soft salmon and potato cakes, pan-cooked until just golden. Easy finger food (9 months+).",
    cat: ["lunch", "dinner"], aud: [I9, TD, PS, CH, AD], cu: "global", sk: "easy",
    prep: 15, cook: 25, sv: 6, cost: 1.4, m: ["boiled", "stovetop"], eq: ["saucepan", "skillet", "mixing_bowl"], fz: true, kd: 2,
    ing: [["canned salmon, boneless", "1 can (5 oz)", "drained, no salt added"], ["potatoes", "1 large", "peeled, cubed"], ["eggs", "1"], ["dill", "1 tsp", "chopped", true], ["breadcrumbs", "2 tbsp"], ["olive oil", "1 tbsp"]],
    steps: ["Boil the potato 12 minutes until very soft. Drain and mash smooth.", "Flake the salmon finely, checking carefully for any bones or skin. Mix with the potato, egg, dill and breadcrumbs.", "Shape into 12 small, flat finger-length cakes.", "Cook in the oil over medium-low, 3 to 4 minutes a side, until golden and cooked through (160°F, since they contain egg). Cool and serve in strips. They should squash easily between your fingers. " + TEMP],
    n: [80, 6, 7, 3, 1, 0, 45],
    inf: { min: 9, tex: "finger_food", choke: "Make cakes soft enough to squash between two fingers; serve in finger-length strips. Remove every bone and bit of skin.", alg: "Contains fish (salmon), egg and wheat (breadcrumbs). Introduce each allergen separately before serving them together.", store: BABY_STORE },
  },
  {
    t: "Sweet Potato & Black Bean Bites", d: "Soft baked bites of mashed sweet potato, black beans and oats, mildly spiced (9 months+, toddlers too).",
    cat: ["lunch", "snack"], aud: [I9, TD, PS], cu: "mexican", sk: "beginner",
    prep: 15, cook: 25, sv: 6, cost: 0.6, m: ["oven_baked", "microwave"], eq: ["sheet_pan", "mixing_bowl", "microwave"], fz: true, kd: 3,
    ing: [["sweet potato", "1 large", "cooked and peeled"], ["canned black beans", "1/2 cup", "no salt added, rinsed"], ["quick oats", "1/3 cup"], ["cumin", "a pinch"], ["olive oil", "1 tsp"]],
    steps: ["Heat the oven to 375°F and line a sheet pan. Cook the sweet potato in the microwave 6 to 8 minutes until very soft, then scoop out the flesh.", "Mash the beans completely flat (no whole beans left), then mash in the sweet potato, oats and cumin.", "Roll tablespoons into small logs, set on the pan and brush lightly with oil.", "Bake 18 to 20 minutes until set but still soft inside. Cool before serving. " + TEMP],
    n: [70, 2, 13, 1, 3, 2, 20],
    inf: { min: 9, tex: "finger_food", choke: "Mash every bean flat; whole beans are a choking hazard for babies. Bites should squash easily between two fingers.", alg: "Oats may be processed alongside wheat (cross-contact).", store: BABY_STORE },
  },
  {
    t: "Peach & Oat Breakfast Mash", d: "Soft cooked oats stirred with smooth peach, no sugar needed (6 months+).",
    cat: ["breakfast"], aud: [I6, I9, TD], cu: "global", sk: "beginner",
    prep: 5, cook: 10, sv: 2, cost: 0.4, m: ["stovetop"], eq: ["saucepan", "blender"], kd: 1, sea: ["summer"],
    ing: [["rolled oats", "1/4 cup"], ["peaches", "1", "ripe, peeled and pitted"], ["breast milk", "to thin", "or infant formula or water"]],
    steps: ["Simmer the oats in 3/4 cup water 6 to 8 minutes until very soft, then blend smooth for younger babies.", "Blend or finely mash the peach.", "Stir the peach into the oats and thin to the right texture. " + TEMP],
    n: [70, 2, 13, 1, 2, 5, 2],
    inf: { min: 6, tex: "puree", choke: "Blend oats smooth at first; remove all peach skin.", alg: "Oats may be processed alongside wheat (cross-contact).", store: "Fridge up to 1 day; peach puree alone freezes up to 1 month. Serve from a separate bowl." },
  },
  {
    t: "Toddler Veggie Mac & Cheese with Butternut", d: "Creamy mac and cheese with butternut squash blended into the sauce. Lower in salt than the box.",
    cat: ["lunch", "dinner"], aud: [TD, PS, CH, "picky_eaters", "family_friendly"], cu: "american", sk: "beginner",
    prep: 10, cook: 20, sv: 6, cost: 1.2, m: ["boiled", "stovetop"], eq: ["stockpot", "saucepan", "blender"], fz: true, kd: 3, st: "Fridge 3 days; loosen with milk when reheating.", sea: ["autumn"], occ: ["lunchbox"],
    ing: [["macaroni", "8 oz"], ["frozen butternut squash", "1 1/2 cups", "cooked"], ["whole milk", "3/4 cup"], ["cheddar cheese", "1 cup", "grated"], ["butter", "1 tbsp"], ["garlic powder", "1/4 tsp"], ["peas", "1/2 cup", "frozen", true]],
    steps: ["Cook the macaroni until soft, adding the peas for the last 2 minutes. Drain.", "Blend the squash with the milk until smooth. Warm it with the butter in the empty pot.", "Stir in the cheese and garlic powder until melted, then the pasta. For toddlers under 2, keep it soft and cut any long pieces; there's no need to add salt."],
    n: [270, 12, 35, 9, 3, 5, 170],
  },

  // =================================================================== SAUCES & DRINKS
  {
    t: "Ginger Scallion Sauce", d: "Scallions and ginger bloomed in hot oil. Spoon it over rice, noodles, eggs, chicken or tofu.",
    cat: ["sauce_condiment"], aud: GROWN, cu: "chinese", sk: "beginner",
    prep: 10, cook: 2, sv: 8, cost: 0.3, m: ["stovetop", "no_cook"], eq: ["saucepan", "mixing_bowl", "knife_board"], ma: true, kd: 5, st: "Fridge 5 days in a covered jar.",
    ing: [["scallions", "2 bunches", "very finely sliced"], ["ginger", "3 tbsp", "minced very fine"], ["neutral oil", "1/2 cup"], ["salt", "3/4 tsp"], ["low-sodium soy sauce", "1 tsp", "", true], ["rice vinegar", "1 tsp", "", true]],
    steps: ["Put the scallions, ginger and salt in a heatproof bowl (not plastic).", "Heat the oil in a small saucepan until it shimmers and a scallion piece sizzles hard when dropped in.", "Carefully pour the hot oil over the scallions; it will sizzle. Stir, cool, then add soy sauce and vinegar if you like."],
    n: [125, 0, 2, 14, 1, 0, 220],
  },
  {
    t: "Rhubarb Ginger Spritzer", d: "A pink homemade rhubarb and ginger syrup topped with sparkling water. A spring drink with no alcohol.",
    cat: ["drink"], aud: [...FAMILY], cu: "british", sk: "beginner",
    prep: 5, cook: 15, sv: 8, cost: 0.4, m: ["stovetop"], eq: ["saucepan", "jar", "knife_board"], ma: true, kd: 14, st: "Syrup keeps 2 weeks in the fridge; mix drinks to order.", sea: ["spring"], occ: ["picnic", "birthday"],
    ing: [["rhubarb", "4 stalks", "chopped"], ["sugar", "1/2 cup"], ["ginger", "1 inch piece", "sliced"], ["lemon", "1/2", "juiced"], ["sparkling water", "to top up"], ["ice", "to serve"], ["mint", "a few sprigs", "", true]],
    steps: ["Simmer the rhubarb, sugar, ginger and 1 cup water 12 to 15 minutes until the rhubarb falls apart.", "Strain through a sieve without pressing hard (for a clearer syrup), then stir in the lemon. Cool. Save the pulp to stir into yogurt.", "Pour 2 to 3 tablespoons syrup over ice, top with sparkling water and add mint."],
    n: [55, 0, 14, 0, 0, 13, 2],
  },
  {
    t: "Cucumber Mint Limeade", d: "A cool, not-too-sweet blended limeade with cucumber and mint.",
    cat: ["drink"], aud: [...FAMILY], cu: "mexican", sk: "beginner",
    prep: 10, cook: 0, sv: 6, cost: 0.6, m: ["no_cook"], eq: ["blender"], kd: 2, st: "Fridge 2 days; stir before pouring.", sea: ["summer"], occ: ["picnic", "birthday"],
    ing: [["english cucumber", "1", "chopped"], ["lime", "5", "juiced"], ["mint", "1/2 cup", "leaves"], ["sugar", "1/3 cup", "or to taste"], ["ice", "to serve"], ["sparkling water", "2 cups", "", true]],
    steps: ["Blend the cucumber, lime juice, mint, sugar and 2 cups cold water until very smooth.", "Strain through a fine sieve, pressing on the pulp.", "Add 2 more cups water (or sparkling water) and serve over ice."],
    n: [50, 0, 14, 0, 1, 11, 3],
  },
];
