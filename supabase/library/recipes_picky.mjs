// Tote & Table originals, batch 13: meals for picky eaters (toddlers and kids).
// Built around what feeding guidance suggests works with picky eaters: familiar, mild bases; parts served separately
// so a child can choose; build-your-own and dip-it meals; small "learning" portions of a new food next to a safe one;
// and gentle bridges from a liked food to a new one (same shape, color or flavor, one change at a time).
// Every recipe ends with a "Picky-eater trick" step. Vegetables blended into a sauce are always also served where the
// child can see them: hiding food alone doesn't teach a child to like it.
// Every recipe here was written from scratch for Tote & Table: no recipe text, ingredient list or method was copied or
// paraphrased from any site, book, show or chef. Nutrition and cost are per-serving estimates.

const AD = "adult_18_64", OL = "older_65", TE = "teen_13_17", CH = "child_6_12", PS = "preschool_2_5", TD = "toddler_12_24";
const PICKY = "picky_eaters", FF = "family_friendly";
// Toddlers through grown-ups (soft enough to make safe for 1 to 2 year olds with the toddler note)
const ALL = [TD, PS, CH, TE, AD, OL, FF, PICKY];
// Preschool and up (crunchy, round or chewy things that need a note for under 4s)
const KIDS = [PS, CH, TE, AD, OL, FF, PICKY];
const LITTLE = [TD, PS, CH, PICKY];
const TODDLER_CUT = "For toddlers, cut everything into small, soft pieces about the size of a pea or thin strips, and sit with them while they eat.";
const NO_SALT_TD = "Skip the salt in a toddler's portion; season the grown-ups' plates at the table.";

export const recipes = [
  // =================================================================== DINNERS
  {
    t: "Build-Your-Own Mild Taco Night", d: "Mildly seasoned beef and every topping in its own bowl, so each person builds the taco they want, down to a plain tortilla with cheese.",
    cat: ["dinner"], aud: KIDS, cu: "mexican", sk: "beginner",
    prep: 15, cook: 12, sv: 5, cost: 2.6, m: ["stovetop"], eq: ["skillet", "knife_board"], kd: 3, st: "Fridge the meat 3 days; keep toppings separate.", occ: ["birthday"],
    ing: [["ground beef", "1 lb"], ["onion", "1/2", "grated"], ["cumin", "1 tsp"], ["paprika", "1 tsp", "sweet, not smoked"], ["garlic powder", "1/2 tsp"], ["tomato sauce", "1/2 cup"], ["salt", "1/2 tsp"], ["flour tortillas", "10 small"], ["taco shells", "6", "", true], ["shredded mexican cheese", "1 1/2 cups"], ["lettuce", "2 cups", "shredded"], ["tomatoes", "2", "diced"], ["frozen corn", "1 cup", "warmed"], ["black beans", "1 can", "rinsed and warmed"], ["sour cream", "1/2 cup"], ["avocado", "1", "diced"], ["salsa", "1/2 cup", "for grown-ups", true]],
    steps: ["Brown the beef in a skillet over medium-high for 6 minutes, breaking it into small crumbles. Spoon off extra fat.", "Stir in the grated onion, cumin, paprika, garlic powder and salt and cook 2 minutes, then add the tomato sauce and simmer 3 minutes until saucy. Grated onion melts in, so there are no visible bits.", "Warm the tortillas wrapped in a damp towel in the microwave for 30 seconds, or in a dry skillet.", "Put every topping in its own bowl on the table: cheese, lettuce, tomatoes, corn, beans, sour cream, avocado and the salsa at the grown-ups' end.", "Everyone builds their own. A plain tortilla with meat and cheese is a perfectly good taco.", "Picky-eater trick: put one new topping on the table every taco night and let a child serve it to someone else first. Serving is a step toward tasting, with no pressure to eat it."],
    n: [430, 24, 36, 21, 6, 3, 690],
  },
  {
    t: "Pizza Quesadillas", d: "Pizza flavors folded into a crisp tortilla: sauce, mozzarella and pepperoni, cut into triangles for dipping.",
    cat: ["lunch", "dinner", "snack"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 5, cook: 8, sv: 4, cost: 1.6, m: ["stovetop"], eq: ["skillet"], kd: 2, st: "Best fresh. Fridge 2 days and re-crisp in a dry skillet.", occ: ["lunchbox", "game_day"],
    ing: [["flour tortillas", "4 large"], ["pizza sauce", "3/4 cup", "half inside, half for dipping"], ["shredded mozzarella", "1 1/2 cups"], ["pepperoni", "24 slices", "", true], ["red bell pepper", "1/4", "very finely diced", true], ["dried oregano", "1/4 tsp"], ["butter", "1 tbsp"]],
    steps: ["Spread a thin layer of pizza sauce over half of each tortilla, leaving the edge clear so it doesn't leak.", "Scatter on mozzarella, oregano and any pepperoni or pepper, then fold over.", "Melt a little butter in a skillet over medium and cook two at a time, 3 to 4 minutes per side, pressing with a spatula, until golden and the cheese melts.", "Rest 1 minute, cut into triangles and serve the rest of the sauce warm for dipping.", "Picky-eater trick: make a 'build bar' of pepperoni, peppers, olives and mushrooms, and let kids add their own before folding. A pepper they chose themselves gets eaten far more often than one you added."],
    n: [360, 16, 32, 18, 2, 3, 820],
  },
  {
    t: "Two-Way Butter Noodles", d: "One pot of buttery Parmesan noodles. Kids get them plain; grown-ups add garlic, lemon, chili and greens from the same pot.",
    cat: ["dinner", "lunch"], aud: ALL, cu: "italian", sk: "beginner",
    prep: 5, cook: 12, sv: 4, cost: 1.1, m: ["boiled", "one_pot"], eq: ["stockpot", "skillet"], kd: 3, st: "Fridge 3 days; loosen with a splash of water when reheating.", occ: ["lunchbox"],
    ing: [["farfalle", "12 oz", "or any short pasta"], ["butter", "3 tbsp"], ["parmesan", "1/2 cup", "finely grated"], ["salt", "for the pasta water"], ["peas", "1 cup", "frozen"], ["garlic", "2 cloves", "sliced, for the grown-ups' half"], ["lemon", "1/2", "zest and juice, grown-ups' half"], ["chili flakes", "a pinch", "", true], ["spinach", "2 handfuls", "grown-ups' half", true]],
    steps: ["Boil the pasta in salted water until tender (a minute past al dente for toddlers), adding the peas for the last 2 minutes. Save a mug of the water, then drain.", "Return to the pot with 2 tbsp butter, the Parmesan and a splash of pasta water and toss until glossy. Scoop the kids' portions out now, with the peas on the side if they prefer.", "For the grown-ups: melt the last tablespoon of butter in a skillet, sizzle the garlic and chili flakes 1 minute, wilt in the spinach, then toss in the remaining noodles with the lemon.", NO_SALT_TD, "Picky-eater trick: plain noodles are a 'safe food'. Serve them every time with one small spoon of the grown-up version on the side of the plate. Seeing and smelling it, night after night, is how a new flavor stops being scary."],
    n: [430, 15, 64, 13, 5, 4, 300],
  },
  {
    t: "Little Stars Chicken Soup", d: "Gentle chicken soup with tiny pasta, soft carrots and shredded chicken: no green bits floating on top.",
    cat: ["soup_stew", "dinner", "lunch"], aud: ALL, cu: "american", sk: "beginner",
    prep: 10, cook: 25, sv: 6, cost: 1.5, m: ["stovetop", "one_pot"], eq: ["stockpot", "knife_board"], fz: true, kd: 4, st: "Fridge 4 days. Freeze without the pasta up to 3 months; the pasta keeps drinking broth.",
    ing: [["low-sodium chicken broth", "8 cups"], ["chicken breast", "1 lb"], ["carrots", "3", "peeled and diced small"], ["celery", "1 stalk", "diced very small", true], ["onion", "1/2", "left in one piece"], ["orzo", "3/4 cup", "or tiny star pasta"], ["butter", "1 tbsp"], ["lemon", "1/2", "juiced", true], ["salt", "to taste"]],
    steps: ["Bring the broth to a simmer with the whole chicken breasts, carrots, celery and the onion half in one piece (it flavors the soup and comes out whole).", "Simmer gently 15 minutes, until the chicken is cooked through (165°F). Lift out the chicken and onion; discard the onion.", "Add the pasta and cook 8 to 10 minutes until very soft. Shred the chicken finely with two forks and return it with the butter.", "Taste, then add salt and lemon for the grown-ups' bowls. " + NO_SALT_TD, "Picky-eater trick: serve the broth, pasta, chicken and carrots in separate little cups and let kids 'make soup' by pouring them together. Kids who refuse mixed foods often eat every part when they get to combine them."],
    n: [210, 22, 22, 4, 2, 3, 380],
  },
  {
    t: "Sauce-on-the-Side Teriyaki Chicken Rice Bowls", d: "Tender chicken thigh bites, rice and steamed broccoli, with the sweet-salty glaze in a little pot for dipping or pouring.",
    cat: ["dinner"], aud: ALL, cu: "japanese", sk: "easy",
    prep: 10, cook: 20, sv: 4, cost: 2.8, m: ["stovetop", "steamed"], eq: ["skillet", "saucepan", "steamer_basket"], kd: 3, st: "Fridge 3 days with the sauce separate.", occ: ["lunchbox"],
    ing: [["chicken thighs", "1 1/2 lb", "boneless, in small bites"], ["cornstarch", "1 tbsp"], ["neutral oil", "1 tbsp"], ["low-sodium soy sauce", "3 tbsp"], ["honey", "2 tbsp"], ["rice vinegar", "1 tsp"], ["garlic", "1 clove", "grated"], ["ginger", "1 tsp", "grated"], ["jasmine rice", "1 1/2 cups"], ["broccoli", "1 head", "in small florets"], ["sesame seeds", "1 tsp", "", true]],
    steps: ["Cook the rice. Toss the chicken with the cornstarch.", "Simmer the soy sauce, honey, vinegar, garlic, ginger and 3 tbsp water in a small saucepan 2 minutes until syrupy. Pour into a small jug.", "Brown the chicken in the oil in a skillet over medium-high, 8 to 10 minutes, until cooked through and golden at the edges.", "Steam the broccoli 4 to 5 minutes, until tender and bright.", "Serve rice, chicken and broccoli in separate parts of the bowl with the sauce on the side for dipping or drizzling. " + TODDLER_CUT, "Picky-eater trick: call the broccoli 'trees' and let kids dip them in the teriyaki sauce. A familiar sweet sauce is one of the easiest bridges to a vegetable."],
    n: [470, 35, 55, 11, 3, 10, 560],
  },
  {
    t: "Mini Meatloaf Muffins", d: "Little meatloaves baked in a muffin tin, with grated carrot and zucchini mixed in and a ketchup glaze on top. Done in 20 minutes.",
    cat: ["dinner", "batch_freezer"], aud: ALL, cu: "american", sk: "beginner",
    prep: 15, cook: 20, sv: 6, cost: 1.9, m: ["oven_baked"], eq: ["muffin_tin", "mixing_bowl", "grater"], fz: true, kd: 4, st: "Fridge 4 days; freeze cooked up to 3 months and reheat covered.", occ: ["lunchbox"],
    ing: [["ground turkey", "1 lb", "or ground beef"], ["eggs", "1"], ["breadcrumbs", "1/2 cup"], ["milk", "1/4 cup"], ["carrots", "1", "finely grated"], ["zucchini", "1/2", "finely grated and squeezed dry"], ["onion powder", "1/2 tsp"], ["garlic powder", "1/2 tsp"], ["salt", "1/2 tsp"], ["ketchup", "1/3 cup"], ["brown sugar", "1 tsp"]],
    steps: ["Heat the oven to 400°F and grease 12 muffin cups.", "Soak the breadcrumbs in the milk 2 minutes, then mix in the egg, grated vegetables, spices, salt and the turkey with your hands until just combined.", "Divide among the cups and press flat. Stir the ketchup and sugar and spread a teaspoon on each.", "Bake 18 to 20 minutes, until 165°F in the middle. Rest 5 minutes before popping out.", TODDLER_CUT, "Picky-eater trick: grate a little extra carrot and put a small pile of it, raw or steamed, next to the meatloaf. Tell them it's in there too, so the vegetable is a known, liked thing rather than a trick."],
    n: [230, 18, 14, 11, 1, 6, 450],
  },
  {
    t: "Mild Coconut Chicken Curry for Beginners", d: "A gentle, golden curry made creamy with coconut milk. A first step from butter-and-noodles toward spices, with plain rice alongside.",
    cat: ["dinner", "batch_freezer"], aud: ALL, cu: "indian", sk: "easy",
    prep: 10, cook: 25, sv: 5, cost: 2.4, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "knife_board"], fz: true, kd: 3, st: "Fridge 3 days; freeze the curry (not the rice) up to 3 months.",
    ing: [["chicken thighs", "1 1/2 lb", "boneless, in small pieces"], ["onion", "1", "finely chopped"], ["garlic", "2 cloves", "grated"], ["ginger", "1 tsp", "grated"], ["curry powder", "2 tsp", "mild"], ["butter", "1 tbsp"], ["coconut milk", "1 can (13.5 oz)"], ["tomato sauce", "1/2 cup"], ["frozen peas and carrots", "1 cup"], ["salt", "1/2 tsp"], ["jasmine rice", "1 1/2 cups"]],
    steps: ["Cook the rice.", "Melt the butter in a pot over medium and cook the onion 7 minutes until very soft. Stir in the garlic, ginger and curry powder for 1 minute.", "Add the chicken and stir to coat, then the coconut milk, tomato sauce and salt. Simmer gently 12 minutes.", "Add the peas and carrots and simmer 3 more minutes, until the chicken is cooked through (165°F) and the vegetables are soft.", "Grown-ups can add chili or garam masala to their bowls. " + TODDLER_CUT, "Picky-eater trick: serve plain rice with a small spoon of sauce beside it, not on top. Next time make it a bigger spoonful. Moving one step at a time from a food they already like is called food chaining."],
    n: [520, 30, 50, 22, 3, 4, 420],
  },
  {
    t: "Sticky Honey Garlic Drumsticks", d: "Oven-baked drumsticks with a sticky, mild honey-garlic glaze. A handle to hold makes chicken more fun.",
    cat: ["dinner"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 10, cook: 40, sv: 4, cost: 2.0, m: ["oven_baked", "sheet_pan"], eq: ["sheet_pan", "saucepan"], kd: 3, st: "Fridge 3 days; good cold in a lunchbox.", occ: ["picnic", "lunchbox"],
    ing: [["chicken drumsticks", "8"], ["neutral oil", "1 tbsp"], ["salt", "1/2 tsp"], ["honey", "3 tbsp"], ["low-sodium soy sauce", "2 tbsp"], ["garlic", "2 cloves", "grated"], ["ketchup", "1 tbsp"]],
    steps: ["Heat the oven to 425°F and line a sheet pan with foil. Pat the drumsticks dry and rub with oil and salt.", "Roast 25 minutes. Meanwhile simmer the honey, soy sauce, garlic and ketchup 2 minutes.", "Brush the glaze over the drumsticks and roast 10 to 15 minutes more, brushing once more, until sticky and 175°F near the bone.", "Wrap the end of each bone in a strip of foil to make a handle. For under 4s, pull the meat off the bone into small pieces.", "Picky-eater trick: kids eat more when they have something to do. Holding a drumstick, dipping it or wrapping its handle gives them control, and control makes new food less scary."],
    n: [380, 30, 15, 22, 0, 13, 600],
  },
  {
    t: "Baked Cod Fish Sticks with Lemon Mayo Dip", d: "Real fish in a crisp, golden panko coat, baked on a sheet pan. Mild white fish is the easiest first fish.",
    cat: ["dinner", "lunch"], aud: ALL, cu: "british", sk: "easy",
    prep: 15, cook: 14, sv: 4, cost: 3.2, m: ["oven_baked", "sheet_pan"], eq: ["sheet_pan", "mixing_bowl"], fz: true, kd: 2, st: "Freeze breaded, unbaked, on a tray then bag up to 2 months; bake from frozen, adding 5 minutes.",
    ing: [["cod", "1 lb", "skinless, in finger-sized strips"], ["flour", "1/3 cup"], ["eggs", "1", "beaten"], ["panko", "1 cup"], ["parmesan", "2 tbsp", "grated"], ["paprika", "1/2 tsp"], ["olive oil", "2 tbsp"], ["salt", "1/4 tsp"], ["mayonnaise", "1/4 cup"], ["greek yogurt", "1/4 cup"], ["lemon", "1/2", "zest and juice"]],
    steps: ["Heat the oven to 425°F. Toast the panko with the oil in a dry skillet, stirring, until light golden, then mix with the Parmesan and paprika. Pre-toasting makes oven-baked crumbs really crisp.", "Pat the fish dry and season with the salt. Coat each strip in flour, then egg, then the crumbs, pressing them on.", "Bake on a lined, greased sheet pan 12 to 14 minutes until the fish flakes and reaches 145°F.", "Stir the mayo, yogurt and lemon for the dip. For toddlers, flake the fish and check carefully for bones.", "Picky-eater trick: serve them next to the frozen fish sticks they already know, with the same dip. Same shape, same color, same dip, only one thing different: that's a food bridge."],
    n: [290, 26, 17, 13, 1, 2, 330],
  },
  {
    t: "Potsticker Dipping Night", d: "Crispy-bottomed frozen potstickers with edamame, cucumbers and three dips. A no-stress dinner that looks like a party.",
    cat: ["dinner"], aud: KIDS, cu: "chinese", sk: "beginner",
    prep: 10, cook: 12, sv: 4, cost: 2.5, m: ["stovetop", "steamed"], eq: ["skillet", "saucepan"], kd: 2, st: "Best fresh. Fridge leftovers 2 days and re-crisp in a skillet.", occ: ["game_day"],
    ing: [["frozen potstickers", "24"], ["neutral oil", "1 tbsp"], ["frozen edamame, shelled", "1 1/2 cups"], ["persian cucumbers", "3", "cut in sticks"], ["low-sodium soy sauce", "3 tbsp"], ["rice vinegar", "1 tbsp"], ["teriyaki sauce", "1/4 cup"], ["peanut butter", "2 tbsp", "for a peanut dip; skip for allergies", true], ["honey", "1 tsp"], ["jasmine rice", "1 cup", "", true]],
    steps: ["Heat the oil in a nonstick skillet over medium. Add the potstickers flat-side down and cook 2 minutes until golden underneath.", "Pour in 1/3 cup water, cover and steam 6 to 7 minutes until the water is gone and the filling is hot. Uncover and crisp 1 minute.", "Boil the edamame 3 minutes and drain.", "Make three dips: soy sauce with vinegar; plain teriyaki; and peanut butter whisked with honey, a splash of soy and warm water.", "Cut potstickers in half for little kids to let them cool and to check the filling; cut edamame in half for under 4s.", "Picky-eater trick: a 'tasting tray' of three dips makes trying something a game, not a demand. Let kids rate each dip with a thumbs up, sideways or down: they're learning, even when it's a thumbs down."],
    n: [400, 17, 48, 15, 5, 9, 880],
  },
  {
    t: "Chicken Pot Pie Hand Pies", d: "Creamy chicken and veg inside crescent dough, folded into pockets kids can hold. All the pot pie, none of the 'mixed-up' look.",
    cat: ["dinner", "lunch", "batch_freezer"], aud: KIDS, cu: "american", sk: "easy",
    prep: 20, cook: 15, sv: 4, cost: 2.4, m: ["oven_baked", "stovetop"], eq: ["sheet_pan", "skillet"], fz: true, kd: 3, st: "Fridge 3 days; freeze baked up to 2 months and reheat at 350°F.", occ: ["lunchbox", "picnic"],
    ing: [["rotisserie chicken", "2 cups", "finely chopped"], ["frozen peas and carrots", "1 cup"], ["butter", "2 tbsp"], ["flour", "2 tbsp"], ["milk", "3/4 cup"], ["low-sodium chicken broth", "1/4 cup"], ["onion powder", "1/2 tsp"], ["dried thyme", "1/4 tsp"], ["crescent roll dough", "2 tubes"], ["eggs", "1", "beaten, for brushing"]],
    steps: ["Heat the oven to 375°F. Melt the butter in a skillet, stir in the flour 1 minute, then whisk in the milk and broth and simmer until thick.", "Stir in the chicken, peas and carrots, onion powder and thyme. Cool 10 minutes so it doesn't melt the dough.", "Unroll the dough and press pairs of triangles into 8 rectangles. Spoon filling onto one half, fold over, press the edges with a fork and brush with egg.", "Bake 13 to 15 minutes until deep golden. Cool 5 minutes: the filling is very hot.", "Picky-eater trick: let kids look inside first. Open one up and show the peas and carrots. Surprises make picky eaters suspicious, and knowing what's inside is part of being ready to bite."],
    n: [480, 25, 42, 23, 2, 8, 830],
  },
  {
    t: "Ranch Chicken Pasta Salad", d: "Cold pasta, chicken, cheddar cubes and crunchy veg in a creamy ranch-yogurt dressing. Great in a lunchbox.",
    cat: ["lunch", "salad", "meal_prep"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 15, cook: 10, sv: 6, cost: 1.9, m: ["boiled", "no_cook"], eq: ["stockpot", "mixing_bowl", "knife_board"], kd: 3, st: "Fridge 3 days in a covered container; keep cold in the lunchbox with an ice pack.", occ: ["lunchbox", "picnic"],
    ing: [["shells pasta", "10 oz"], ["rotisserie chicken", "2 cups", "diced"], ["cheddar cheese", "4 oz", "small cubes"], ["cucumber", "1", "diced"], ["frozen corn", "1 cup", "thawed"], ["cherry tomatoes", "1 cup", "quartered", true], ["ranch dressing", "1/3 cup"], ["greek yogurt", "1/3 cup"], ["salt", "for the pasta water"]],
    steps: ["Cook the pasta in salted water until tender, then rinse under cold water and drain well.", "Stir the ranch and yogurt together.", "Toss the pasta, chicken, cheese, cucumber and corn with the dressing. Add tomatoes to the grown-ups' share or leave them in a pile.", "Chill 20 minutes before serving.", "Picky-eater trick: shells catch little 'treasures'. Ask kids to count how many corn kernels or cheese cubes they find in their shells: counting gets food into hands, and hands come before mouths."],
    n: [390, 24, 44, 13, 3, 4, 420],
  },
  {
    t: "Buttery Soy Noodles with Edamame", d: "Soft noodles in a buttery, lightly salty soy sauce, with edamame and an optional soft egg. A bridge from butter noodles to new flavors.",
    cat: ["dinner", "lunch"], aud: KIDS, cu: "japanese", sk: "beginner",
    prep: 5, cook: 10, sv: 4, cost: 1.5, m: ["boiled", "stovetop"], eq: ["stockpot"], kd: 2, st: "Fridge 2 days; reheat with a splash of water.",
    ing: [["udon noodles", "4 portions"], ["butter", "2 tbsp"], ["low-sodium soy sauce", "2 tbsp"], ["honey", "1 tsp"], ["frozen edamame, shelled", "1 cup"], ["eggs", "4", "", true], ["scallions", "2", "for grown-ups", true], ["sesame seeds", "1 tsp", "", true]],
    steps: ["Boil the eggs if using, 7 minutes for jammy, then cool in cold water.", "Cook the noodles and edamame together for the time on the noodle pack. Drain, keeping a splash of water.", "Return to the pot with the butter, soy sauce and honey and toss until glossy.", "Serve with halved eggs and the sesame and scallions for whoever wants them. Cut noodles short and halve edamame for under 4s.", "Picky-eater trick: start with just a teaspoon of soy for a child who only eats plain noodles, and add a little more each time. Tiny changes to a safe food are easier than a whole new dish."],
    n: [380, 15, 55, 11, 4, 4, 620],
  },

  // =================================================================== LUNCHES AND SNACK MEALS
  {
    t: "Snack Plate Dinner", d: "A 'snack plate' with a protein, a grain, a fruit, a vegetable and a dip, set out in little piles. Picky eaters like seeing everything separately.",
    cat: ["dinner", "lunch", "snack"], aud: ALL, cu: "american", sk: "beginner",
    prep: 15, cook: 0, sv: 4, cost: 2.2, m: ["no_cook"], eq: ["knife_board"], kd: 1, st: "Assemble just before eating; fridge leftovers separately.", occ: ["lunchbox", "picnic"],
    ing: [["deli turkey", "6 oz", "rolled up"], ["cheddar cheese", "6 oz", "cubes or sticks"], ["crackers", "1 sleeve"], ["eggs", "4", "hard-boiled, quartered", true], ["red grapes", "1 1/2 cups", "quartered for under 4s"], ["strawberries", "1 cup"], ["persian cucumbers", "2", "in coins"], ["mini sweet peppers", "4", "in strips"], ["hummus", "1/2 cup"], ["ranch dressing", "1/4 cup", "", true]],
    steps: ["Boil the eggs if using, 10 minutes, then cool in cold water and peel.", "Cut everything into small, grabbable pieces. For under 4s, quarter grapes lengthwise and cut peppers and cucumber thin or steam them a little. " + TODDLER_CUT, "Set out each food in its own pile on a big board or in a muffin tin so nothing touches.", "Let everyone fill their own plate, with one rule: something from every pile, even if it's one piece.", "Picky-eater trick: add one 'learning food' (a new fruit, a different cheese) as a tiny pile next to their favorites. No one has to eat it. Seeing a new food 10 to 15 times is often what it takes before a child tries it."],
    n: [380, 23, 28, 20, 3, 12, 900],
  },
  {
    t: "Scrambled Egg & Cheese Roll-Ups", d: "Soft scrambled eggs and melty cheese rolled in a warm tortilla and sliced into pinwheels.",
    cat: ["breakfast", "lunch"], aud: ALL, cu: "american", sk: "beginner",
    prep: 5, cook: 6, sv: 2, cost: 1.0, m: ["stovetop"], eq: ["skillet", "whisk"], kd: 1, st: "Best fresh; wrap in foil for a lunchbox the same day.", occ: ["lunchbox"],
    ing: [["eggs", "4"], ["milk", "2 tbsp"], ["butter", "1 tsp"], ["cheddar cheese", "1/3 cup", "grated"], ["flour tortillas", "2 medium"], ["spinach", "a small handful", "very finely chopped", true], ["salsa", "for grown-ups", "", true]],
    steps: ["Whisk the eggs and milk. Melt the butter in a nonstick skillet over medium-low.", "Add the eggs and stir slowly with a spatula for 3 to 4 minutes until softly set, then stir in the cheese (and spinach if using).", "Warm the tortillas, spoon the eggs down the middle, roll up tightly and slice into 1-inch pinwheels.", "For toddlers, cut pinwheels in half and make sure the eggs are fully cooked through.", "Picky-eater trick: if eggs are a 'no', start with what they like about them (the cheese, the tortilla) and keep the eggs very soft and pale. Children often reject a texture before a flavor."],
    n: [330, 18, 23, 18, 1, 2, 480],
  },
  {
    t: "Veggie Cups with Ranch Yogurt Dip", d: "Dip in the bottom of a cup, vegetable sticks standing up in it. A grab-and-go way to make raw veg feel like a snack.",
    cat: ["snack", "side"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 15, cook: 0, sv: 6, cost: 1.0, m: ["no_cook"], eq: ["knife_board", "mixing_bowl"], ma: true, kd: 2, st: "Fridge 2 days, covered.", occ: ["lunchbox", "picnic", "birthday"],
    ing: [["greek yogurt", "1 cup"], ["ranch dressing", "1/4 cup"], ["dill", "1 tsp", "chopped", true], ["carrots", "3", "in sticks"], ["cucumber", "1", "in sticks"], ["mini sweet peppers", "6", "in strips"], ["celery", "2 stalks", "in sticks"], ["snap peas", "1 cup", "", true]],
    steps: ["Stir the yogurt, ranch and dill together.", "Spoon 3 tbsp dip into the bottom of 6 small cups.", "Stand a mix of vegetable sticks in each cup.", "For under 4s, raw carrot and celery sticks are a choking risk: steam them 3 minutes until soft, or swap in cucumber.", "Picky-eater trick: let kids choose which vegetables go into their own cup. Choosing two from four is still eating vegetables, and the one they pick is the one they eat."],
    n: [80, 5, 9, 3, 2, 5, 170],
  },
  {
    t: "Mild Cheesy Bean Dip", d: "A warm, smooth dip of refried beans and melted cheese, with tortilla chips, cucumber and pepper strips to scoop.",
    cat: ["snack", "appetizer", "lunch"], aud: KIDS, cu: "mexican", sk: "beginner",
    prep: 5, cook: 10, sv: 6, cost: 1.3, m: ["oven_baked", "microwave"], eq: ["baking_dish", "mixing_bowl"], kd: 3, st: "Fridge 3 days; reheat until bubbling.", occ: ["game_day", "birthday"],
    ing: [["refried beans", "1 can (16 oz)"], ["sour cream", "1/3 cup"], ["cumin", "1/2 tsp"], ["shredded mexican cheese", "1 cup"], ["tortilla chips", "1 bag"], ["persian cucumbers", "2", "in sticks"], ["mini sweet peppers", "4", "in strips"], ["salsa", "for grown-ups", "", true]],
    steps: ["Heat the oven to 375°F, or use the microwave.", "Stir the beans, sour cream and cumin until smooth and spread in a small baking dish. Top with the cheese.", "Bake 10 minutes (or microwave 2 to 3 minutes) until hot and the cheese melts.", "Serve warm with chips and vegetable strips. For under 4s, use soft tortilla strips instead of chips.", "Picky-eater trick: beans are an easy 'yes' when they're smooth and under cheese. Put a few whole beans on the side too, so kids slowly learn that the dip and the beans are the same food."],
    n: [300, 11, 32, 15, 6, 2, 560],
  },
  {
    t: "Banana Sushi Roll-Ups", d: "A banana rolled in a tortilla spread with nut or seed butter, sliced into 'sushi' coins.",
    cat: ["snack", "breakfast"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 5, cook: 0, sv: 2, cost: 0.7, m: ["no_cook"], eq: ["knife_board"], kd: 1, st: "Best fresh; the banana browns after a few hours.", occ: ["lunchbox"],
    ing: [["flour tortillas", "2 small", "or whole wheat"], ["peanut butter", "2 tbsp", "or sunflower seed butter for nut-free"], ["bananas", "2", "small, straight"], ["cinnamon", "a pinch"], ["chia seeds", "1 tsp", "", true]],
    steps: ["Spread the tortillas thinly with the peanut or seed butter, right to the edges.", "Lay a banana at one edge, sprinkle with cinnamon and roll up tightly.", "Slice into 1-inch coins, like sushi.", "Spread nut butters thinly for little kids: thick globs are a choking hazard.", "Picky-eater trick: hand them chopsticks or a toothpick (with you watching). A playful way to eat is often all it takes to try a new combination."],
    n: [290, 8, 40, 12, 4, 15, 300],
  },
  {
    t: "Corn Dog Mini Muffins", d: "Lightly sweet cornbread muffins baked around a piece of hot dog. Easier and less greasy than fried corn dogs.",
    cat: ["snack", "lunch"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 10, cook: 12, sv: 8, cost: 1.0, m: ["oven_baked"], eq: ["muffin_tin", "mixing_bowl", "whisk"], fz: true, kd: 3, st: "Fridge 3 days; freeze up to 2 months and warm in the microwave.", occ: ["lunchbox", "game_day", "birthday"],
    ing: [["cornmeal", "3/4 cup"], ["flour", "3/4 cup"], ["sugar", "2 tbsp"], ["baking powder", "2 tsp"], ["salt", "1/4 tsp"], ["milk", "3/4 cup"], ["eggs", "1"], ["butter", "3 tbsp", "melted"], ["hot dogs", "4", "each cut in 6 pieces"], ["ketchup", "for dipping"]],
    steps: ["Heat the oven to 400°F and grease a 24-cup mini muffin tin.", "Whisk the cornmeal, flour, sugar, baking powder and salt. Whisk in the milk, egg and butter until just combined.", "Spoon a tablespoon of batter into each cup and press a hot dog piece into the middle.", "Bake 10 to 12 minutes until golden and springy. Cool 5 minutes.", "Hot dogs are a top choking hazard for under 4s: quarter them lengthwise before baking for little ones.", "Picky-eater trick: swap a third of the hot dogs for steamed broccoli florets or corn kernels in some muffins. Same muffin, one change, and nobody has to eat the new ones."],
    n: [190, 6, 19, 10, 1, 4, 380],
  },
  {
    t: "Mac & Cheese Muffin Bites", d: "Baked mac and cheese in a mini muffin tin: crisp edges, soft middle, easy for small hands.",
    cat: ["lunch", "snack", "side"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 15, cook: 15, sv: 6, cost: 1.2, m: ["oven_baked", "boiled"], eq: ["muffin_tin", "stockpot", "grater"], fz: true, kd: 3, st: "Fridge 3 days; freeze up to 2 months and reheat at 350°F.", occ: ["lunchbox", "birthday"],
    ing: [["macaroni", "8 oz"], ["butter", "2 tbsp"], ["cheddar cheese", "2 cups", "grated"], ["milk", "1/2 cup"], ["eggs", "2"], ["frozen cauliflower", "1 cup", "steamed and mashed"], ["garlic powder", "1/4 tsp"], ["parmesan", "2 tbsp"], ["salt", "for the pasta water"]],
    steps: ["Heat the oven to 375°F and grease 24 mini muffin cups.", "Cook the macaroni in salted water until just tender. Drain and stir in the butter, 1 1/2 cups cheddar and the mashed cauliflower.", "Whisk the milk, eggs and garlic powder and stir into the pasta.", "Pack into the cups, top with the remaining cheddar and Parmesan and bake 15 minutes until golden. Cool 10 minutes before popping out.", "Picky-eater trick: serve them with a few steamed cauliflower florets, and tell them it's the same white vegetable melted into the cheese. Honest 'hidden' veg builds trust; secret veg can backfire when it's found."],
    n: [330, 16, 30, 16, 2, 3, 360],
  },
  {
    t: "Cauliflower Cheddar Tots", d: "Crispy oven tots made from cauliflower, cheddar and breadcrumbs. Shaped like the potato kind, with a cheesy taste.",
    cat: ["side", "snack"], aud: KIDS, cu: "american", sk: "easy",
    prep: 20, cook: 22, sv: 4, cost: 1.4, m: ["oven_baked", "steamed"], eq: ["sheet_pan", "food_processor", "mixing_bowl"], fz: true, kd: 3, st: "Freeze baked on a tray, then bag up to 2 months; re-crisp at 400°F.",
    ing: [["frozen cauliflower", "1 bag (12 oz)"], ["cheddar cheese", "3/4 cup", "grated"], ["eggs", "1"], ["breadcrumbs", "1/2 cup"], ["onion powder", "1/4 tsp"], ["salt", "1/4 tsp"], ["olive oil", "1 tbsp"], ["ketchup", "for dipping"]],
    steps: ["Heat the oven to 400°F and oil a lined sheet pan.", "Steam the cauliflower until very soft, cool, then squeeze it hard in a clean towel to get the water out. This is the key to crisp tots.", "Pulse it in a food processor until like rice, then mix with the cheese, egg, breadcrumbs, onion powder and salt.", "Roll tablespoons into tot shapes, lay on the pan and brush with oil. Bake 20 to 22 minutes, turning once, until golden.", "Picky-eater trick: serve them next to regular potato tots with ketchup, and call them 'cheesy tots'. Familiar shape and dip first, new food inside."],
    n: [190, 10, 13, 11, 3, 3, 390],
  },
  {
    t: "Roasted Carrot Coins with Maple Butter", d: "Carrots cut into coins and roasted until soft and sweet, finished with a little maple butter.",
    cat: ["side"], aud: ALL, cu: "american", sk: "beginner",
    prep: 10, cook: 25, sv: 4, cost: 0.6, m: ["roasted", "sheet_pan"], eq: ["sheet_pan", "knife_board"], kd: 4, st: "Fridge 4 days.",
    ing: [["carrots", "1 1/2 lb", "peeled, sliced into coins"], ["olive oil", "1 tbsp"], ["salt", "1/4 tsp"], ["butter", "1 tbsp", "melted"], ["maple syrup", "2 tsp", "skip for under 2s"], ["cinnamon", "a pinch", "", true]],
    steps: ["Heat the oven to 425°F. Toss the carrot coins with the oil and salt on a sheet pan, spread out.", "Roast 22 to 25 minutes, turning once, until fork-tender and browned at the edges.", "Toss with the melted butter, maple and cinnamon.", "For toddlers, roast until very soft (squishable between your fingers) and cut coins in half: round, firm pieces are a choking risk. Skip the maple under 2.", "Picky-eater trick: roasting makes vegetables sweeter and less bitter than boiling. If they eat carrots this way, try parsnips or sweet potato the same way next: same coin, same butter."],
    n: [110, 1, 15, 6, 4, 9, 260],
  },
  {
    t: "Parmesan Green Bean Fries", d: "Green beans in a crunchy Parmesan crumb, baked until crisp. Dip them like fries.",
    cat: ["side", "snack"], aud: KIDS, cu: "american", sk: "easy",
    prep: 15, cook: 15, sv: 4, cost: 1.3, m: ["oven_baked", "air_fryer"], eq: ["sheet_pan", "mixing_bowl"], kd: 2, st: "Best fresh; re-crisp in the oven or air fryer.",
    ing: [["green beans", "1 lb", "trimmed"], ["eggs", "1", "beaten"], ["panko", "3/4 cup"], ["parmesan", "1/3 cup", "grated"], ["garlic powder", "1/4 tsp"], ["olive oil", "1 tbsp"], ["ranch dressing", "for dipping"]],
    steps: ["Heat the oven to 425°F and line and oil a sheet pan (or use the air fryer at 390°F).", "Mix the panko, Parmesan and garlic powder.", "Toss the beans in the egg, then in the crumbs, pressing to coat.", "Lay out in one layer, drizzle with oil and bake 12 to 15 minutes (air fryer 8 to 10) until golden.", "For under 4s, cook until soft inside and cut into short pieces.", "Picky-eater trick: if it looks like a fry, kids will try it like a fry. Put out both these and regular fries with the same dip, and let them choose."],
    n: [150, 7, 16, 7, 3, 3, 220],
  },

  // =================================================================== BREAKFAST, BAKES AND TREATS
  {
    t: "Pink Beet Pancakes", d: "Fluffy pancakes turned bright pink with a little cooked beet. The color is the fun part; the taste is mild and sweet.",
    cat: ["breakfast"], aud: ALL, cu: "american", sk: "beginner",
    prep: 10, cook: 15, sv: 4, cost: 0.9, m: ["stovetop"], eq: ["blender", "skillet"], fz: true, kd: 3, st: "Freeze cooled pancakes between paper up to 2 months; toast from frozen.", occ: ["birthday"],
    ing: [["beets", "1 small", "cooked and peeled (about 1/3 cup)"], ["milk", "1 cup"], ["eggs", "1"], ["flour", "1 1/4 cups"], ["baking powder", "2 tsp"], ["sugar", "1 tbsp", "skip for under 2s"], ["vanilla extract", "1 tsp"], ["butter", "2 tbsp", "melted, plus more for the pan"], ["greek yogurt", "for topping"], ["strawberries", "for topping"]],
    steps: ["Blend the beet, milk, egg, vanilla and melted butter until completely smooth and pink.", "Whisk the flour, baking powder and sugar in a bowl, pour in the pink mix and stir until just combined.", "Cook 1/4 cups in a buttered skillet over medium for 2 minutes until bubbles form, flip and cook 1 minute more.", "Top with yogurt and strawberries. For toddlers, cut into strips.", "Picky-eater trick: let kids pour the beet into the blender and watch it turn pink. Cooking together is one of the most reliable ways to get a picky eater to taste something."],
    n: [280, 9, 40, 9, 2, 8, 380],
  },
  {
    t: "Carrot Zucchini Mini Muffins", d: "Soft, lightly sweet mini muffins with grated carrot and zucchini. Great for breakfast on the go or a snack.",
    cat: ["breakfast", "snack", "baking_bread"], aud: ALL, cu: "american", sk: "beginner",
    prep: 15, cook: 14, sv: 12, cost: 0.4, m: ["oven_baked"], eq: ["muffin_tin", "mixing_bowl", "grater"], fz: true, kd: 4, st: "Room temperature 2 days, fridge 4; freeze up to 3 months.", occ: ["lunchbox"],
    ing: [["flour", "1 cup"], ["rolled oats", "1/2 cup"], ["baking powder", "1 1/2 tsp"], ["cinnamon", "1 tsp"], ["salt", "1/4 tsp"], ["eggs", "2"], ["applesauce", "1/2 cup"], ["maple syrup", "1/4 cup"], ["neutral oil", "3 tbsp"], ["carrots", "1", "finely grated"], ["zucchini", "1 small", "finely grated and squeezed dry"], ["raisins", "1/4 cup", "chopped; skip for under 2s", true]],
    steps: ["Heat the oven to 375°F and grease 24 mini muffin cups.", "Whisk the flour, oats, baking powder, cinnamon and salt.", "In another bowl whisk the eggs, applesauce, maple and oil, then stir in the carrot and zucchini.", "Fold the dry into the wet until just combined, fill the cups three-quarters full and bake 12 to 14 minutes until springy.", "Picky-eater trick: have kids do the grating (with your hands guiding) and spot the orange and green flecks in the muffins. Knowing the vegetables are in there, and liking it anyway, is the goal."],
    n: [140, 3, 21, 5, 2, 7, 120],
  },
  {
    t: "Apple Donuts with Yogurt Frosting", d: "Thick apple rings 'frosted' with yogurt and topped with granola, berries or a few chocolate chips.",
    cat: ["snack", "dessert"], aud: KIDS, cu: "american", sk: "beginner",
    prep: 10, cook: 0, sv: 4, cost: 0.9, m: ["no_cook"], eq: ["knife_board"], st: "Make and eat right away.", occ: ["birthday", "lunchbox"],
    ing: [["apples", "2", "crisp"], ["lemon", "1/2", "juiced"], ["vanilla yogurt", "1/2 cup", "or plain Greek yogurt"], ["peanut butter", "2 tbsp", "", true], ["granola", "1/4 cup", "", true], ["blueberries", "1/2 cup"], ["chocolate chips", "1 tbsp", "", true]],
    steps: ["Core the apples and cut across into 1/2-inch rings. Brush with lemon juice so they stay white.", "Pat the rings dry, then spread with yogurt (or peanut butter) like frosting.", "Set out the toppings and let kids decorate their own 'donuts'.", "For under 4s, use soft toppings (berries cut in half, no granola), and slice the decorated ring into thin strips: raw apple is a choking risk.", "Picky-eater trick: decorating is the hook. A child who won't eat apple slices will often eat an apple they've 'made', which is a big step for fruit refusers."],
    n: [140, 4, 24, 4, 4, 17, 30],
  },
  {
    t: "Berry Spinach Smoothie Pops", d: "A thick berry, banana and yogurt smoothie with a handful of spinach, frozen into pops. Purple, not green.",
    cat: ["snack", "dessert"], aud: ALL, cu: "american", sk: "beginner",
    prep: 10, cook: 0, sv: 8, cost: 0.6, m: ["no_cook"], eq: ["blender"], fz: true, st: "Freeze in molds up to 2 months.",
    ing: [["frozen mixed berries", "2 cups"], ["bananas", "1", "ripe"], ["spinach", "1 big handful"], ["plain yogurt", "1 cup"], ["milk", "1/2 cup"], ["honey", "1 tbsp", "skip for under 2s; never before 12 months", true]],
    steps: ["Blend everything until completely smooth. Taste: add a little honey for over 2s if the berries are tart.", "Pour into ice pop molds or small paper cups with a stick, and freeze at least 5 hours.", "Run the mold under warm water for a few seconds to loosen.", "Picky-eater trick: make one batch with the spinach and one without, side by side, and let kids taste both. When they can't tell, it's a powerful 'see, you do like it' moment, and it's honest."],
    n: [70, 3, 13, 1, 2, 9, 25],
  },
  {
    t: "Strawberry Yogurt Freezer Bites", d: "Little frozen dots of strawberry yogurt that melt in the mouth. A cool snack for teething toddlers and hot days.",
    cat: ["snack", "dessert"], aud: LITTLE, cu: "american", sk: "beginner",
    prep: 10, cook: 0, sv: 6, cost: 0.5, m: ["no_cook"], eq: ["blender", "sheet_pan"], fz: true, st: "Freeze in a bag up to 1 month.",
    ing: [["strawberries", "1 cup", "hulled"], ["greek yogurt", "1 cup", "plain whole-milk"], ["vanilla extract", "1/4 tsp"]],
    steps: ["Blend the strawberries and yogurt until smooth.", "Spoon into a zip bag, snip a small corner and pipe small dots onto a parchment-lined sheet pan.", "Freeze 2 hours until firm, then bag them up.", "Serve a few at a time, seated, and let them soften a minute for young toddlers.", "Picky-eater trick: offer them next to a few fresh strawberries. The flavor they already know from the bite makes the fresh fruit less of a leap."],
    n: [45, 4, 4, 1, 0, 3, 15],
  },
];
