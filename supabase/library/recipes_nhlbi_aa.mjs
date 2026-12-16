// Recipes adapted from "Heart Healthy Home Cooking African American Style", National Heart, Lung, and Blood
// Institute (NHLBI), NIH Publication No. 08-3792 (2008)
// (https://www.nhlbi.nih.gov/resources/heart-healthy-home-cooking-african-american-style).
// NHLBI: "Unless noted otherwise, information posted on the NHLBI website within the nhlbi.nih.gov domain is in
// the public domain." It asks for credit to NHLBI, NIH and HHS. The book's photos and logos are not used.
// Ingredient lists and amounts follow the cookbook, mapped to the Tote & Table catalog. Directions are
// rewritten in our own words and titles changed to avoid clashes, so every recipe is marked modified.
// Calories, protein, carbs, fat, fiber and sodium are the cookbook's per-serving figures; sugar is our estimate.
// Left out: Scrumptious Meat Loaf (the printed amounts are garbled), and Southern Banana Pudding and Tangy Fruit
// Salad (both built on boxed sugar-free pudding mix).

const AD = "adult_18_64", OL = "older_65", TE = "teen_13_17", CH = "child_6_12", PS = "preschool_2_5", TD = "toddler_12_24";
const FAMILY = [PS, CH, TE, AD, OL, "family_friendly"];
const GROWN = [TE, AD, OL];
const URL = "https://www.nhlbi.nih.gov/resources/heart-healthy-home-cooking-african-american-style";
const nhlbi = (title) => ({
  source_id: "nhlbi-heart-healthy-home-cooking", source_url: URL, modified: true, collected_on: "2026-12-16",
  source_author: "National Heart, Lung, and Blood Institute (NHLBI), NIH",
  attribution: `Adapted from "${title}", Heart Healthy Home Cooking African American Style, NHLBI, NIH, HHS.`,
});
const HEART = ["reduced_sodium"];

export const recipes = [
  // ------------------------------------------------------------------ breads and sides
  {
    t: "Light Buttermilk Cornbread", d: "Tender, lightly sweet cornbread squares made with low-fat buttermilk.", ...nhlbi("Good-for-You Cornbread"),
    cat: ["baking_bread", "side"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 10, cook: 25, sv: 10, cost: 0.3, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl", "whisk"], fz: true, kd: 3, occ: ["thanksgiving"], diets: HEART,
    ing: [["cornmeal", "1 cup"], ["flour", "1 cup", "all-purpose"], ["sugar", "1/4 cup"], ["baking powder", "1 tsp"], ["buttermilk", "1 cup", "low-fat (1%)"], ["eggs", "1"], ["margarine", "1/4 cup", "soft tub"], ["vegetable oil", "1 tsp", "for the pan"]],
    steps: ["Heat the oven to 350°F (180°C) and oil an 8-inch square dish.", "Mix the cornmeal, flour, sugar and baking powder.", "Whisk the buttermilk and egg, stir into the dry mix, then beat in the margarine for about 1 minute.", "Bake 20 to 25 minutes, until a toothpick comes out clean. Cool and cut into 10 squares."],
    n: [178, 4, 27, 6, 1, 6, 94],
  },
  {
    t: "Light Homestyle Buttermilk Biscuits", d: "Quick drop-and-cut biscuits made with oil and low-fat buttermilk.", ...nhlbi("Homestyle Biscuits"),
    cat: ["baking_bread", "breakfast", "side"], aud: [TD, ...FAMILY], cu: "american", sk: "easy",
    prep: 15, cook: 12, sv: 15, cost: 0.15, m: ["oven_baked"], eq: ["sheet_pan", "mixing_bowl", "rolling_pin"], fz: true, kd: 2, diets: HEART,
    ing: [["flour", "2 cups", "all-purpose"], ["baking powder", "2 tsp"], ["baking soda", "1/4 tsp"], ["salt", "1/4 tsp"], ["sugar", "2 tbsp"], ["buttermilk", "2/3 cup", "low-fat (1%)"], ["vegetable oil", "3 tbsp plus 1 tsp"]],
    steps: ["Heat the oven to 450°F (230°C).", "Mix the flour, baking powder, baking soda, salt and sugar. Stir in the buttermilk and oil until a soft dough forms.", "Knead 10 to 12 times on a floured surface, roll to 3/4 inch thick and cut 2-inch rounds.", "Bake on an ungreased sheet about 12 minutes, until golden."],
    n: [99, 2, 15, 3, 1, 2, 72],
  },
  {
    t: "Savory Dill Potato Salad", d: "Creamy potato salad with crunchy peppers, celery, egg and dill.", ...nhlbi("Savory Potato Salad"),
    cat: ["salad", "side"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "beginner",
    prep: 20, cook: 30, rest: 60, sv: 10, cost: 0.5, m: ["boiled", "no_cook"], eq: ["stockpot", "mixing_bowl", "knife_board"], ma: true, kd: 3, sea: ["summer"], occ: ["picnic"],
    ing: [["potatoes", "6 medium", "about 2 lb"], ["celery", "2 stalks", "finely chopped"], ["scallions", "2", "finely chopped"], ["red bell pepper", "1/4 cup", "chopped"], ["green bell pepper", "1/4 cup", "chopped"], ["onion", "1 tbsp", "finely chopped"], ["eggs", "1", "hard-boiled, chopped"], ["mayonnaise", "6 tbsp", "light"], ["yellow mustard", "1 tsp"], ["salt", "1/2 tsp"], ["black pepper", "1/4 tsp"], ["dried dill", "1/4 tsp"]],
    steps: ["Halve the potatoes and simmer, covered, 25 to 30 minutes until tender. Drain, cool and dice.", "Add the celery, scallions, peppers, onion and egg.", "Stir the mayonnaise, mustard, salt, pepper and dill together and fold through.", "Chill at least 1 hour. Keep it cold at picnics; don't leave it out more than 2 hours."],
    n: [98, 2, 18, 2, 2, 2, 212],
  },
  {
    t: "Orange-Spiced Candied Yams", d: "Sliced yams baked in orange juice with brown sugar, cinnamon and nutmeg.", ...nhlbi("Candied Yams"),
    cat: ["side", "holiday_seasonal"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 10, cook: 40, sv: 6, cost: 0.6, m: ["boiled", "oven_baked"], eq: ["stockpot", "baking_dish", "grater"], kd: 3, sea: ["autumn", "winter"], occ: ["thanksgiving", "christmas"], diets: HEART,
    ing: [["yams", "3 medium", "or sweet potatoes"], ["brown sugar", "1/4 cup", "packed"], ["flour", "1 tsp"], ["salt", "1/4 tsp"], ["cinnamon", "1/4 tsp"], ["nutmeg", "1/4 tsp"], ["oranges", "1", "for 1/4 tsp grated zest"], ["margarine", "1 tsp", "soft tub"], ["orange juice", "1/2 cup"]],
    steps: ["Heat the oven to 350°F (180°C).", "Boil the halved yams about 20 minutes, until tender but still firm. Peel and slice 1/4 inch thick.", "Mix the brown sugar, flour, salt, cinnamon, nutmeg and orange zest.", "Layer half the yams in a baking dish, sprinkle with half the spiced sugar and dot with half the margarine. Repeat, then pour the orange juice over.", "Bake uncovered 20 minutes."],
    n: [110, 1, 25, 0, 2, 13, 115],
  },
  {
    t: "Smothered Greens with Smoked Turkey", d: "Collards, mustard or turnip greens simmered with smoked turkey, ginger and a little heat.", ...nhlbi("Smothered Greens"),
    cat: ["side", "holiday_seasonal"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 20, cook: 40, sv: 5, cost: 1.4, m: ["stovetop", "one_pot"], eq: ["stockpot", "knife_board"], fz: true, kd: 4, sea: ["winter"], occ: ["thanksgiving"], diets: HEART,
    ing: [["smoked turkey", "4 oz", "skinless breast"], ["habanero peppers", "1 tbsp", "fresh hot pepper, chopped"], ["cayenne", "1/4 tsp"], ["cloves", "1/4 tsp", "ground"], ["garlic", "2 cloves", "crushed"], ["dried thyme", "1/2 tsp"], ["scallions", "1", "chopped"], ["ground ginger", "1 tsp"], ["onion", "1/4 cup", "chopped"], ["collard greens", "2 lb", "or mustard greens, turnip greens or kale"]],
    steps: ["Put 3 cups water in a large pot with everything except the greens and bring to a boil.", "Meanwhile wash the greens well, strip out the stems and tear the leaves into bite-size pieces.", "Add the greens to the pot and simmer 20 to 30 minutes, until tender."],
    n: [80, 9, 9, 2, 4, 1, 378],
  },
  {
    t: "Lima Beans & Spinach with Fennel", d: "Butter-soft limas, sweet fennel and wilted spinach with a splash of vinegar.", ...nhlbi("Limas and Spinach"),
    cat: ["side"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 10, cook: 20, sv: 7, cost: 0.8, m: ["boiled", "stovetop"], eq: ["saucepan", "skillet", "knife_board"], kd: 2, diets: ["flexitarian", "reduced_sodium"],
    ing: [["lima beans", "2 cups", "frozen"], ["vegetable oil", "1 tbsp"], ["fennel", "1 cup", "cut in strips"], ["onion", "1/2 cup", "chopped"], ["low-sodium chicken broth", "1/4 cup"], ["spinach", "4 cups", "leaves, washed"], ["white vinegar", "1 tbsp"], ["black pepper", "1/8 tsp"], ["chives", "1 tbsp", "chopped"]],
    steps: ["Cook the lima beans in unsalted boiling water about 10 minutes and drain.", "Soften the onion and fennel in the oil, then add the beans and broth, cover and cook 2 minutes.", "Stir in the spinach, cover and cook about 2 minutes until wilted.", "Stir in the vinegar and pepper, let it stand 30 seconds and finish with chives."],
    n: [93, 5, 15, 2, 6, 2, 84],
  },
  {
    t: "Summer Squash & Corn Vegetable Stew", d: "Potatoes, carrots, squash and corn in a broth thickened with pureed squash.", ...nhlbi("Vegetable Stew"),
    cat: ["soup_stew", "dinner", "lunch"], aud: [TD, ...FAMILY], cu: "caribbean", sk: "easy",
    prep: 20, cook: 35, rest: 10, sv: 8, cost: 0.9, m: ["stovetop", "one_pot"], eq: ["stockpot", "blender", "knife_board"], fz: true, kd: 3, sea: ["summer"], diets: ["flexitarian", "reduced_sodium"],
    ing: [["vegetable stock", "3 cups", "low-sodium, or water and a low-sodium bouillon cube"], ["potatoes", "2 cups", "cut in strips"], ["carrots", "2 cups", "sliced"], ["yellow squash", "5 cups", "4 cups in 1-inch squares, 1 cup in chunks"], ["canned corn", "15 oz can", "drained, or kernels from 2 ears"], ["dried thyme", "1 tsp"], ["garlic", "2 cloves", "minced"], ["scallions", "1", "chopped"], ["habanero peppers", "1/2 small", "chopped", true], ["onion", "1 cup", "chopped"], ["tomatoes", "1 cup", "diced"]],
    steps: ["Bring the stock to a boil, add the potatoes and carrots and simmer 5 minutes.", "Add everything except the tomatoes and the 1 cup of squash chunks and cook 15 minutes.", "Meanwhile cook the squash chunks in a little of the broth until soft, puree them and stir back into the pot. Cook 10 minutes.", "Add the tomatoes, cook 5 minutes, then let the stew rest 10 minutes before serving."],
    n: [119, 4, 27, 1, 4, 7, 196],
  },
  {
    t: "Classic Onion Macaroni & Cheese", d: "Baked macaroni in a creamy evaporated-milk cheddar sauce with soft onions.", ...nhlbi("Classic Macaroni and Cheese"),
    cat: ["dinner", "side"], aud: [TD, ...FAMILY, "picky_eaters"], cu: "american", sk: "beginner",
    prep: 15, cook: 25, rest: 10, sv: 8, cost: 0.9, m: ["boiled", "stovetop", "oven_baked"], eq: ["stockpot", "saucepan", "baking_dish", "mixing_bowl"], fz: true, kd: 3, occ: ["thanksgiving"], diets: HEART,
    ing: [["macaroni", "2 cups"], ["onion", "2 cups", "chopped"], ["evaporated milk", "2 cups", "fat-free"], ["eggs", "1", "beaten"], ["black pepper", "1/4 tsp"], ["cheddar cheese", "1 1/4 cups", "low-fat, finely shredded"], ["cooking spray"]],
    steps: ["Cook the macaroni in unsalted water and drain.", "Heat the oven to 350°F (180°C) and spray a baking dish.", "Soften the onions in a sprayed saucepan about 3 minutes.", "Mix the macaroni, onions, evaporated milk, egg, pepper and most of the cheese, spread in the dish and top with the rest of the cheese.", "Bake 25 minutes until bubbling. Let it stand 10 minutes before serving."],
    n: [200, 11, 29, 4, 1, 8, 120],
  },
  {
    t: "Autumn Apple Cranberry Salad", d: "Greens with crisp apple, cranberries, walnuts and sunflower seeds.", ...nhlbi("Autumn Salad"),
    cat: ["salad", "side", "holiday_seasonal"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "beginner",
    prep: 10, cook: 0, sv: 6, cost: 1.2, m: ["no_cook"], eq: ["mixing_bowl", "knife_board"], kd: 1, sea: ["autumn"], occ: ["thanksgiving"], diets: ["flexitarian", "reduced_sodium"],
    ing: [["apples", "1 medium", "Granny Smith, thinly sliced"], ["lemon", "1", "juiced, about 2 tbsp"], ["mixed greens", "5 cups"], ["dried cranberries", "1/2 cup"], ["walnuts", "1/4 cup", "chopped"], ["sunflower seeds", "1/4 cup", "unsalted"], ["balsamic vinaigrette", "1/3 cup", "low-fat, or a raspberry vinaigrette"]],
    steps: ["Toss the apple slices in the lemon juice so they stay pale.", "Combine the greens, cranberries, apple, walnuts and sunflower seeds.", "Toss with the vinaigrette just before serving."],
    n: [138, 3, 19, 7, 3, 12, 41],
  },
  {
    t: "Garlic & Herb Simmered Green Beans", d: "Fresh green beans slowly cooked with onion, garlic, basil and oregano.", ...nhlbi("Flavorful Green Beans"),
    cat: ["side", "holiday_seasonal"], aud: [TD, ...FAMILY], cu: "american", sk: "beginner",
    prep: 15, cook: 30, sv: 7, cost: 0.7, m: ["stovetop"], eq: ["saucepan", "skillet", "knife_board"], kd: 3, occ: ["thanksgiving"], diets: ["flexitarian", "reduced_sodium"],
    ing: [["green beans", "2 lb", "trimmed"], ["onion", "1/3 cup", "chopped"], ["garlic", "4 cloves", "chopped"], ["cooking spray"], ["black pepper", "1/2 tsp"], ["dried basil", "1/2 tsp"], ["dried oregano", "1/2 tsp"]],
    steps: ["Snap the beans, add 1/2 cup cold water and cook over medium heat 10 minutes.", "Meanwhile soften the onion and garlic in a sprayed skillet about 5 minutes.", "Add them to the beans with the pepper and cook about 20 minutes more, stirring now and then, until tender but not soft.", "Stir in the basil and oregano."],
    n: [40, 2, 9, 0, 4, 4, 12],
  },
  {
    t: "Caribbean Black Bean & Brown Rice Casserole", d: "Stewed tomatoes, black beans and quick brown rice cooked in one pot.", ...nhlbi("Caribbean Casserole"),
    cat: ["dinner", "side"], aud: [TD, ...FAMILY], cu: "caribbean", sk: "beginner",
    prep: 10, cook: 20, sv: 10, cost: 0.6, m: ["stovetop", "one_pot"], eq: ["saucepan", "knife_board"], fz: true, kd: 4, diets: ["flexitarian", "reduced_sodium"],
    ing: [["onion", "1 medium", "chopped"], ["green bell pepper", "1/2", "diced"], ["canola oil", "1 tbsp"], ["canned tomatoes", "14 1/2 oz can", "stewed"], ["black beans", "16 oz can", "with liquid"], ["dried oregano", "1 tsp"], ["garlic powder", "1/2 tsp"], ["brown rice", "1 1/2 cups", "instant, uncooked"]],
    steps: ["Cook the onion and pepper in the oil until tender but not browned.", "Add the tomatoes, beans with their liquid, oregano and garlic powder and bring to a boil.", "Stir in the rice, cover and simmer 5 minutes. Take off the heat and let stand 5 minutes before serving."],
    n: [185, 7, 37, 1, 7, 4, 297],
  },
  {
    t: "Spicy Stewed Okra & Tomatoes", d: "Okra simmered with tomatoes and a whole chile for gentle heat.", ...nhlbi("Spicy Okra"),
    cat: ["side"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "beginner",
    prep: 5, cook: 20, sv: 10, cost: 0.5, m: ["stovetop"], eq: ["skillet", "knife_board"], kd: 3, sea: ["summer"], diets: ["flexitarian"],
    ing: [["okra", "20 oz", "frozen, cut"], ["vegetable oil", "1 tbsp"], ["onion", "1 medium", "chopped"], ["canned tomatoes", "14 1/2 oz can", "diced, with juice"], ["jalapeno", "1", "or habanero, pierced 3 times with a knife"], ["salt", "1/2 tsp"], ["black pepper", "1/4 tsp"]],
    steps: ["Rinse the okra under hot water to thaw and drain.", "Cook the onion in the oil in a 10-inch skillet over medium-high heat for 3 minutes.", "Add the tomatoes with their juice and the whole pierced chile, bring to a boil and cook 8 minutes, stirring.", "Add the okra and cook about 5 minutes until tender. Season and remove the chile before serving."],
    n: [99, 4, 15, 4, 5, 5, 133],
  },
  // ------------------------------------------------------------------ mains
  {
    t: "Crispy Cornflake Oven-Fried Chicken", d: "Skinless chicken in a peppery, gingery cornflake crust, baked not fried.", ...nhlbi("Crispy Oven-Fried Chicken"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 15, cook: 80, rest: 60, sv: 10, cost: 1.3, m: ["oven_baked"], eq: ["sheet_pan", "mixing_bowl"], kd: 3, occ: ["picnic"], diets: HEART,
    ing: [["skim milk", "1/2 cup", "or buttermilk"], ["poultry seasoning", "1/2 tsp"], ["corn flakes", "1 cup", "crushed"], ["onion powder", "1 1/2 tbsp"], ["garlic powder", "1 1/2 tbsp"], ["black pepper", "2 tsp"], ["chili flakes", "2 tsp"], ["ground ginger", "1 tsp"], ["chicken breast", "4", "skinless, bone-in"], ["chicken drumsticks", "4", "skinless"], ["paprika", "a few dashes"], ["vegetable oil", "1 tsp", "for the pan"]],
    steps: ["Stir the poultry seasoning into the milk. Mix the cornflakes with the onion powder, garlic powder, pepper, chili flakes and ginger in a bag.", "Dip each piece of chicken in the milk, shake it in the crumbs and refrigerate 1 hour.", "Heat the oven to 350°F (180°C). Space the chicken on an oiled pan, sprinkle with paprika and cover with foil.", "Bake 40 minutes, uncover and bake 30 to 40 minutes more, until 165°F (74°C) and the meat pulls from the bone. Don't turn the pieces."],
    n: [117, 17, 6, 3, 1, 1, 67],
  },
  {
    t: "Crispy Oven-Fried Fish Fillets", d: "Lemony white fish in a garlicky cornflake crust, baked hot and fast.", ...nhlbi("Mouth-Watering Oven-Fried Fish"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 15, cook: 20, sv: 6, cost: 2.6, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl"], kd: 2,
    ing: [["cod", "2 lb", "or other white fish fillets"], ["lemon", "2", "1 tbsp juice, plus wedges to serve"], ["buttermilk", "1/4 cup", "fat-free or 1%"], ["hot sauce", "2 drops"], ["garlic", "1 tsp", "minced"], ["white pepper", "1/4 tsp"], ["salt", "1/4 tsp"], ["onion powder", "1/4 tsp"], ["corn flakes", "1/2 cup", "crushed, or breadcrumbs"], ["vegetable oil", "1 tbsp"]],
    steps: ["Heat the oven to 475°F (245°C).", "Wipe the fish with lemon juice and pat dry.", "Mix the buttermilk, hot sauce and garlic. Mix the pepper, salt and onion powder into the crumbs.", "Dip the fillets in the buttermilk, then the crumbs, and lay them in an oiled shallow dish.", "Bake 20 minutes on the middle rack without turning, until the fish flakes. Cut into 6 portions and serve with lemon wedges."],
    n: [183, 30, 10, 2, 1, 1, 325],
  },
  {
    t: "Caribbean Curried Chicken & Potatoes", d: "Chicken marinated in curry, garlic, ginger and hot pepper, braised with potato and onion.", ...nhlbi("Finger-Licking Curried Chicken"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "caribbean", sk: "easy",
    prep: 15, cook: 75, rest: 120, sv: 10, cost: 1.4, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "mixing_bowl", "grater", "knife_board"], fz: true, kd: 3,
    ing: [["curry powder", "1 1/2 tsp"], ["dried thyme", "1 tsp"], ["scallions", "1", "chopped"], ["habanero peppers", "1 tbsp", "fresh hot pepper, chopped"], ["black pepper", "1 tsp"], ["garlic", "8 cloves", "crushed"], ["ginger", "1 tbsp", "grated"], ["salt", "3/4 tsp"], ["chicken breast", "4", "skinless, bone-in"], ["chicken drumsticks", "4", "skinless"], ["olive oil", "1 tbsp"], ["potatoes", "1 medium", "diced"], ["onion", "1 large", "chopped"]],
    steps: ["Pat the chicken dry, rub it all over with the curry powder, thyme, scallion, hot pepper, black pepper, garlic, ginger and salt, and refrigerate at least 2 hours.", "Brown the chicken in the hot oil over medium heat. Add 1 cup water, cover and cook 30 minutes.", "Add the potato and cook 30 minutes more.", "Add the onion and cook 15 minutes, until the chicken is tender and 165°F (74°C)."],
    n: [134, 17, 7, 4, 1, 1, 279],
  },
  {
    t: "Poached Salmon with Spicy Tomato Relish", d: "Salmon gently poached in lemon and bay broth, topped with a fresh tomato relish.", ...nhlbi("Poached Salmon"),
    cat: ["dinner", "special_occasion"], aud: GROWN, cu: "american", sk: "easy",
    prep: 15, cook: 20, sv: 4, cost: 4.2, m: ["stovetop"], eq: ["skillet", "mixing_bowl", "knife_board"], kd: 2, occ: ["date_night"], diets: ["mediterranean", "reduced_sodium"],
    ing: [["tomatoes", "2 medium", "chopped"], ["onion", "2 tbsp", "finely chopped, plus 1 small sliced onion for poaching"], ["parsley", "2 tbsp", "chopped, plus 3 sprigs"], ["chili flakes", "1 tsp", "or to taste"], ["red wine vinegar", "1/4 cup"], ["olive oil", "2 tbsp"], ["black pepper", "to taste"], ["salmon", "4 steaks", "5 oz each"], ["black peppercorns", "4"], ["lemon", "1", "thickly sliced"], ["bay leaves", "2"]],
    steps: ["Mix the tomatoes, chopped onion, chopped parsley, chili flakes, vinegar, oil and pepper and set the relish aside.", "In a wide pan bring 3 cups water to a boil with the peppercorns, lemon slices, parsley sprigs, sliced onion and bay leaves. Lower to a bare simmer, cover and let it steep 5 minutes.", "Slide in the salmon so it is covered by liquid and cook uncovered 10 to 12 minutes, until it flakes. Keep it below a boil.", "Lift out the salmon and serve each piece with a quarter of the relish."],
    n: [246, 31, 7, 10, 2, 3, 94],
  },
  {
    t: "Oven-Baked Jerk Chicken", d: "Chicken marinated in allspice, thyme, hot pepper and onion, then roasted.", ...nhlbi("Jamaican Jerk Chicken"),
    cat: ["dinner"], aud: [TE, AD, OL], cu: "caribbean", sk: "easy",
    prep: 15, cook: 80, rest: 360, sv: 10, cost: 1.3, m: ["oven_baked"], eq: ["sheet_pan", "blender", "mixing_bowl"], kd: 3, occ: ["picnic"],
    ing: [["cinnamon", "1/2 tsp"], ["allspice", "1 1/2 tsp"], ["black pepper", "1 1/2 tsp"], ["habanero peppers", "1 tbsp", "fresh hot pepper, chopped"], ["chili flakes", "1 tsp"], ["dried oregano", "2 tsp"], ["dried thyme", "2 tsp"], ["salt", "1/2 tsp"], ["garlic", "6 cloves", "finely chopped"], ["onion", "1 cup", "pureed or finely chopped"], ["white vinegar", "1/4 cup"], ["brown sugar", "3 tbsp"], ["chicken breast", "4", "skinless, bone-in"], ["chicken drumsticks", "4", "skinless"]],
    steps: ["Mix everything except the chicken into a paste and rub it all over the pieces. Refrigerate at least 6 hours.", "Heat the oven to 350°F (180°C). Space the chicken on a greased or nonstick pan and cover with foil.", "Bake 40 minutes, uncover and bake 30 to 40 minutes more, until 165°F (74°C) and the meat pulls from the bone."],
    n: [113, 16, 6, 3, 1, 4, 161],
  },
  {
    t: "Crumb-Coated Baked Pork Chops", d: "Lean chops soaked in milk and baked in a spicy paprika cornflake crust.", ...nhlbi("Baked Pork Chops"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 15, cook: 35, sv: 6, cost: 2.2, m: ["oven_baked"], eq: ["baking_dish", "mixing_bowl", "whisk"], kd: 2,
    ing: [["pork chops", "6", "lean center-cut, 1/2 inch thick"], ["egg whites", "1"], ["evaporated milk", "1 cup", "fat-free"], ["corn flakes", "3/4 cup", "crushed"], ["breadcrumbs", "1/4 cup", "fine, dry"], ["paprika", "4 tsp"], ["dried oregano", "2 tsp"], ["chili powder", "3/4 tsp"], ["garlic powder", "2 tsp"], ["black pepper", "2 tsp"], ["cayenne", "1/8 tsp"], ["ground mustard", "1/8 tsp"], ["salt", "1 tsp", "the cookbook uses 2 tsp; we halved it"], ["cooking spray"]],
    steps: ["Heat the oven to 375°F (190°C) and trim the fat from the chops.", "Beat the egg white with the evaporated milk and soak the chops 5 minutes, turning once.", "Mix the crumbs, spices and salt. Spray a 13x9-inch pan.", "Coat each chop in the crumbs and lay it in the pan. Bake 20 minutes, turn, and bake about 15 minutes more, until 145°F (63°C)."],
    n: [216, 25, 10, 10, 1, 4, 346],
  },
  {
    t: "Turkey Kielbasa & Chicken Brown Rice Jambalaya", d: "Smoky turkey sausage, chicken and the holy trinity simmered with brown rice.", ...nhlbi("Jumpin' Jambalaya"),
    cat: ["dinner", "batch_freezer"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 20, cook: 65, sv: 9, cost: 1.9, m: ["stovetop", "one_pot"], eq: ["dutch_oven", "knife_board"], fz: true, kd: 4, occ: ["game_day"],
    ing: [["kielbasa", "14 oz", "low-fat turkey"], ["chicken breast", "1 lb", "cut in 1-inch chunks"], ["cooking spray"], ["celery", "1 stalk", "chopped"], ["onion", "2 small", "chopped"], ["garlic", "4 cloves", "chopped"], ["scallions", "1 small bunch", "chopped"], ["green bell pepper", "1", "chopped"], ["canned tomatoes", "14 1/2 oz can", "diced, no salt added"], ["brown rice", "1 1/2 cups", "uncooked"], ["low-sodium chicken broth", "4 cups", "or water and 2 low-sodium bouillon cubes"], ["bay leaves", "1"], ["cayenne", "1 1/2 tsp"], ["parsley", "3 tbsp", "chopped"]],
    steps: ["Cut the kielbasa into 1-inch chunks. Brown it with the chicken in a sprayed pot, then lift both out.", "Cook the celery, onion, garlic, scallions and pepper in the same pot for 10 minutes.", "Return the meat and add the tomatoes, rice, broth, bay leaf and cayenne. Bring to a boil.", "Cover and simmer about 50 minutes, until the rice is tender and the liquid absorbed. Remove the bay leaf and stir in the parsley."],
    n: [250, 22, 31, 4, 5, 3, 531],
  },
  {
    t: "Spicy Southern Barbecued Chicken", d: "Chicken brushed with a homemade tomato, molasses and cayenne sauce, broiled then baked.", ...nhlbi("Spicy Southern Barbecued Chicken"),
    cat: ["dinner"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "easy",
    prep: 15, cook: 65, rest: 60, sv: 6, cost: 1.6, m: ["oven_baked", "stovetop"], eq: ["saucepan", "sheet_pan", "grater"], kd: 3, sea: ["summer"], occ: ["picnic", "game_day"], diets: HEART,
    ing: [["tomato paste", "5 tbsp"], ["ketchup", "1 tsp"], ["honey", "2 tsp"], ["molasses", "1 tsp"], ["worcestershire sauce", "1 tsp"], ["white vinegar", "4 tsp"], ["cayenne", "3/4 tsp"], ["black pepper", "1/8 tsp"], ["onion powder", "1/4 tsp"], ["garlic", "2 cloves", "minced"], ["ginger", "1/8 tsp", "grated"], ["chicken drumsticks", "1 1/2 lb", "skinless, mixed with breasts"]],
    steps: ["Simmer all the sauce ingredients for 15 minutes.", "Pat the chicken dry, brush with half the sauce, cover and refrigerate 1 hour.", "Broil on a foil-lined sheet about 10 minutes a side.", "Heat the oven to 350°F (180°C). Brush the chicken with the rest of the sauce, cover with foil and bake 30 minutes, until 165°F (74°C)."],
    n: [176, 27, 7, 4, 1, 5, 199],
  },
  // ------------------------------------------------------------------ desserts and drinks
  {
    t: "1-2-3 Peach Cobbler", d: "Spiced peaches under a quick cake-like topping with nutmeg and brown sugar.", ...nhlbi("1-2-3 Peach Cobbler"),
    cat: ["dessert"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "beginner",
    prep: 15, cook: 30, sv: 8, cost: 0.9, m: ["stovetop", "oven_baked"], eq: ["saucepan", "baking_dish", "mixing_bowl"], kd: 3, sea: ["summer"],
    ing: [["cinnamon", "1/2 tsp"], ["vanilla extract", "1 tbsp"], ["cornstarch", "2 tbsp"], ["orange juice", "1 1/4 cups", "or peach nectar with a little pineapple juice"], ["canned peaches", "2 cans", "16 oz each, drained, or 1 3/4 lb fresh sliced"], ["margarine", "1 tbsp", "soft tub, melted"], ["pancake mix", "1 cup"], ["flour", "2/3 cup", "all-purpose"], ["sugar", "1/2 cup"], ["evaporated milk", "2/3 cup", "fat-free"], ["nutmeg", "1/2 tsp"], ["brown sugar", "1 tbsp"], ["cooking spray"]],
    steps: ["Heat the oven to 400°F (200°C).", "Cook the cinnamon, vanilla, cornstarch and juice over medium heat, stirring, until thick. Add the peaches and simmer 5 to 10 minutes.", "Pour the fruit into a sprayed 8-inch square dish.", "Mix the pancake mix, flour, sugar, melted margarine and evaporated milk and spoon it over the peaches.", "Sprinkle with nutmeg and brown sugar and bake 15 to 20 minutes, until golden."],
    n: [271, 4, 54, 4, 2, 32, 263],
  },
  {
    t: "Lighter Southern Sweet Potato Pie", d: "Spiced sweet potato custard in a simple oil-based crust.", ...nhlbi("Mock-Southern Sweet Potato Pie"),
    cat: ["dessert", "holiday_seasonal"], aud: [CH, ...GROWN, "family_friendly"], cu: "american", sk: "intermediate",
    prep: 30, cook: 60, rest: 60, sv: 16, cost: 0.5, m: ["oven_baked"], eq: ["mixing_bowl", "rolling_pin", "whisk"], ma: true, kd: 3, sea: ["autumn", "winter"], occ: ["thanksgiving", "christmas"], diets: HEART,
    ing: [["flour", "1 1/4 cups", "for the crust"], ["sugar", "1/4 cup plus 1/4 tsp", "divided"], ["skim milk", "1/3 cup"], ["vegetable oil", "2 tbsp"], ["brown sugar", "1/4 cup"], ["salt", "1/2 tsp"], ["nutmeg", "1/4 tsp"], ["eggs", "3 large", "beaten"], ["evaporated milk", "1/4 cup", "fat-free"], ["vanilla extract", "1 tsp"], ["sweet potato", "3 cups", "cooked, mashed"]],
    steps: ["Heat the oven to 350°F (180°C).", "For the crust, mix the flour and 1/4 teaspoon sugar, add the milk and oil and stir into a ball. Roll between two sheets of wax paper and turn it into a 9-inch pie plate.", "For the filling, mix the remaining sugar, brown sugar, salt, nutmeg, eggs, evaporated milk, vanilla and sweet potato until smooth.", "Pour into the crust and bake about 60 minutes, until set and golden. Cool before cutting into 16 thin slices."],
    n: [147, 4, 27, 3, 2, 14, 98],
  },
  {
    t: "Strawberry Pineapple Summer Smoothie", d: "Yogurt blended with strawberries, pineapple and banana.", ...nhlbi("Summer Breeze Smoothie"),
    cat: ["drink", "breakfast", "snack"], aud: [TD, ...FAMILY, "picky_eaters"], cu: "american", sk: "beginner",
    prep: 5, cook: 0, sv: 3, cost: 0.9, m: ["no_cook"], eq: ["blender"], kd: 1, sea: ["summer"], diets: HEART,
    ing: [["plain yogurt", "1 cup", "nonfat"], ["strawberries", "6 medium"], ["canned pineapple", "1 cup", "crushed, in juice"], ["bananas", "1 medium"], ["vanilla extract", "1 tsp"]],
    steps: ["Blend everything with 4 ice cubes until smooth.", "Serve right away in chilled glasses."],
    n: [121, 6, 24, 0, 2, 19, 64],
  },
];
