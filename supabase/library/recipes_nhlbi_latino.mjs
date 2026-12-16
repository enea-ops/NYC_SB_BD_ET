// Recipes adapted from "Delicious Heart Healthy Latino Recipes / Platillos Latinos ¡Sabrosos y Saludables!",
// National Heart, Lung, and Blood Institute (NHLBI), NIH Publication No. 08-4049 (2008)
// (https://www.nhlbi.nih.gov/resources/delicious-heart-healthy-latino-recipes-book-platillos-latinos-sabrosos-y-saludables).
// NHLBI: "Unless noted otherwise, information posted on the NHLBI website within the nhlbi.nih.gov domain is in
// the public domain." It asks for credit to NHLBI, NIH and HHS. The book's photos and logos are not used.
// Ingredient lists and amounts follow the cookbook, mapped to the Tote & Table catalog. Directions are
// rewritten in our own words and some titles changed to avoid clashes, so every recipe is marked modified.
// Calories, protein, carbs, fat, fiber and sodium are the cookbook's per-serving figures; sugar is our estimate.
// Left out: Cherry Pineapple Delight (built on a boxed sugar-free gelatin product).

const AD = "adult_18_64", OL = "older_65", TE = "teen_13_17", CH = "child_6_12", PS = "preschool_2_5", TD = "toddler_12_24";
const FAMILY = [PS, CH, TE, AD, OL, "family_friendly"];
const GROWN = [TE, AD, OL];
const URL = "https://www.nhlbi.nih.gov/resources/delicious-heart-healthy-latino-recipes-book-platillos-latinos-sabrosos-y-saludables";
const nhlbi = (title) => ({
  source_id: "nhlbi-platillos-latinos", source_url: URL, modified: true, collected_on: "2026-12-16",
  source_author: "National Heart, Lung, and Blood Institute (NHLBI), NIH",
  attribution: `Adapted from "${title}", Delicious Heart Healthy Latino Recipes (Platillos Latinos ¡Sabrosos y Saludables!), NHLBI, NIH, HHS.`,
});
const HEART = ["reduced_sodium"];

export const recipes = [
  // ------------------------------------------------------------------ mains
  {
    t: "Mexican Beef & Hominy Pozole", d: "Tender lean beef simmered with tomato, cilantro and hominy.", ...nhlbi("Mexican Pozole"),
    cat: ["dinner", "soup_stew", "batch_freezer"], aud: FAMILY, cu: "mexican", sk: "easy",
    prep: 15, cook: 120, sv: 10, cost: 1.9, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "knife_board"], fz: true, kd: 4, sea: ["winter"],
    ing: [["stew beef", "2 lb", "lean eye of round, cubed"], ["olive oil", "1 tbsp"], ["onion", "1 large", "chopped"], ["garlic", "1 clove", "chopped"], ["salt", "1/4 tsp"], ["black pepper", "1/8 tsp"], ["cilantro", "1/4 cup"], ["canned tomatoes", "15 oz", "stewed"], ["tomato paste", "2 oz"], ["hominy", "29 oz can", "drained"]],
    steps: ["Brown the beef cubes in the hot oil in a large pot, in batches so they sear rather than steam.", "Add the onion, garlic, salt, pepper, cilantro and enough water to cover. Cover and simmer gently until the beef is tender, about 1 1/2 hours.", "Stir in the tomatoes and tomato paste and simmer 20 minutes.", "Add the hominy and cook 15 minutes more, adding a splash of water if the stew gets too thick.", "For a chicken version, use chicken breast and simmer only about 30 minutes before adding the tomatoes."],
    n: [253, 22, 19, 10, 4, 4, 425],
  },
  {
    t: "Salvadoran Chicken & Cheese Pupusas", d: "Masa cakes stuffed with a chicken, pepper and tomato filling, griddled golden.", ...nhlbi("Pupusas Revueltas"),
    cat: ["dinner", "lunch"], aud: FAMILY, cu: "global", sk: "intermediate",
    prep: 40, cook: 30, sv: 12, cost: 1.3, m: ["stovetop"], eq: ["skillet", "mixing_bowl", "knife_board"], fz: true, kd: 3,
    ing: [["ground chicken", "1 lb", "breast"], ["vegetable oil", "1 tbsp"], ["onion", "1/2 small", "finely diced"], ["garlic", "1 clove", "minced"], ["green bell pepper", "1 medium", "minced"], ["tomatoes", "1 small", "finely chopped"], ["salt", "1/2 tsp"], ["masa harina", "5 cups"], ["mozzarella", "8 oz", "low-fat, grated"]],
    steps: ["Cook the chicken in the oil over low heat, breaking it up, until no pink remains.", "Add the onion, garlic, pepper, tomato and salt and cook until the filling reaches 165°F (74°C). Let it cool.", "Stir about 6 cups of water into the masa harina to make a firm, smooth dough, then work in the cheese.", "Divide into 24 balls. Press a hollow in each, spoon in some filling, pinch closed and pat into a thick round.", "Cook on a very hot dry skillet or griddle until golden and speckled on both sides. Serve 2 per person, with pickled cabbage."],
    n: [290, 14, 38, 7, 5, 2, 223],
  },
  {
    t: "Beef, Rice & Vegetable Skillet Casserole", d: "One-pan ground beef, rice, peas and tomatoes, simmered together.", ...nhlbi("Quick Beef Casserole"),
    cat: ["dinner"], aud: [TD, ...FAMILY], cu: "global", sk: "beginner",
    prep: 15, cook: 40, sv: 8, cost: 1.1, m: ["stovetop", "one_pot"], eq: ["skillet", "knife_board"], fz: true, kd: 3, diets: HEART,
    ing: [["lean ground beef", "8 oz"], ["onion", "1 cup", "chopped"], ["celery", "1 cup", "chopped"], ["green bell pepper", "1 cup", "cubed"], ["canned tomatoes", "3 1/2 cups", "diced"], ["salt", "1/4 tsp"], ["black pepper", "1/2 tsp"], ["paprika", "1/4 tsp"], ["peas", "1 cup", "frozen"], ["carrots", "2 small", "diced"], ["rice", "1 cup", "uncooked"]],
    steps: ["Brown the beef in a large deep skillet and pour off the fat.", "Add everything else plus 1 1/2 cups water and stir well.", "Cover and bring to a boil over medium heat, then turn the heat to low and simmer 35 minutes, until the rice is tender."],
    n: [201, 9, 31, 5, 3, 6, 164],
  },
  {
    t: "Garlicky Stir-Fried Sirloin with Onions & Potatoes", d: "Thin strips of steak with soft onions and tomato, over boiled potatoes.", ...nhlbi("Stir-fried Beef"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "easy",
    prep: 15, cook: 25, sv: 6, cost: 2.4, m: ["stovetop", "boiled"], eq: ["skillet", "saucepan", "knife_board"], kd: 2, diets: HEART,
    ing: [["sirloin steak", "1 1/2 lb"], ["vegetable oil", "2 tsp"], ["garlic", "1 clove", "minced"], ["white vinegar", "1 tsp"], ["salt", "1/8 tsp"], ["black pepper", "1/8 tsp"], ["onion", "2 large", "sliced"], ["tomatoes", "1 large", "sliced"], ["potatoes", "3 cups", "boiled, diced"]],
    steps: ["Trim the fat from the steak and cut it into thin, small strips.", "Cook the garlic in the oil until just golden. Add the steak, vinegar, salt and pepper and stir-fry about 6 minutes, until browned.", "Add the onion and tomato and cook until the onion turns translucent.", "Serve over the warm boiled potatoes."],
    n: [274, 24, 33, 5, 3, 4, 96],
  },
  {
    t: "Puerto Rican Plantain & Beef Casserole", d: "Layers of sweet plantain mash, sofrito beef, green beans and cheese.", ...nhlbi("Puerto Rican Yellow Plantain and Meat Casserole (Piñón)"),
    cat: ["dinner", "special_occasion"], aud: FAMILY, cu: "caribbean", sk: "intermediate",
    prep: 30, cook: 45, sv: 12, cost: 1.8, m: ["boiled", "stovetop", "oven_baked"], eq: ["stockpot", "skillet", "baking_dish", "mixing_bowl", "whisk"], fz: true, kd: 3,
    ing: [["lean ground beef", "1 1/2 lb"], ["green bell pepper", "2 medium", "chopped"], ["onion", "1 medium", "chopped"], ["bay leaves", "3"], ["cilantro", "1/4 cup", "chopped"], ["beef broth", "1 cup", "low-sodium"], ["mini sweet peppers", "5", "chopped"], ["annatto seeds", "1/2 tbsp", "as achiote paste"], ["garlic", "2 cloves", "chopped"], ["tomato sauce", "1 cup"],
      ["plantains", "8 large", "very ripe, yellow, peeled"], ["olive oil", "2 tbsp"], ["egg whites", "5"], ["green beans", "1 1/2 cups", "cooked"], ["mozzarella", "1/2 cup", "low-fat, shredded"]],
    steps: ["Heat the oven to 350°F (180°C).", "Brown the beef and drain the fat. Add the peppers, onion, bay leaves, cilantro, broth, sweet peppers, achiote, garlic and tomato sauce and cook 5 minutes. Remove the bay leaves.", "Boil the plantains in plenty of water until soft, drain, and mash with the oil into a soft dough.", "Beat the egg whites until foamy.", "In an 11x14-inch pan layer half the plantain, all the beef, half the egg white and half the beans. Add the rest of the beans, the rest of the plantain, the remaining egg white and the cheese.", "Bake 20 minutes, until set and lightly golden."],
    n: [401, 19, 71, 8, 7, 30, 194],
  },
  {
    t: "Oat & Pepper Turkey Meatloaf", d: "Five-slice turkey loaf with oats, celery and green pepper.", ...nhlbi("Turkey Meatloaf"),
    cat: ["dinner", "meal_prep"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 10, cook: 25, rest: 5, sv: 5, cost: 1.7, m: ["oven_baked"], eq: ["loaf_pan", "mixing_bowl", "knife_board"], fz: true, kd: 3, diets: HEART,
    ing: [["ground turkey", "1 lb", "93% lean"], ["rolled oats", "1/2 cup"], ["eggs", "1 large"], ["onion", "1 small", "minced"], ["ketchup", "1/4 cup"], ["celery", "2 stalks", "chopped"], ["garlic", "2 cloves", "minced"], ["green bell pepper", "1/2", "diced"]],
    steps: ["Heat the oven to 350°F (180°C).", "Mix everything together with your hands until evenly combined.", "Press into a loaf pan and bake about 25 minutes, until 165°F (74°C) in the center.", "Rest 5 minutes, then cut into 5 slices."],
    n: [197, 23, 11, 7, 2, 4, 218],
  },
  {
    t: "Chicken Picadillo with Raisins & Olives", d: "Peppers, onion and chicken in a lemony tomato sauce with sweet raisins.", ...nhlbi("Chickadillo"),
    cat: ["dinner"], aud: FAMILY, cu: "caribbean", sk: "easy",
    prep: 15, cook: 25, sv: 6, cost: 1.6, m: ["stovetop"], eq: ["skillet", "knife_board"], fz: true, kd: 3, diets: HEART,
    ing: [["chicken breast", "1 lb", "cut in thin strips"], ["olive oil", "2 tsp"], ["onion", "1 large", "finely chopped"], ["green bell pepper", "1 medium", "finely chopped"], ["red bell pepper", "1 medium", "finely chopped"], ["garlic", "3 cloves", "mashed"], ["tomato sauce", "1/3 cup", "no salt added"], ["low-sodium chicken broth", "1/3 cup"], ["lemon", "2", "juiced, about 1/3 cup"], ["cumin", "1/4 tsp"], ["bay leaves", "2"], ["golden raisins", "1/4 cup"],
      ["cilantro", "a handful", "to garnish"], ["capers", "1 tbsp", "drained", true], ["green olives", "2 tbsp", "chopped", true]],
    steps: ["Soften the onion, peppers and garlic in the oil for about 5 minutes.", "Add the chicken and stir-fry 5 to 10 minutes, until cooked through.", "Add the tomato sauce, broth, lemon juice, 1/3 cup water, cumin, bay leaves and raisins. Cover, lower the heat and simmer 10 minutes.", "Take out the bay leaves. Serve over brown rice with black beans, scattered with cilantro, capers and olives."],
    n: [162, 18, 13, 5, 2, 8, 133],
  },
  {
    t: "Chilean Corn & Beef Pie", d: "Spiced beef and chicken under a creamy basil-corn topping, baked brown.", ...nhlbi("Chilean Corn and Meat Pie (Pastel de Choclo)"),
    cat: ["dinner"], aud: FAMILY, cu: "global", sk: "intermediate",
    prep: 20, cook: 55, sv: 4, cost: 2.3, m: ["stovetop", "oven_baked"], eq: ["skillet", "blender", "baking_dish"], fz: true, kd: 3, sea: ["summer"], diets: HEART,
    ing: [["cooking spray"], ["chicken breast", "4 oz"], ["lean ground beef", "8 oz", "95% lean"], ["green bell pepper", "1", "chopped"], ["black pepper", "1/2 tsp", "divided"], ["raisins", "1/2 cup"], ["olives", "2 tsp", "chopped"],
      ["canola oil", "1/2 tbsp"], ["paprika", "1/8 tsp"], ["onion", "1 medium", "finely chopped"], ["frozen corn", "16 oz", "thawed"], ["skim milk", "1/2 cup"], ["cumin", "3/4 tsp"], ["dried basil", "1 tsp"], ["salt", "a pinch", "", true]],
    steps: ["Heat the oven to 400°F (200°C).", "Cook the chicken in a sprayed skillet about 4 minutes a side, until cooked through, then shred it.", "Brown the beef in the same pan, then stir in the green pepper, half the black pepper, the raisins and olives. Spread in an 8-inch square dish and scatter the chicken on top.", "Warm the oil and paprika in the skillet and cook the onion about 5 minutes.", "Blend the corn, milk, cumin, basil, salt and remaining pepper until fairly smooth, add to the onion and cook 5 minutes.", "Spoon the corn over the meat and bake 35 to 40 minutes, until browned on top."],
    n: [251, 21, 31, 6, 3, 17, 69],
  },
  {
    t: "Baked Tilapia with Tomatoes, Olives & Thyme", d: "Mild white fish under a warm, chunky tomato and olive topping.", ...nhlbi("Baked Tilapia With Tomatoes"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "beginner",
    prep: 15, cook: 20, sv: 4, cost: 2.6, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl", "knife_board"], kd: 2, diets: ["mediterranean", "reduced_sodium"],
    ing: [["cooking spray"], ["tilapia", "4 fillets"], ["tomatoes", "4 medium", "peeled, chopped"], ["olive oil", "2 tbsp"], ["dried thyme", "1 1/2 tsp"], ["olives", "1/4 cup", "black, pitted, diced"], ["chili flakes", "1/4 tsp"], ["garlic", "2 cloves", "minced"], ["red onion", "1/2 cup", "diced"], ["lime", "1", "juiced, about 1 tbsp"], ["parsley", "to garnish"], ["lemon", "1", "wedges, to serve"]],
    steps: ["Heat the oven to 400°F (200°C) and spray a baking dish.", "Lay the fillets in the dish without overlapping.", "Stir the tomatoes, oil, thyme, olives, chili flakes, garlic, onion and lime juice together and spoon over the fish.", "Bake uncovered 15 to 20 minutes, until the fish flakes easily. Finish with parsley and lemon wedges."],
    n: [265, 22, 9, 16, 3, 5, 172],
  },
  {
    t: "Black Bean & Pepper Veggie Wraps", d: "Whole-wheat wraps with peppers, creamy black beans, avocado and salsa.", ...nhlbi("Maria's Veggie Wrap"),
    cat: ["lunch", "dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "mexican", sk: "beginner",
    prep: 15, cook: 10, sv: 4, cost: 1.9, m: ["stovetop"], eq: ["skillet", "mixing_bowl", "knife_board"], kd: 2, diets: ["flexitarian"],
    ing: [["red bell pepper", "1 medium", "sliced"], ["bell pepper", "1 medium", "yellow, sliced"], ["onion", "1", "sliced"], ["canola oil", "1 tsp"], ["black beans", "15 oz can", "low-sodium, rinsed"], ["avocado", "1/2", "diced"], ["lime", "1", "juiced"], ["cilantro", "1/2 cup", "chopped"], ["chili powder", "1 tsp", "", true], ["sour cream", "1 cup", "fat-free"], ["whole wheat tortillas", "4", "8-inch"], ["salsa", "1/2 cup", "fresh tomato salsa"]],
    steps: ["Cook the peppers and onion in the oil over medium heat for 5 minutes. Add the beans and simmer 5 minutes more.", "Mix the avocado, lime juice, cilantro and chili powder. Set half aside for the top.", "Stir the sour cream into the beans.", "Warm the tortillas, spoon in the beans and the avocado mixture, drizzle each with 2 tablespoons salsa, fold and roll. Top with the reserved avocado."],
    n: [367, 16, 66, 6, 14, 8, 318],
  },
  {
    t: "Brazilian Baked Spinach Rice", d: "Spinach, brown rice, egg whites and mozzarella baked into squares.", ...nhlbi("Brazilian Rice"),
    cat: ["side", "lunch"], aud: [TD, ...FAMILY], cu: "global", sk: "beginner",
    prep: 15, cook: 30, sv: 8, cost: 1.2, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl"], kd: 3, diets: ["flexitarian", "reduced_sodium"],
    ing: [["cooking spray"], ["frozen spinach", "24 oz", "thawed, squeezed dry"], ["brown rice", "1 cup", "cooked"], ["olive oil", "2 tbsp"], ["liquid egg substitute", "1 cup", "or egg whites"], ["mozzarella", "3/4 cup", "fat-free, shredded"], ["skim milk", "1 cup"], ["onion", "1/2 medium", "chopped"], ["worcestershire sauce", "1/2 tbsp", "low-sodium"], ["dried marjoram", "1/4 tsp"], ["dried thyme", "1/4 tsp"], ["dried rosemary", "1/4 tsp"]],
    steps: ["Heat the oven to 350°F (180°C) and spray a 2-quart baking dish.", "Press the spinach in a colander until no more water runs out.", "Mix everything together in a large bowl, spread in the dish and bake 30 minutes, until set.", "Cut into 8 squares."],
    n: [137, 10, 12, 6, 3, 3, 186],
  },
  // ------------------------------------------------------------------ soups and sides
  {
    t: "Hearty Lentil Soup with Oregano & Basil", d: "Brown lentils simmered with carrots, celery and crushed tomatoes.", ...nhlbi("Lentil Soup"),
    cat: ["soup_stew", "lunch", "dinner", "batch_freezer"], aud: [TD, ...FAMILY], cu: "global", sk: "beginner",
    prep: 15, cook: 70, sv: 11, cost: 0.6, m: ["stovetop", "one_pot"], eq: ["stockpot", "knife_board"], fz: true, kd: 4, sea: ["autumn", "winter"], diets: ["flexitarian", "mediterranean", "reduced_sodium"],
    ing: [["olive oil", "2 tbsp"], ["carrots", "2 medium", "diced"], ["celery", "2 stalks", "chopped"], ["onion", "1 small", "chopped"], ["garlic", "2 cloves", "minced"], ["dried oregano", "1 tsp"], ["dried basil", "1 tsp"], ["black pepper", "1/2 tsp"], ["lentils", "2 cups", "dry, rinsed"], ["crushed tomatoes", "14 1/2 oz can"], ["vegetable stock", "2 cups"]],
    steps: ["Soften the carrots, celery and onion in the oil over medium heat.", "Add the garlic, oregano, basil and pepper and cook 2 minutes.", "Add the lentils, tomatoes, stock and 6 1/2 cups water. Cover and bring to a boil.", "Lower the heat and simmer at least 1 hour, until the lentils are tender."],
    n: [151, 9, 24, 3, 7, 3, 248],
  },
  {
    t: "Oven-Fried Yuca Wedges", d: "Simmered yuca cut into wedges and baked crisp with barely any oil.", ...nhlbi("Oven-fried Yuca"),
    cat: ["side", "snack"], aud: [TD, ...FAMILY], cu: "caribbean", sk: "beginner",
    prep: 10, cook: 45, sv: 6, cost: 0.6, m: ["boiled", "oven_baked"], eq: ["stockpot", "sheet_pan", "knife_board"], kd: 2, diets: HEART,
    ing: [["yuca", "1 lb", "fresh or frozen, peeled"], ["cooking spray"]],
    steps: ["Cut the yuca into 3-inch pieces, cover with cold water and simmer 20 to 30 minutes, until a fork slides in.", "Heat the oven to 350°F (180°C). Cool the yuca, pull out the woody core and cut into 3/4-inch wedges.", "Spread on a sprayed sheet pan, spray the tops, cover with foil and bake 8 minutes. Uncover and bake 7 minutes more. Always cook yuca fully; never eat it raw."],
    n: [93, 2, 20, 1, 1, 1, 3],
  },
  {
    t: "Salvadoran Pickled Cabbage Slaw", d: "Tangy cabbage, carrot and onion pickle with oregano, made for pupusas.", ...nhlbi("Encurtido Salvadoreño"),
    cat: ["side", "sauce_condiment", "salad"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "beginner",
    prep: 15, cook: 2, rest: 120, sv: 8, cost: 0.3, m: ["boiled", "no_cook"], eq: ["stockpot", "mixing_bowl", "grater", "knife_board"], ma: true, kd: 2,
    ing: [["cabbage", "1 medium head", "chopped"], ["carrots", "2 small", "grated"], ["onion", "1 small", "sliced"], ["chili flakes", "1/2 tsp", "", true], ["dried oregano", "1/2 tsp"], ["olive oil", "1 tsp"], ["salt", "1 tsp"], ["brown sugar", "1 tsp"], ["white vinegar", "1/4 cup"]],
    steps: ["Blanch the cabbage in boiling water for 1 minute and drain well.", "Toss with all the remaining ingredients and 1/2 cup water.", "Refrigerate at least 2 hours before serving."],
    n: [41, 2, 7, 1, 2, 4, 293],
  },
  {
    t: "Quinoa & Black Bean Salad with Lime", d: "Fluffy quinoa, beans, tomato and peppers in a cumin-lime dressing.", ...nhlbi("Quinoa and Black Bean Salad"),
    cat: ["salad", "lunch", "meal_prep"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "beginner",
    prep: 20, cook: 15, rest: 15, sv: 6, cost: 1.1, m: ["boiled", "no_cook"], eq: ["saucepan", "mixing_bowl", "whisk", "knife_board"], ma: true, kd: 3, sea: ["summer"], diets: ["flexitarian", "mediterranean"],
    ing: [["quinoa", "1/2 cup", "rinsed"], ["olive oil", "1 1/2 tbsp"], ["lime", "2", "juiced, about 3 tbsp"], ["cumin", "1/4 tsp"], ["ground coriander", "1/4 tsp"], ["cilantro", "2 tbsp", "chopped"], ["scallions", "2", "minced"], ["black beans", "15 oz can", "rinsed"], ["tomatoes", "2 cups", "chopped"], ["red bell pepper", "1 medium", "chopped"], ["green bell pepper", "1 medium", "chopped"], ["jalapeno", "2", "minced, to taste", true], ["black pepper", "to taste"]],
    steps: ["Simmer the quinoa in 1 1/2 cups boiling water 10 to 15 minutes, until the water is absorbed. Cool 15 minutes.", "Whisk the oil, lime juice, cumin, coriander, cilantro and scallions.", "Toss the beans, tomato, peppers and chilies with the quinoa and dressing. Season with pepper and chill."],
    n: [208, 9, 34, 5, 7, 4, 284],
  },
  {
    t: "Cabbage, Tomato & Radish Salad", d: "Crisp shredded cabbage and radishes with a light cilantro vinaigrette.", ...nhlbi("Fresh Cabbage and Tomato Salad"),
    cat: ["salad", "side"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "beginner",
    prep: 15, cook: 0, sv: 8, cost: 0.4, m: ["no_cook"], eq: ["mixing_bowl", "knife_board"], kd: 2, diets: ["flexitarian", "reduced_sodium"],
    ing: [["cabbage", "1 small head", "thinly sliced"], ["tomatoes", "2 medium", "cubed"], ["radishes", "1 cup", "sliced"], ["salt", "1/4 tsp"], ["olive oil", "2 tsp"], ["rice vinegar", "2 tbsp", "or lemon juice"], ["black pepper", "1/2 tsp"], ["cayenne", "1/2 tsp"], ["cilantro", "2 tbsp", "chopped"]],
    steps: ["Put the cabbage, tomato and radishes in a large bowl.", "Stir the salt, oil, vinegar, black pepper, cayenne and cilantro together.", "Pour over the vegetables, toss and serve."],
    n: [41, 2, 7, 1, 3, 4, 88],
  },
  {
    t: "Balsamic Grilled Vegetable Kabobs", d: "Squash, peppers, onion, mushrooms and corn on skewers with a balsamic baste.", ...nhlbi("Grilled Vegetable Kabobs"),
    cat: ["side", "dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "global", sk: "easy",
    prep: 25, cook: 30, sv: 8, cost: 1.3, m: ["grilled", "boiled"], eq: ["grill_pan", "saucepan", "mixing_bowl", "knife_board"], kd: 3, sea: ["summer"], occ: ["picnic"], diets: ["flexitarian", "reduced_sodium"],
    ing: [["zucchini", "2 medium"], ["yellow squash", "2 medium"], ["bell pepper", "2", "red or green"], ["red onion", "2 medium"], ["cherry tomatoes", "16"], ["mushrooms", "8 oz"], ["corn on the cob", "2 ears"], ["cooking spray"], ["balsamic vinegar", "1/2 cup"], ["dijon mustard", "2 tbsp"], ["garlic", "3 cloves", "minced"], ["dried thyme", "1/4 tsp"]],
    steps: ["Cut the zucchini, squash and peppers into 2-inch chunks and the onions into wedges.", "Cut the corn into 1-inch rounds and boil 10 minutes.", "Mix the vinegar, mustard, garlic and thyme. Toss all the vegetables in it and thread onto 8 skewers (soak wooden ones first).", "Grill on a sprayed grill or grill pan over medium heat about 20 minutes, turning and basting with the leftover sauce."],
    n: [73, 4, 4, 1, 4, 7, 107],
  },
  {
    t: "Chayote Salad with Lemony Hot Pepper Sauce", d: "Tender sautéed chayote and peppers, chilled and dressed with a fiery lemon sauce.", ...nhlbi("Chayote Salad With Lemony Hot Sauce"),
    cat: ["salad", "side"], aud: GROWN, cu: "global", sk: "easy",
    prep: 20, cook: 12, rest: 120, sv: 6, cost: 1, m: ["stovetop"], eq: ["skillet", "food_processor", "knife_board"], ma: true, kd: 2, diets: ["flexitarian", "reduced_sodium"],
    ing: [["serrano peppers", "2", "or jarred malagueta peppers, drained"], ["onion", "1/2 cup", "finely chopped, divided"], ["garlic", "1 1/2 tsp", "minced, divided"], ["lemon", "2", "juiced, about 1/4 cup"], ["olive oil", "2 tsp"], ["chayote", "3 small", "or yellow squash; peeled, seeded, sliced"], ["red bell pepper", "1/2 cup", "chopped"], ["green bell pepper", "1/2 cup", "chopped"], ["roma tomatoes", "2", "diced"], ["black pepper", "1/4 tsp"]],
    steps: ["Blend the hot peppers to a paste, then add half the onion, half the garlic and the lemon juice. Let the sauce stand 30 minutes.", "Cook the rest of the onion and garlic in the oil for 2 minutes. Add the chayote and cook about 5 minutes, then the bell peppers for 5 minutes more.", "Season with black pepper, cool and chill 2 hours.", "Arrange on a platter, drizzle with the sauce and top with the tomato."],
    n: [68, 2, 12, 2, 5, 5, 332],
  },
  {
    t: "Spinach & Creamed Corn Casserole", d: "Creamed corn and spinach baked under a Parmesan crumb top.", ...nhlbi("Spinach Corn Casserole"),
    cat: ["side", "holiday_seasonal"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 10, cook: 30, sv: 12, cost: 0.7, m: ["stovetop", "oven_baked"], eq: ["saucepan", "baking_dish"], kd: 2, occ: ["thanksgiving"], diets: ["flexitarian"],
    ing: [["frozen spinach", "16 oz", "chopped"], ["onion", "1/2 cup", "white, minced"], ["scallions", "1/4 cup", "chopped"], ["creamed corn", "2 cans", "14 3/4 oz each"], ["canola oil", "1 tbsp"], ["white vinegar", "2 tsp"], ["salt", "1 tsp"], ["black pepper", "1/2 tsp"], ["breadcrumbs", "1/2 cup", "toasted"], ["parmesan", "2 tbsp", "grated"]],
    steps: ["Heat the oven to 400°F (200°C).", "Warm the spinach in a saucepan and drain it well.", "Mix with the onion, scallions, creamed corn, oil, vinegar, salt and pepper in a baking dish.", "Scatter the crumbs and Parmesan on top and bake 20 to 30 minutes, until bubbling and golden."],
    n: [100, 4, 18, 3, 3, 5, 419],
  },
  // ------------------------------------------------------------------ sauces
  {
    t: "Fresh Tomato Avocado Salsa", d: "Chunky Roma tomato salsa with chiles, lime and a little avocado.", ...nhlbi("Fresh Salsa"),
    cat: ["sauce_condiment", "snack"], aud: [CH, ...GROWN, "family_friendly"], cu: "mexican", sk: "beginner",
    prep: 15, cook: 0, sv: 8, cost: 0.5, m: ["no_cook"], eq: ["mixing_bowl", "knife_board"], kd: 1, occ: ["game_day"], diets: ["flexitarian", "reduced_sodium"],
    ing: [["roma tomatoes", "6", "diced"], ["onion", "1/2 medium", "finely chopped"], ["garlic", "1 clove", "finely minced"], ["serrano peppers", "2", "or jalapeños, finely chopped"], ["cilantro", "3 tbsp", "chopped"], ["lime", "1", "juiced"], ["dried oregano", "1/8 tsp", "crushed"], ["salt", "1/8 tsp"], ["black pepper", "1/8 tsp"], ["avocado", "1/2", "diced"]],
    steps: ["Combine everything in a glass or stainless steel bowl.", "Serve right away, or refrigerate and eat within 4 to 5 hours."],
    n: [42, 1, 7, 2, 2, 3, 44],
  },
  {
    t: "Argentinean Chimichurri with Lemon", d: "Bright parsley, garlic and oregano sauce for grilled meat, fish or vegetables.", ...nhlbi("Argentinean Chimichurri Sauce"),
    cat: ["sauce_condiment"], aud: GROWN, cu: "global", sk: "beginner",
    prep: 10, cook: 0, sv: 12, cost: 0.4, m: ["no_cook"], eq: ["food_processor", "jar", "knife_board"], ma: true, kd: 1, diets: ["mediterranean", "reduced_sodium"],
    ing: [["parsley", "1 cup", "flat-leaf, leaves only"], ["garlic", "4 cloves", "minced"], ["salt", "1/8 tsp"], ["black pepper", "1/4 tsp", "freshly ground"], ["chili flakes", "1/2 tsp"], ["dried oregano", "1 tbsp"], ["scallions", "2 tbsp", "minced"], ["olive oil", "1/2 cup"], ["white vinegar", "3/4 cup"], ["lemon", "1", "juiced, about 3 tbsp"]],
    steps: ["Pulse everything with 1/4 cup water in a blender or food processor until finely chopped but not smooth.", "Keep in a glass jar in the fridge. Spoon over grilled food or use as a marinade."],
    n: [88, 0, 2, 9, 0, 0, 30],
  },
  // ------------------------------------------------------------------ desserts and drinks
  {
    t: "Steamed Pears in Orange Sauce", d: "Whole pears steamed tender and glossed with a warm orange syrup.", ...nhlbi("Pear in Orange Sauce"),
    cat: ["dessert"], aud: [TD, ...FAMILY], cu: "global", sk: "beginner",
    prep: 10, cook: 20, sv: 4, cost: 0.9, m: ["steamed", "stovetop"], eq: ["steamer_basket", "saucepan"], kd: 2, sea: ["autumn", "winter"], diets: ["reduced_sodium"],
    ing: [["pears", "4 small", "peeled"], ["orange juice", "3/4 cup", "100% juice"], ["sugar", "4 tsp"]],
    steps: ["Steam the whole peeled pears about 15 minutes, until tender.", "Meanwhile simmer the orange juice and sugar over low heat for 5 minutes, then cool 5 minutes.", "Set a pear on each plate and spoon the sauce over."],
    n: [69, 1, 18, 0, 2, 14, 3],
  },
  {
    t: "Honey Cinnamon Flan", d: "Light baked custards with a honey-cinnamon base and a hint of lemon.", ...nhlbi("Classic Honey Flan"),
    cat: ["dessert", "special_occasion"], aud: [CH, ...GROWN, "family_friendly"], cu: "mexican", sk: "intermediate",
    prep: 15, cook: 45, rest: 30, sv: 4, cost: 0.9, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl", "whisk"], ma: true, kd: 2,
    ing: [["eggs", "1 large"], ["liquid egg substitute", "1/2 cup"], ["cooking spray"], ["skim milk", "1 1/2 cups"], ["honey", "1/4 cup plus 3 tbsp", "divided"], ["vanilla extract", "1 tsp"], ["lemon", "1", "zest of 1/2"], ["cinnamon", "1/2 tsp"]],
    steps: ["Heat the oven to 325°F (160°C) and boil a kettle. Spray 4 ovenproof custard cups.", "Beat the egg, egg substitute, milk, 1/4 cup plus 1 tablespoon honey, the lemon zest and vanilla until blended but not foamy.", "Mix the remaining 2 tablespoons honey with the cinnamon and put 1/2 tablespoon in each cup. Pour the custard on top.", "Stand the cups in a baking dish and pour boiling water around them 1 inch deep. Bake about 45 minutes, until a knife comes out clean.", "Serve warm or chilled, turned out onto plates."],
    n: [199, 8, 40, 2, 0, 38, 114], st: "Refrigerate covered up to 2 days. Contains honey: not for babies under 12 months.",
  },
  {
    t: "Strawberry Banana Graham Parfaits", d: "Layers of vanilla yogurt, fresh fruit and graham cracker crumbs.", ...nhlbi("Strawberry Banana Yogurt Parfait"),
    cat: ["dessert", "breakfast", "snack"], aud: [PS, CH, TE, AD, OL, "family_friendly", "picky_eaters"], cu: "american", sk: "beginner",
    prep: 15, cook: 0, sv: 8, cost: 1.1, m: ["no_cook"], eq: ["knife_board"], ma: true, kd: 1,
    ing: [["vanilla yogurt", "4 cups", "light, fat-free"], ["bananas", "2 large", "sliced"], ["strawberries", "2 cups", "sliced"], ["graham crackers", "2 cups", "crumbled"], ["whipped cream", "1/2 cup", "light", true]],
    steps: ["In each glass layer 1 tablespoon each of yogurt, banana and strawberries with 1/4 cup graham crumbs.", "Repeat the layers until the glasses are full.", "Top with a spoonful of whipped cream if you like, and serve, or chill up to 2 hours."],
    n: [179, 6, 36, 2, 2, 20, 190],
  },
  {
    t: "Mango Banana Milk Shake", d: "Frothy blend of mango, banana and cold milk.", ...nhlbi("Mango Shake"),
    cat: ["drink", "breakfast", "snack"], aud: [TD, ...FAMILY, "picky_eaters"], cu: "global", sk: "beginner",
    prep: 5, cook: 0, sv: 4, cost: 0.7, m: ["no_cook"], eq: ["blender"], kd: 1, sea: ["summer"],
    ing: [["milk", "2 cups", "low-fat (1%)"], ["mango", "1", "pitted, or 4 tbsp frozen mango juice concentrate"], ["bananas", "1 small"]],
    steps: ["Blend the milk, mango, banana and 2 ice cubes until foamy.", "Pour and serve right away. Papaya or strawberries work in place of the mango."],
    n: [106, 5, 20, 2, 2, 16, 63],
  },
];
