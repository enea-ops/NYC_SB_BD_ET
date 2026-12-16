// Batch 3 (December 2026): a much bigger everyday catalog so most things people buy are already known,
// with a store aisle (for the in-store route) and a storage guide (see storage.mjs) on every item.
// Items not in the catalog can still be typed freely; they are saved as household items (see migration 0019).
//
// Each group: category, aisle, storage guide, shelf life in days, perishable, rows.
// A row is a name, or [name, attrs, overrides]. attrs use the same keys as ingredients.mjs:
//   a: animal product, c: contains[], m: may contain[], sugar, alcohol, inf: infant minimum months, note
// overrides: { guide, shelf, per, aisle }
// Allergen slugs: peanut tree_nut milk egg soy wheat fish shellfish sesame gluten

const SALT = "Salty: no added salt before 12 months, keep it low for toddlers.";
const SUGAR = "Sweetened: no added sugar before 2 years.";
const NUT = "Whole or chopped nuts and seeds are a choking hazard under 4 years.";
const CHOKE = "A choking risk for young children: cut small or mash.";
const DRIED = "Sticky dried fruit is a choking risk; chop finely or soak and blend.";
const CURED = "Processed and very salty. During pregnancy, heat until steaming.";
const RAW_FISH = "Cook fully for children and during pregnancy.";
const HIGH_MERCURY = "Choose low-mercury fish for children and during pregnancy.";

const DAIRY = { a: "dairy", c: ["milk"] };
const SALTY_CHEESE = { a: "dairy", c: ["milk"], inf: 12, note: "Salty cheese: wait until 12 months." };
const SOFT_UNPAST = { a: "dairy", c: ["milk"], note: "Buy pasteurized versions for babies and during pregnancy." };
const WHEAT = { c: ["wheat"] };
const BREAD = { c: ["wheat"], m: ["milk", "egg", "soy", "sesame"] };
const FISH = { a: "fish", c: ["fish"] };
const SHELL = { a: "shellfish", c: ["shellfish"], note: "Shellfish is a common allergen; introduce on its own and cook fully." };

const g = (category, aisle, guide, shelf, per, rows) =>
  rows.map((r) => {
    const [name, attrs = {}, o = {}] = Array.isArray(r) ? r : [r];
    return { name, category, aisle: o.aisle ?? aisle, guide: o.guide ?? guide, shelf: o.shelf ?? shelf, per: o.per ?? per, attrs };
  });

export const ingredients = [
  // ================= PRODUCE =================
  ...g("produce", "produce", "leafy_greens", 5, true, [
    "arugula", "romaine lettuce", "iceberg lettuce", "mixed greens", "baby kale", "spring mix",
    ["collard greens", {}, { shelf: 7 }], ["mustard greens", {}, { shelf: 5 }], "watercress", "endive", "radicchio",
    "escarole", "dandelion greens", "beet greens", ["broccoli rabe", {}, { guide: "crucifers" }],
    ["coleslaw mix", {}, { guide: "cabbage", shelf: 7 }], ["napa cabbage", {}, { guide: "cabbage", shelf: 10 }],
    ["savoy cabbage", {}, { guide: "cabbage", shelf: 14 }], ["bok choy, baby", {}, { shelf: 4 }],
    ["gai lan", {}, { guide: "crucifers" }], ["yu choy", {}, { guide: "crucifers" }],
  ]),
  ...g("produce", "produce", "tender_herbs", 7, true, [
    "fresh oregano", "tarragon", "thai basil", "curry leaves", "chervil", "lovage", "shiso", "culantro",
    ["fresh thyme", {}, { guide: "hardy_herbs", shelf: 10 }], ["marjoram", {}, { guide: "hardy_herbs", shelf: 10 }],
    ["makrut lime leaves", {}, { guide: "fresh_roots_spice", shelf: 14 }],
    ["lemongrass", {}, { guide: "fresh_roots_spice", shelf: 14 }], ["galangal", {}, { guide: "fresh_roots_spice", shelf: 21 }],
    ["fresh turmeric", {}, { guide: "fresh_roots_spice", shelf: 21 }], ["horseradish root", {}, { guide: "root_veg", shelf: 21 }],
  ]),
  ...g("produce", "produce", "root_veg", 21, true, [
    "parsnips", "turnips", "rutabaga", "celery root", "kohlrabi", "daikon", "jicama", "golden beets", "baby carrots",
    "rainbow carrots", "burdock root", ["lotus root", {}, { shelf: 10 }],
  ]),
  ...g("produce", "produce", "onions_garlic", 45, false, [
    "yellow onion", "white onion", "sweet onion", "shallots", "pearl onions", ["garlic scapes", {}, { guide: "scallions", shelf: 14, per: true }],
    ["ramps", {}, { guide: "scallions", shelf: 5, per: true }], ["spring onions", {}, { guide: "scallions", shelf: 7, per: true }],
  ]),
  ...g("produce", "produce", "potatoes", 30, false, [
    "russet potatoes", "yukon gold potatoes", "red potatoes", "fingerling potatoes", "baby potatoes", "purple sweet potato",
    "japanese sweet potato", "yams",
  ]),
  ...g("produce", "produce", "winter_squash", 60, false, [
    "acorn squash", "spaghetti squash", "delicata squash", "kabocha squash", "pumpkin", "calabaza",
  ]),
  ...g("produce", "produce", "summer_veg", 6, true, [
    "yellow squash", "red bell pepper", "green bell pepper", "mini sweet peppers", "poblano peppers", "serrano peppers",
    "habanero peppers", "scotch bonnet peppers", "thai chilies", "anaheim peppers", "fresno chilies", "shishito peppers",
    "english cucumber", "persian cucumbers", "japanese eggplant", "okra", "snap peas", "snow peas", "long beans",
    "chayote", "bitter melon", "tomatillos", "fava beans, fresh", "cactus paddles",
  ]),
  ...g("produce", "produce", "tomatoes", 5, true, [
    "cherry tomatoes", "grape tomatoes", "roma tomatoes", "heirloom tomatoes", "beefsteak tomatoes",
  ]),
  ...g("produce", "produce", "crucifers", 5, true, [
    "broccolini", "romanesco", "broccoli slaw", "cauliflower rice",
    ["artichokes", {}, { guide: "summer_veg", shelf: 7 }], ["fennel", {}, { guide: "celery", shelf: 10 }],
  ]),
  ...g("produce", "produce", "mushrooms", 5, true, [
    "cremini mushrooms", "portobello mushrooms", "shiitake mushrooms", "oyster mushrooms", "enoki mushrooms",
    "maitake mushrooms", "king oyster mushrooms", "white button mushrooms",
  ]),
  ...g("produce", "produce", "corn_peas", 2, true, ["corn on the cob", "fresh peas", "edamame in pods"]),
  ...g("produce", "produce", "sprouts", 3, true, ["bean sprouts", "alfalfa sprouts", "microgreens", "pea shoots"]),
  ...g("produce", "produce", "hot_climate_produce", 7, true, [
    "yuca", "taro", "malanga", "breadfruit", "green bananas", "sweet plantains",
  ]),

  // ================= FRUIT =================
  ...g("fruit", "produce", "berries", 3, true, [
    "raspberries", "blackberries", "gooseberries", "currants", "mulberries",
  ]),
  ...g("fruit", "produce", "grapes_cherries", 7, true, [
    "cherries", "red grapes", "green grapes", "cotton candy grapes",
  ]),
  ...g("fruit", "produce", "ripen_then_chill", 5, true, [
    "plums", "nectarines", "apricots", "papaya", "guava", "passion fruit", "dragon fruit", "persimmons",
    "asian pears", "figs", "lychee", "rambutan", "longan", "star fruit", "soursop", "jackfruit", "cherimoya",
    "feijoa", "quince", "rhubarb", "bosc pears", "ataulfo mangoes",
  ]),
  ...g("fruit", "produce", "apples", 30, true, [
    "granny smith apples", "honeycrisp apples", "gala apples", "fuji apples", "pink lady apples",
  ]),
  ...g("fruit", "produce", "citrus", 21, true, [
    "clementines", "mandarins", "grapefruit", "tangerines", "blood oranges", "navel oranges", "meyer lemons",
    "key limes", "kumquats", "yuzu", "pomelo",
  ]),
  ...g("fruit", "produce", "melons", 7, true, ["cantaloupe", "honeydew", "mini watermelon", "pomegranate", "coconut, whole"]),
  ...g("fruit", "produce", "bananas", 5, true, ["baby bananas", "red bananas"]),

  // ================= DAIRY & EGGS =================
  ...g("dairy", "dairy", "milk", 7, true, [
    ["whole milk", DAIRY], ["2% milk", DAIRY], ["skim milk", DAIRY], ["lactose-free milk", DAIRY],
    ["goat milk", DAIRY], ["chocolate milk", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }],
    ["eggnog", { a: "dairy", c: ["milk", "egg"], sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("dairy", "dairy", "cream", 10, true, [
    ["half and half", DAIRY], ["whipping cream", DAIRY], ["creme fraiche", DAIRY], ["mexican crema", DAIRY],
    ["whipped cream", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }],
    ["coffee creamer", { ...DAIRY, sugar: true, m: ["soy"], inf: 24, note: SUGAR }],
  ]),
  ...g("dairy", "dairy", "cultured_dairy", 14, true, [
    ["kefir", DAIRY], ["skyr", DAIRY], ["vanilla yogurt", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }],
    ["labneh", DAIRY], ["whole milk yogurt", DAIRY], ["dairy-free yogurt", { m: ["tree_nut", "soy"] }],
  ]),
  ...g("dairy", "cheese", "hard_cheese", 28, true, [
    ["gouda", DAIRY], ["swiss cheese", DAIRY], ["gruyere", DAIRY], ["monterey jack", DAIRY], ["pepper jack", DAIRY],
    ["provolone", DAIRY], ["colby jack", DAIRY], ["pecorino romano", SALTY_CHEESE], ["manchego", DAIRY],
    ["asiago", DAIRY], ["emmental", DAIRY], ["havarti", DAIRY], ["muenster", DAIRY], ["fontina", DAIRY],
    ["american cheese", { ...DAIRY, inf: 12, note: "Processed and salty." }],
    ["shredded mexican cheese", DAIRY], ["shredded mozzarella", DAIRY], ["string cheese", DAIRY],
    ["cotija", SALTY_CHEESE], ["halloumi", SALTY_CHEESE], ["blue cheese", SOFT_UNPAST],
    ["vegan cheese", { m: ["tree_nut", "soy"] }],
  ]),
  ...g("dairy", "cheese", "soft_cheese", 7, true, [
    ["goat cheese", SOFT_UNPAST], ["brie", SOFT_UNPAST], ["camembert", SOFT_UNPAST], ["burrata", DAIRY],
    ["mascarpone", DAIRY], ["queso fresco", SOFT_UNPAST], ["queso blanco", SOFT_UNPAST], ["fresh mozzarella", DAIRY],
    ["boursin", DAIRY], ["neufchatel", DAIRY], ["farmer cheese", DAIRY],
  ]),
  ...g("dairy", "dairy", "butter", 60, true, [
    ["unsalted butter", DAIRY], ["salted butter", { ...DAIRY, inf: 12, note: SALT }], ["ghee", DAIRY],
    ["vegan butter", { m: ["soy", "tree_nut"] }], ["margarine", { m: ["milk", "soy"] }],
  ]),
  ...g("dairy", "dairy", "eggs", 28, true, [
    ["egg whites", { a: "egg", c: ["egg"] }], ["brown eggs", { a: "egg", c: ["egg"] }], ["duck eggs", { a: "egg", c: ["egg"] }],
    ["quail eggs", { a: "egg", c: ["egg"] }], ["hard-boiled eggs", { a: "egg", c: ["egg"] }, { shelf: 7 }],
    ["liquid egg substitute", { a: "egg", c: ["egg"] }, { shelf: 7 }],
  ]),
  ...g("dairy", "dairy", "plant_milk", 10, true, [
    "oat milk", ["almond milk", { c: ["tree_nut"] }], ["soy milk", { c: ["soy"] }], "coconut milk beverage",
    ["cashew milk", { c: ["tree_nut"] }], "rice milk", ["pea milk", {}],
  ]),
  ...g("dairy", "drinks", "juice", 7, true, [
    ["cranberry juice", { sugar: true, inf: 12, note: "Juice is not recommended before 12 months." }],
    ["grapefruit juice", { inf: 12, note: "Juice is not recommended before 12 months." }],
    ["lemonade", { sugar: true, inf: 24, note: SUGAR }],
    ["green juice", { inf: 12, note: "Juice is not recommended before 12 months." }],
  ]),

  // ================= MEAT =================
  ...g("meat", "meat", "raw_poultry", 2, true, [
    ["chicken wings", { a: "poultry" }], ["chicken drumsticks", { a: "poultry" }], ["chicken tenders", { a: "poultry" }],
    ["bone-in chicken thighs", { a: "poultry" }], ["chicken legs", { a: "poultry" }], ["chicken livers", { a: "poultry" }],
    ["turkey breast", { a: "poultry" }], ["whole turkey", { a: "poultry" }], ["turkey legs", { a: "poultry" }],
    ["duck breast", { a: "poultry" }], ["cornish hens", { a: "poultry" }],
  ]),
  ...g("meat", "meat", "ground_meat", 2, true, [
    ["ground chicken", { a: "poultry" }], ["ground bison", { a: "meat" }], ["ground veal", { a: "meat" }],
    ["lean ground beef", { a: "meat" }], ["meatloaf mix", { a: "meat" }],
  ]),
  ...g("meat", "meat", "whole_cuts", 4, true, [
    ["ribeye steak", { a: "meat" }], ["sirloin steak", { a: "meat" }], ["flank steak", { a: "meat" }],
    ["skirt steak", { a: "meat" }], ["new york strip", { a: "meat" }], ["filet mignon", { a: "meat" }],
    ["beef short ribs", { a: "meat" }], ["beef brisket", { a: "meat" }], ["stew beef", { a: "meat" }],
    ["chuck roast", { a: "meat" }], ["top round roast", { a: "meat" }], ["beef shank", { a: "meat" }],
    ["oxtail", { a: "meat" }], ["flap meat", { a: "meat" }], ["beef for stir-fry", { a: "meat" }],
    ["lamb chops", { a: "meat" }], ["leg of lamb", { a: "meat" }], ["lamb shoulder", { a: "meat" }],
    ["goat meat", { a: "meat" }], ["veal cutlets", { a: "meat" }],
    ["pork ribs", { a: "pork" }], ["baby back ribs", { a: "pork" }], ["pork belly", { a: "pork" }],
    ["pork loin", { a: "pork" }], ["pork cutlets", { a: "pork" }], ["ham hock", { a: "pork", inf: 12, note: SALT }],
    ["rabbit", { a: "meat" }],
  ]),
  ...g("meat", "meat", "cured_meat", 7, true, [
    ["italian sausage", { a: "pork", inf: 12, note: SALT }, { shelf: 2 }],
    ["chicken sausage", { a: "poultry", inf: 12, note: SALT }],
    ["breakfast sausage", { a: "pork", inf: 12, note: SALT }, { shelf: 2 }],
    ["chorizo", { a: "pork", inf: 12, note: SALT }], ["andouille sausage", { a: "pork", inf: 12, note: SALT }],
    ["kielbasa", { a: "pork", inf: 12, note: SALT }], ["bratwurst", { a: "pork", inf: 12, note: SALT }],
    ["hot dogs", { a: "meat", inf: 48, note: "Hot dogs are a top choking hazard: cut lengthwise into thin strips for under 4s. Processed and salty." }],
    ["turkey bacon", { a: "poultry", inf: 12, note: SALT }], ["pancetta", { a: "pork", inf: 12, note: CURED }],
    ["canadian bacon", { a: "pork", inf: 12, note: CURED }], ["corned beef", { a: "meat", inf: 12, note: CURED }],
    ["linguica", { a: "pork", inf: 12, note: SALT }], ["merguez", { a: "meat", inf: 12, note: SALT }],
  ]),

  // ================= DELI =================
  ...g("deli", "deli", "deli_meat", 5, true, [
    ["deli turkey", { a: "poultry", inf: 12, note: CURED }], ["roast beef", { a: "meat", inf: 12, note: CURED }],
    ["prosciutto", { a: "pork", inf: 12, note: CURED }], ["salami", { a: "pork", inf: 12, note: CURED }, { shelf: 21 }],
    ["pepperoni", { a: "pork", inf: 12, note: CURED }, { shelf: 21 }], ["mortadella", { a: "pork", inf: 12, note: CURED }],
    ["pastrami", { a: "meat", inf: 12, note: CURED }], ["deli chicken", { a: "poultry", inf: 12, note: CURED }],
    ["rotisserie chicken", { a: "poultry", inf: 12, note: "Usually salted: rinse or pick plain inner meat for babies." }, { shelf: 4 }],
    ["chicken salad", { a: "poultry", c: ["egg"], inf: 12, note: SALT }, { shelf: 4 }],
  ]),
  ...g("deli", "fridge", "dips", 6, true, [
    ["guacamole", {}], ["pesto", { ...DAIRY, m: ["tree_nut", "peanut"], note: "Most pesto has cheese and pine nuts." }],
    ["tzatziki", DAIRY], ["baba ganoush", { c: ["sesame"] }], ["pico de gallo", {}, { shelf: 4 }],
    ["queso dip", { ...DAIRY, inf: 12, note: SALT }], ["french onion dip", DAIRY], ["spinach dip", DAIRY],
    ["fresh salsa", {}, { shelf: 5 }], ["tapenade", { m: ["fish"], inf: 12, note: SALT }],
    ["chimichurri", {}], ["muhammara", { c: ["tree_nut", "wheat"] }], ["egg salad", { a: "egg", c: ["egg"] }, { shelf: 4 }],
  ]),
  ...g("deli", "fridge", "fresh_pasta", 14, true, [
    ["fresh pasta", { c: ["wheat", "egg"] }], ["cheese ravioli", { c: ["wheat", "egg", "milk"], a: "dairy" }],
    ["tortellini", { c: ["wheat", "egg", "milk"], a: "dairy" }], ["gnocchi", { c: ["wheat"], m: ["egg"] }],
    ["fresh tamales", { m: ["milk"] }, { guide: "fresh_dough" }],
  ]),
  ...g("deli", "fridge", "fermented", 90, false, [
    ["pickles", { inf: 12, note: SALT }], ["sauerkraut", { inf: 12, note: SALT }],
    ["kosher dill pickles", { inf: 12, note: SALT }], ["pickled jalapenos", { inf: 12, note: SALT }],
    ["pickled red onions", {}], ["kombucha", { sugar: true, inf: 48, note: "Unpasteurized and may contain a little alcohol: not for young children or during pregnancy." }, { guide: "drinks", aisle: "drinks" }],
  ]),

  // ================= SEAFOOD =================
  ...g("seafood", "seafood", "fish", 2, true, [
    ["halibut", FISH], ["trout", FISH], ["mahi mahi", FISH], ["catfish", FISH], ["sea bass", FISH], ["haddock", FISH],
    ["pollock", FISH], ["snapper", FISH], ["branzino", FISH], ["flounder", FISH], ["arctic char", FISH],
    ["tuna steak", { ...FISH, note: HIGH_MERCURY }], ["swordfish", { ...FISH, note: HIGH_MERCURY }],
    ["sushi-grade tuna", { ...FISH, note: RAW_FISH }, { shelf: 1 }], ["sardines, fresh", FISH], ["mackerel", FISH],
    ["whiting", FISH], ["salted cod", { ...FISH, inf: 12, note: "Soak well to remove salt." }, { guide: "canned", shelf: 365, per: false, aisle: "international" }],
  ]),
  ...g("seafood", "seafood", "shellfish", 2, true, [
    ["scallops", SHELL], ["bay scallops", SHELL], ["crab meat", SHELL], ["crab legs", SHELL], ["lobster", SHELL],
    ["lobster tails", SHELL], ["mussels", SHELL], ["clams", SHELL], ["oysters", { ...SHELL, note: "Raw oysters are not safe for children or during pregnancy." }],
    ["squid", SHELL], ["octopus", SHELL], ["crawfish", SHELL], ["jumbo shrimp", SHELL], ["imitation crab", { ...FISH, c: ["fish", "wheat", "egg"], m: ["shellfish"] }, { shelf: 7 }],
  ]),
  ...g("seafood", "seafood", "smoked_fish", 14, true, [
    ["smoked trout", { ...FISH, inf: 12, note: SALT }], ["smoked mackerel", { ...FISH, inf: 12, note: SALT }],
    ["lox", { ...FISH, inf: 12, note: "Cold-smoked and salty; not advised during pregnancy unless cooked." }],
    ["pickled herring", { ...FISH, sugar: true, inf: 24, note: SALT }],
  ]),

  // ================= PLANT PROTEIN =================
  ...g("protein", "fridge", "tofu", 7, true, [
    ["extra firm tofu", { c: ["soy"] }], ["silken tofu", { c: ["soy"] }], ["smoked tofu", { c: ["soy"] }],
    ["tofu puffs", { c: ["soy"] }], ["tempeh", { c: ["soy"] }], ["seitan", { c: ["wheat", "gluten"], m: ["soy"] }],
    ["plant-based ground", { m: ["soy", "wheat"] }], ["plant-based sausages", { m: ["soy", "wheat"] }],
    ["falafel mix", { m: ["sesame", "wheat"] }, { guide: "dry_goods", shelf: 365, per: false, aisle: "international" }],
    ["textured vegetable protein", { c: ["soy"] }, { guide: "dry_goods", shelf: 365, per: false, aisle: "bulk" }],
  ]),

  // ================= BAKERY =================
  ...g("bakery", "bakery", "bread", 4, true, [
    ["sourdough bread", WHEAT], ["whole wheat bread", BREAD], ["white bread", BREAD], ["rye bread", { c: ["wheat", "gluten"], m: ["sesame"] }],
    ["multigrain bread", { ...BREAD, m: ["sesame", "soy", "milk"] }], ["baguette", WHEAT], ["ciabatta", WHEAT],
    ["focaccia", WHEAT], ["brioche", { c: ["wheat", "egg", "milk"], a: "dairy" }], ["challah", { c: ["wheat", "egg"] }],
    ["croissants", { c: ["wheat", "milk"], a: "dairy", m: ["egg"] }], ["dinner rolls", BREAD], ["hot dog buns", BREAD],
    ["hoagie rolls", BREAD], ["kaiser rolls", BREAD], ["potato bread", BREAD], ["cinnamon raisin bread", { ...BREAD, sugar: true }],
    ["gluten-free bread", { m: ["egg", "milk", "soy"] }], ["muffins", { c: ["wheat", "egg", "milk"], a: "dairy", sugar: true, inf: 24, note: SUGAR }],
    ["cornbread", { c: ["wheat", "egg", "milk"], a: "dairy" }], ["pound cake", { c: ["wheat", "egg", "milk"], a: "dairy", sugar: true, inf: 24, note: SUGAR }],
    ["sandwich bread", BREAD], ["arepas", {}, { guide: "frozen", shelf: 180, per: false, aisle: "frozen" }],
    ["pan dulce", { c: ["wheat", "egg", "milk"], a: "dairy", sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("bakery", "bakery", "wraps", 14, true, [
    ["flour tortillas", WHEAT], ["whole wheat tortillas", WHEAT], ["lavash", WHEAT], ["flatbread", WHEAT],
    ["roti", WHEAT], ["chapati", WHEAT], ["paratha", { c: ["wheat"], m: ["milk"] }, { guide: "frozen", shelf: 180, per: false, aisle: "frozen" }],
    ["injera", { m: ["wheat"] }], ["low-carb wraps", { c: ["wheat"] }], ["pita pockets", WHEAT],
  ]),
  ...g("bakery", "fridge", "fresh_dough", 10, true, [
    ["pie crust", { c: ["wheat"], m: ["milk"] }], ["crescent roll dough", { c: ["wheat"], m: ["milk", "soy"] }],
    ["biscuit dough", { c: ["wheat"], m: ["milk"] }], ["cookie dough", { c: ["wheat", "egg", "milk"], a: "dairy", sugar: true, inf: 24, note: "Don't eat raw dough: raw flour and eggs can carry germs." }],
    ["dumpling wrappers", WHEAT], ["egg roll wrappers", { c: ["wheat", "egg"] }],
    ["phyllo dough", WHEAT, { guide: "frozen", shelf: 270, per: false, aisle: "frozen" }],
    ["empanada discs", WHEAT, { guide: "frozen", shelf: 180, per: false, aisle: "frozen" }],
  ]),

  // ================= FROZEN =================
  ...g("frozen", "frozen", "frozen", 270, false, [
    "frozen spinach", "frozen broccoli", "frozen cauliflower", "frozen green beans", "frozen stir-fry vegetables",
    "frozen butternut squash", "frozen okra", "frozen kale", "frozen cauliflower rice", "frozen riced broccoli",
    "frozen strawberries", "frozen mango", "frozen pineapple", "frozen cherries", "frozen blueberries", "frozen peaches",
    "frozen acai", "frozen avocado", "frozen corn", "frozen peas and carrots", "frozen onions", "frozen hash browns",
    ["frozen french fries", { inf: 12, note: SALT }], ["frozen sweet potato fries", {}],
    ["frozen waffles", { c: ["wheat", "egg", "milk"], a: "dairy", m: ["soy"] }],
    ["frozen pancakes", { c: ["wheat", "egg", "milk"], a: "dairy" }],
    ["frozen pizza", { c: ["wheat", "milk"], a: "dairy", inf: 12, note: SALT }],
    ["frozen dumplings", { c: ["wheat"], m: ["soy", "sesame", "egg", "shellfish"], inf: 12, note: SALT }],
    ["frozen potstickers", { c: ["wheat"], m: ["soy", "sesame", "shellfish"], inf: 12, note: SALT }],
    ["pierogi", { c: ["wheat", "milk"], a: "dairy", m: ["egg"] }],
    ["fish sticks", { ...FISH, c: ["fish", "wheat"], inf: 12, note: SALT }],
    ["frozen shrimp", SHELL], ["frozen fish fillets", FISH], ["frozen chicken nuggets", { a: "poultry", c: ["wheat"], inf: 12, note: SALT }],
    ["veggie burgers", { m: ["soy", "wheat", "egg", "milk"] }], ["frozen meatballs", { a: "meat", c: ["wheat"], m: ["egg", "milk"], inf: 12, note: SALT }],
    ["frozen burritos", { c: ["wheat"], m: ["milk"], inf: 12, note: SALT }], ["frozen lasagna", { c: ["wheat", "milk"], a: "dairy" }],
    ["frozen pie crust", { c: ["wheat"], m: ["milk"] }], ["frozen puff pastry shells", { c: ["wheat"], m: ["milk"] }],
    ["frozen bao buns", { c: ["wheat"], m: ["milk"] }], ["frozen edamame, shelled", { c: ["soy"] }],
    ["ice", {}, { shelf: 3650 }],
  ]),
  ...g("frozen", "frozen", "ice_cream", 90, false, [
    ["ice cream", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }], ["frozen yogurt", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }],
    ["sorbet", { sugar: true, inf: 24, note: SUGAR }], ["popsicles", { sugar: true, inf: 24, note: SUGAR }],
    ["dairy-free ice cream", { sugar: true, m: ["tree_nut", "soy"], inf: 24, note: SUGAR }],
  ]),

  // ================= GRAINS, PASTA & RICE =================
  ...g("grains", "grains", "dry_goods", 540, false, [
    ["spaghetti", WHEAT], ["penne", WHEAT], ["macaroni", WHEAT], ["fusilli", WHEAT], ["rigatoni", WHEAT],
    ["linguine", WHEAT], ["fettuccine", WHEAT], ["farfalle", WHEAT], ["orzo", WHEAT], ["ziti", WHEAT],
    ["angel hair pasta", WHEAT], ["shells pasta", WHEAT], ["ditalini", WHEAT], ["orecchiette", WHEAT],
    ["pappardelle", { c: ["wheat"], m: ["egg"] }], ["whole wheat pasta", WHEAT], ["gluten-free pasta", {}],
    ["chickpea pasta", {}], ["lentil pasta", {}],
    ["ramen noodles", { c: ["wheat"], m: ["egg", "soy"], inf: 12, note: "The seasoning packet is very salty." }],
    ["soba noodles", { c: ["wheat"], note: "Many soba noodles contain wheat; 100% buckwheat ones don't." }],
    ["udon noodles", WHEAT], ["lo mein noodles", { c: ["wheat"], m: ["egg"] }], ["rice vermicelli", {}],
    ["glass noodles", {}], ["pad thai noodles", {}], ["somen noodles", WHEAT],
    "jasmine rice", "basmati rice", "white rice", "sushi rice", "wild rice", "black rice", "sticky rice", "parboiled rice",
    "instant rice", "red rice",
    ["farro", { c: ["wheat", "gluten"] }], "millet", "buckwheat groats", "amaranth", "sorghum", "teff",
    ["freekeh", { c: ["wheat", "gluten"] }], ["wheat berries", { c: ["wheat", "gluten"] }],
    ["pearl couscous", WHEAT], ["polenta", {}], ["grits", {}], ["steel-cut oats", { m: ["gluten"] }],
    ["quick oats", { m: ["gluten"] }], ["instant oatmeal", { m: ["gluten", "milk"], sugar: true, inf: 24, note: "Flavored packets are sweetened." }],
    ["cream of wheat", WHEAT], ["panko", WHEAT], ["italian breadcrumbs", { c: ["wheat"], m: ["milk", "egg"], inf: 12, note: SALT }],
    ["matzo", WHEAT], ["croutons", { c: ["wheat"], m: ["milk"], inf: 12, note: CHOKE }],
    ["taco shells", {}, { guide: "snacks", shelf: 180 }], ["stuffing mix", { c: ["wheat"], m: ["milk"], inf: 12, note: SALT }],
    ["mac and cheese, boxed", { c: ["wheat", "milk"], a: "dairy", inf: 12, note: SALT }],
  ]),
  ...g("grains", "grains", "whole_grain", 180, false, [
    "brown basmati rice", ["wheat germ", { c: ["wheat", "gluten"] }], ["oat bran", { m: ["gluten"] }],
    ["bran flakes", { c: ["wheat"] }, { guide: "snacks", aisle: "breakfast" }],
  ]),

  // ================= BREAKFAST & SPREADS =================
  ...g("pantry", "breakfast", "snacks", 180, false, [
    ["breakfast cereal", { c: ["wheat"], m: ["milk", "soy", "tree_nut"], sugar: true }],
    ["corn flakes", { sugar: true, inf: 12, note: SALT }], ["toasted oat cereal", { m: ["gluten"] }],
    ["muesli", { m: ["tree_nut", "gluten", "milk"], inf: 12, note: NUT }],
    ["pancake mix", { c: ["wheat"], m: ["milk", "egg", "soy"] }], ["waffle mix", { c: ["wheat"], m: ["milk", "egg"] }],
    ["granola bars", { sugar: true, m: ["tree_nut", "peanut", "wheat", "soy", "milk"], inf: 24, note: SUGAR }, { aisle: "snacks" }],
    ["protein bars", { m: ["milk", "soy", "peanut", "tree_nut"], sugar: true, inf: 24, note: SUGAR }, { aisle: "snacks" }],
    ["toaster pastries", { c: ["wheat"], sugar: true, m: ["milk", "egg", "soy"], inf: 24, note: SUGAR }],
    ["rice cakes", {}, { aisle: "snacks" }], ["hot cocoa mix", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }, { guide: "coffee_tea", aisle: "drinks" }],
  ]),
  ...g("pantry", "breakfast", "nut_butter", 180, false, [
    ["cashew butter", { c: ["tree_nut"] }], ["sunflower seed butter", { note: "A peanut-free option; serve thinly spread for babies." }],
    ["chocolate hazelnut spread", { c: ["tree_nut", "milk"], a: "dairy", sugar: true, m: ["soy"], inf: 24, note: SUGAR }],
    ["natural peanut butter", { c: ["peanut"], note: "For babies, thin smooth peanut butter; never give it thick or by the spoonful." }],
    ["powdered peanut butter", { c: ["peanut"] }], ["cookie butter", { c: ["wheat"], m: ["soy"], sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("pantry", "breakfast", "condiments_fridge", 365, false, [
    ["marmalade", { sugar: true, inf: 24, note: SUGAR }], ["fruit preserves", { sugar: true, inf: 24, note: SUGAR }],
    ["lemon curd", { a: "egg", c: ["egg", "milk"], sugar: true, inf: 24, note: SUGAR }],
    ["apple butter", { sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("pantry", "breakfast", "syrups", 365, false, [
    ["agave syrup", { sugar: true, inf: 24, note: SUGAR }], ["pancake syrup", { sugar: true, inf: 24, note: SUGAR }],
    ["date syrup", { sugar: true, inf: 24, note: SUGAR }], ["golden syrup", { sugar: true, inf: 24, note: SUGAR }],
  ]),

  // ================= BAKING =================
  ...g("baking", "baking", "baking_dry", 365, false, [
    ["bread flour", { c: ["wheat"] }], ["cake flour", { c: ["wheat"] }], ["self-rising flour", { c: ["wheat"] }],
    ["gluten-free flour blend", {}], ["rice flour", {}], ["tapioca starch", {}], ["potato starch", {}], ["arrowroot", {}],
    ["masa harina", {}, { aisle: "international" }], ["semolina", { c: ["wheat"] }], ["chickpea flour", {}],
    ["cassava flour", {}], ["vital wheat gluten", { c: ["wheat", "gluten"] }],
    ["granulated sugar", { sugar: true, inf: 24, note: SUGAR }], ["light brown sugar", { sugar: true, inf: 24, note: SUGAR }],
    ["dark brown sugar", { sugar: true, inf: 24, note: SUGAR }], ["coconut sugar", { sugar: true, inf: 24, note: SUGAR }],
    ["turbinado sugar", { sugar: true, inf: 24, note: SUGAR }], ["corn syrup", { sugar: true, inf: 24, note: SUGAR }],
    ["sweetened condensed milk", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }, { guide: "canned" }],
    ["dulce de leche", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }, { guide: "canned" }],
    ["powdered milk", DAIRY], ["instant yeast", {}], ["cream of tartar", {}],
    ["gelatin", { a: "gelatin" }], ["agar agar", {}], ["almond extract", { alcohol: true, c: ["tree_nut"] }],
    ["vanilla bean", {}], ["peppermint extract", { alcohol: true }], ["food coloring", {}],
    ["sprinkles", { sugar: true, inf: 24, note: SUGAR }], ["marshmallows", { a: "gelatin", sugar: true, inf: 48, note: "Sticky and sweet: a choking risk for young children." }],
    ["graham crackers", { c: ["wheat"], sugar: true, m: ["milk", "soy"], inf: 24, note: SUGAR }],
    ["cake mix", { c: ["wheat"], sugar: true, m: ["milk", "egg", "soy"], inf: 24, note: SUGAR }],
    ["brownie mix", { c: ["wheat"], sugar: true, m: ["milk", "egg", "soy"], inf: 24, note: SUGAR }],
    ["nutritional yeast", {}], ["vegetable shortening", {}, { guide: "oils" }], ["lard", { a: "pork" }, { guide: "oils" }],
    ["evaporated coconut milk", {}, { guide: "canned" }], ["pie filling", { sugar: true, inf: 24, note: SUGAR }, { guide: "canned" }],
    ["sweetened coconut flakes", { sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("baking", "baking", "whole_grain", 180, false, [
    ["whole wheat flour", { c: ["wheat"] }], ["almond flour", { c: ["tree_nut"] }], ["coconut flour", {}],
    ["oat flour", { m: ["gluten"] }], ["rye flour", { c: ["wheat", "gluten"] }], ["spelt flour", { c: ["wheat", "gluten"] }],
    ["buckwheat flour", {}], ["flaxseed meal", {}],
  ]),
  ...g("baking", "baking", "chocolate", 365, false, [
    ["dark chocolate", { sugar: true, m: ["milk", "soy", "tree_nut", "peanut"], inf: 24, note: SUGAR }, { aisle: "snacks" }],
    ["milk chocolate", { ...DAIRY, sugar: true, m: ["soy", "tree_nut", "peanut"], inf: 24, note: SUGAR }, { aisle: "snacks" }],
    ["baking chocolate", { m: ["milk", "soy"] }], ["white chocolate chips", { ...DAIRY, sugar: true, m: ["soy"], inf: 24, note: SUGAR }],
    ["cacao nibs", {}], ["dutch-process cocoa", {}],
  ]),

  // ================= CANNED & JARRED =================
  ...g("pantry", "canned", "canned", 730, false, [
    "canned corn", "canned green beans", "canned peas", "canned carrots", "canned beets", "canned potatoes",
    "canned mushrooms", "canned spinach", "canned artichoke hearts", "hearts of palm", "water chestnuts", "bamboo shoots",
    "baby corn", "canned peaches", "canned pears", "mandarin oranges, canned", "fruit cocktail", "canned cherries",
    "crushed tomatoes", "diced tomatoes", "whole peeled tomatoes", "fire-roasted tomatoes", "tomato passata",
    "sun-dried tomatoes", "roasted red peppers",
    ["marinara sauce", { inf: 12, note: SALT }], ["pizza sauce", { inf: 12, note: SALT }],
    ["alfredo sauce", { ...DAIRY, inf: 12, note: SALT }], ["vodka sauce", { ...DAIRY, inf: 12, note: SALT }],
    ["enchilada sauce", { inf: 12, note: SALT }], ["salsa verde", {}], ["chipotle peppers in adobo", { inf: 12, note: "Spicy and salty." }],
    ["cannellini beans", {}], ["great northern beans", {}], ["navy beans", {}], ["butter beans", {}], ["lima beans", {}],
    ["garbanzo beans", {}], ["pigeon peas", {}], ["fava beans", {}], ["adzuki beans", {}], ["mung beans", {}],
    ["canned lentils", {}], ["canned black beans", {}], ["canned kidney beans", {}], ["canned pinto beans", {}],
    ["coconut cream", {}], ["canned pumpkin", {}],
    ["canned chicken", { a: "poultry", inf: 12, note: SALT }], ["canned sardines", { ...FISH, note: "Low in mercury; mash well and remove any large bones for babies." }],
    ["anchovies", { ...FISH, inf: 12, note: SALT }], ["canned mackerel", FISH], ["canned crab", SHELL], ["canned clams", SHELL],
    ["canned salmon, boneless", FISH], ["tuna in olive oil", FISH], ["canned smoked oysters", SHELL],
    ["spam", { a: "pork", inf: 12, note: CURED }], ["corned beef hash", { a: "meat", inf: 12, note: CURED }],
    ["canned soup", { m: ["wheat", "milk", "soy"], inf: 12, note: SALT }],
    ["chili, canned", { a: "meat", inf: 12, note: SALT }], ["canned beef stew", { a: "meat", m: ["wheat"], inf: 12, note: SALT }],
    ["capers", { inf: 12, note: SALT }], ["kalamata olives", { inf: 12, note: "Salty, and whole olives are a choking risk." }],
    ["green olives", { inf: 12, note: "Salty, and whole olives are a choking risk." }], ["giardiniera", { inf: 12, note: SALT }],
    ["banana peppers", { inf: 12, note: SALT }], ["pepperoncini", { inf: 12, note: SALT }], ["cranberry sauce", { sugar: true, inf: 24, note: SUGAR }],
  ]),
  ...g("pantry", "canned", "stock", 365, false, [
    ["beef broth", { a: "meat", inf: 12, note: SALT }], ["bone broth", { a: "meat", inf: 12, note: SALT }],
    ["low-sodium chicken broth", { a: "poultry" }], ["mushroom broth", {}], ["fish stock", { ...FISH }],
    ["bouillon cubes", { inf: 12, note: "Very salty." }, { shelf: 730 }], ["dashi", { ...FISH, inf: 12, note: SALT }, { aisle: "international" }],
  ]),

  // ================= OILS, SAUCES & CONDIMENTS =================
  ...g("condiments", "condiments", "oils", 365, false, [
    "vegetable oil", "canola oil", "avocado oil", "coconut oil", "extra virgin olive oil", ["peanut oil", { m: ["peanut"] }],
    "sunflower oil", "grapeseed oil", ["toasted sesame oil", { c: ["sesame"] }], ["walnut oil", { c: ["tree_nut"] }],
    "chili oil", "cooking spray", "truffle oil",
  ]),
  ...g("condiments", "condiments", "shelf_condiments", 730, false, [
    "apple cider vinegar", "balsamic vinegar", "red wine vinegar", "white wine vinegar", "white vinegar", "sherry vinegar",
    "champagne vinegar", "malt vinegar", "black vinegar",
    ["tamari", { c: ["soy"], inf: 12, note: SALT }], ["low-sodium soy sauce", { c: ["soy", "wheat"], inf: 12, note: SALT }],
    ["coconut aminos", {}], ["liquid aminos", { c: ["soy"], inf: 12, note: SALT }],
    ["sriracha", { sugar: true, inf: 24, note: "Spicy and sweetened." }], ["chili crisp", { m: ["soy", "peanut", "sesame"], inf: 24, note: "Spicy." }],
    ["sambal oelek", { inf: 24, note: "Spicy." }], ["buffalo sauce", { m: ["milk"], inf: 12, note: SALT }],
    ["liquid smoke", {}], ["mirin", { alcohol: true, sugar: true }], ["shaoxing wine", { alcohol: true, m: ["wheat"] }],
    ["cooking sherry", { alcohol: true, inf: 12, note: SALT }], ["rose water", {}], ["orange blossom water", {}],
    ["pomegranate molasses", { sugar: true, inf: 24, note: SUGAR }], ["tamarind paste", {}, { aisle: "international" }],
    ["date paste", {}], ["browning sauce", {}],
  ]),
  ...g("condiments", "condiments", "condiments_fridge", 180, false, [
    ["yellow mustard", { inf: 12, note: SALT }], ["whole grain mustard", { inf: 12, note: SALT }],
    ["honey mustard", { a: "honey", sugar: true, inf: 24, note: "Contains honey: never before 12 months." }],
    ["bbq sauce", { sugar: true, inf: 24, note: SUGAR }], ["teriyaki sauce", { c: ["soy", "wheat"], sugar: true, inf: 24, note: SUGAR }],
    ["oyster sauce", { a: "shellfish", c: ["shellfish"], m: ["wheat", "soy"], inf: 12, note: SALT }],
    ["harissa", { inf: 24, note: "Spicy." }], ["red curry paste", { m: ["shellfish", "fish"], inf: 12, note: "Many brands contain shrimp paste and salt." }],
    ["yellow curry paste", { m: ["shellfish", "fish"], inf: 12, note: "Many brands contain shrimp paste and salt." }],
    ["massaman curry paste", { m: ["shellfish", "fish", "peanut"], inf: 12, note: SALT }],
    ["ranch dressing", { a: "dairy", c: ["milk", "egg"], inf: 12, note: SALT }], ["caesar dressing", { a: "fish", c: ["milk", "egg", "fish"], inf: 12, note: SALT }],
    ["italian dressing", { inf: 12, note: SALT }], ["balsamic vinaigrette", { sugar: true }], ["blue cheese dressing", { a: "dairy", c: ["milk", "egg"] }],
    ["thousand island dressing", { c: ["egg"], sugar: true, inf: 24, note: SUGAR }], ["sesame ginger dressing", { c: ["sesame", "soy"], sugar: true }],
    ["salad dressing", { m: ["milk", "egg", "soy"] }], ["vegan mayonnaise", { m: ["soy"] }], ["aioli", { a: "egg", c: ["egg"] }],
    ["tartar sauce", { a: "egg", c: ["egg"] }], ["cocktail sauce", { sugar: true }], ["horseradish", {}],
    ["sweet relish", { sugar: true, inf: 24, note: SUGAR }], ["steak sauce", { m: ["fish"], inf: 12, note: SALT }],
    ["peanut sauce", { c: ["peanut"], m: ["soy", "wheat"] }], ["tikka masala sauce", { m: ["milk", "tree_nut"], inf: 12, note: SALT }],
    ["mango chutney", { sugar: true, inf: 24, note: SUGAR }, { aisle: "international" }],
    ["black bean sauce", { c: ["soy"], m: ["wheat"], inf: 12, note: SALT }, { aisle: "international" }],
    ["doubanjiang", { c: ["soy", "wheat"], inf: 12, note: "Spicy and salty." }, { aisle: "international" }],
    ["doenjang", { c: ["soy"], m: ["wheat"], inf: 12, note: SALT }, { aisle: "international" }],
    ["sofrito", {}, { aisle: "international" }], ["achiote paste", {}, { aisle: "international" }],
    ["preserved lemons", { inf: 12, note: SALT }, { aisle: "international" }], ["pickled ginger", { sugar: true }, { aisle: "international" }],
    ["ume plum paste", { inf: 12, note: SALT }, { aisle: "international" }], ["yuzu kosho", { inf: 12, note: SALT }, { aisle: "international" }],
    ["shrimp paste", { a: "shellfish", c: ["shellfish"], inf: 12, note: SALT }, { aisle: "international" }],
    ["fermented black beans", { c: ["soy"], inf: 12, note: SALT }, { aisle: "international" }],
  ]),

  // ================= SPICES & DRIED HERBS =================
  ...g("spices", "spices", "spices", 1095, false, [
    "dried basil", "dried parsley", "dried dill", "dried sage", "dried marjoram", "dried tarragon", "dried mint",
    "dried chives", "herbes de provence", "star anise", "fennel seeds", "mustard seeds", "coriander seeds", "cumin seeds",
    "caraway seeds", "celery seed", "white pepper", "black peppercorns", "pink peppercorns", "sichuan peppercorns",
    "chipotle powder", "ancho chile powder", "kashmiri chili powder", "gochugaru", "aleppo pepper", "cajun seasoning",
    "creole seasoning", "seafood seasoning", "taco seasoning", "chinese five spice", "za'atar", "sumac", "ras el hanout",
    "berbere", "jerk seasoning", "adobo seasoning", "everything bagel seasoning", "pumpkin pie spice", "apple pie spice",
    "poultry seasoning", "steak seasoning", "lemon pepper", "garlic salt", "onion flakes", "dried minced garlic",
    "ground mustard", "fenugreek", "nigella seeds", "asafoetida", "amchur", "chaat masala", "tandoori masala",
    "panch phoron", "saffron", "vanilla powder", "ground cardamom", "whole cloves", "cinnamon sticks", "whole nutmeg",
    "juniper berries", "dried lavender", "msg", "kosher salt", "sea salt", "flaky sea salt", "smoked salt",
    "dried guajillo chiles", "dried ancho chiles", "dried arbol chiles", "dried pasilla chiles", "annatto seeds",
    "mexican oregano", "epazote", "shichimi togarashi", "furikake", "curry powder, hot", "baharat", "dukkah",
  ]),

  // ================= SNACKS, NUTS & DRIED FRUIT =================
  ...g("snacks", "snacks", "nuts_seeds", 180, false, [
    ["pistachios", { c: ["tree_nut"], inf: 48, note: NUT }], ["pecans", { c: ["tree_nut"], inf: 48, note: NUT }],
    ["hazelnuts", { c: ["tree_nut"], inf: 48, note: NUT }], ["macadamia nuts", { c: ["tree_nut"], inf: 48, note: NUT }],
    ["brazil nuts", { c: ["tree_nut"], inf: 48, note: NUT }], ["mixed nuts", { c: ["tree_nut", "peanut"], inf: 48, note: NUT }],
    ["sliced almonds", { c: ["tree_nut"], inf: 48, note: NUT }], ["slivered almonds", { c: ["tree_nut"], inf: 48, note: NUT }],
    ["candied pecans", { c: ["tree_nut"], sugar: true, inf: 48, note: NUT }], ["roasted peanuts", { c: ["peanut"], inf: 48, note: NUT }],
    ["trail mix", { c: ["tree_nut", "peanut"], m: ["milk", "soy"], inf: 48, note: NUT }],
    ["hemp seeds", {}], ["flaxseeds", {}], ["poppy seeds", {}], ["pepitas", { inf: 48, note: NUT }],
    ["chestnuts", { c: ["tree_nut"] }, { guide: "canned" }], ["coconut chips", {}],
  ]),
  ...g("snacks", "snacks", "dried_fruit", 180, false, [
    ["dried apricots", { inf: 12, note: DRIED }], ["dried mango", { inf: 12, note: DRIED }], ["prunes", { inf: 12, note: DRIED }],
    ["dried figs", { inf: 12, note: DRIED }], ["dried cherries", { inf: 12, note: DRIED }], ["dried blueberries", { inf: 12, note: DRIED }],
    ["golden raisins", { inf: 12, note: DRIED }], ["medjool dates", { inf: 12, note: DRIED }], ["freeze-dried strawberries", {}],
    ["banana chips", { sugar: true, inf: 24, note: CHOKE }], ["apple chips", { inf: 12, note: CHOKE }], ["dried coconut", {}],
  ]),
  ...g("snacks", "snacks", "snacks", 90, false, [
    ["potato chips", { inf: 12, note: SALT }], ["kettle chips", { inf: 12, note: SALT }], ["pretzels", { c: ["wheat"], inf: 12, note: SALT }],
    ["popcorn", { inf: 48, note: "Popcorn is a choking hazard under 4 years." }], ["pita chips", { c: ["wheat"], inf: 12, note: SALT }],
    ["pork rinds", { a: "pork", inf: 12, note: SALT }], ["cheese crackers", { c: ["wheat", "milk"], a: "dairy", inf: 12, note: SALT }],
    ["saltines", { c: ["wheat"], inf: 12, note: SALT }], ["rice crackers", { m: ["soy", "sesame"], inf: 12, note: SALT }],
    ["seaweed snacks", { m: ["sesame", "soy"], inf: 12, note: SALT }], ["veggie straws", { inf: 12, note: SALT }],
    ["beef jerky", { a: "meat", c: ["soy", "wheat"], inf: 48, note: "Tough and salty: a choking risk for young children." }],
    ["animal crackers", { c: ["wheat"], sugar: true, inf: 24, note: SUGAR }], ["cookies", { c: ["wheat"], sugar: true, m: ["milk", "egg", "soy"], inf: 24, note: SUGAR }],
    ["sandwich cookies", { c: ["wheat"], sugar: true, m: ["milk", "soy"], inf: 24, note: SUGAR }],
    ["fruit snacks", { a: "gelatin", sugar: true, inf: 24, note: SUGAR }], ["applesauce cups", {}, { guide: "canned" }],
    ["fruit cups", { sugar: true }, { guide: "canned" }], ["pudding cups", { ...DAIRY, sugar: true, inf: 24, note: SUGAR }, { guide: "cultured_dairy", aisle: "fridge", per: true, shelf: 30 }],
    ["candy", { sugar: true, inf: 48, note: "Hard candy is a choking hazard; no added sugar before 2 years." }],
    ["hummus chips", {}], ["corn nuts", { inf: 48, note: CHOKE }],
  ]),

  // ================= DRINKS =================
  ...g("drinks", "drinks", "coffee_tea", 365, false, [
    "ground coffee", "whole bean coffee", "instant coffee", "decaf coffee", "espresso beans", "cold brew concentrate",
    "herbal tea", "chamomile tea", "peppermint tea", "matcha", "chai tea", "oolong tea", "rooibos tea", "loose leaf tea",
    "yerba mate",
  ]),
  ...g("drinks", "drinks", "drinks", 365, false, [
    "bottled water", ["coconut water", {}], ["seltzer", {}], ["tonic water", { sugar: true }], ["club soda", {}],
    ["ginger ale", { sugar: true, inf: 24, note: SUGAR }], ["soda", { sugar: true, inf: 24, note: SUGAR }],
    ["sports drinks", { sugar: true, inf: 24, note: SUGAR }], ["iced tea", { sugar: true, inf: 24, note: SUGAR }],
    ["tomato juice", { inf: 12, note: SALT }], ["vegetable juice", { inf: 12, note: SALT }],
    ["red wine", { alcohol: true }], ["white wine", { alcohol: true }], ["rose wine", { alcohol: true }],
    ["sparkling wine", { alcohol: true }], ["beer", { alcohol: true, c: ["wheat", "gluten"] }], ["sake", { alcohol: true }],
    ["dry vermouth", { alcohol: true }], ["rum", { alcohol: true }], ["bourbon", { alcohol: true }], ["vodka", { alcohol: true }],
    ["tequila", { alcohol: true }], ["brandy", { alcohol: true }], ["hard cider", { alcohol: true }],
    ["non-alcoholic beer", { alcohol: true, c: ["wheat", "gluten"], note: "May still contain a trace of alcohol." }],
    ["electrolyte drink", { sugar: true }],
  ]),

  // ================= INTERNATIONAL STAPLES =================
  ...g("international", "international", "dry_goods", 540, false, [
    ["nori", { inf: 12, note: SALT }], ["kombu", {}], ["wakame", { inf: 12, note: SALT }], ["bonito flakes", FISH],
    ["dried shiitake mushrooms", {}], ["dried wood ear mushrooms", {}], ["tteok", {}, { guide: "fresh_pasta", aisle: "fridge", per: true, shelf: 14 }],
    ["red lentils", {}], ["chana dal", {}], ["urad dal", {}], ["toor dal", {}], ["moong dal", {}], ["masoor dal", {}],
    ["papadums", { inf: 12, note: SALT }], ["besan", {}], ["poha", {}], ["sooji", { c: ["wheat"] }], ["jaggery", { sugar: true, inf: 24, note: SUGAR }],
    ["palm sugar", { sugar: true, inf: 24, note: SUGAR }], ["dried shrimp", { a: "shellfish", c: ["shellfish"], inf: 12, note: SALT }],
    ["corn husks", {}], ["tostadas", { inf: 12, note: "Hard and crunchy (choking risk)." }], ["hominy", {}, { guide: "canned" }],
    ["fufu flour", {}], ["gari", {}], ["egusi seeds", {}], ["teff flour", {}],
    ["harina pan", {}], ["dried hibiscus flowers", {}], ["piloncillo", { sugar: true, inf: 24, note: SUGAR }],
    ["mole paste", { m: ["peanut", "sesame", "tree_nut", "wheat"], sugar: true, inf: 24, note: SUGAR }, { guide: "condiments_fridge" }],
    ["halva", { c: ["sesame"], sugar: true, inf: 24, note: SUGAR }, { guide: "chocolate" }],
    ["freeze-dried tofu", { c: ["soy"] }], ["instant ramen, korean", { c: ["wheat"], m: ["soy", "egg"], inf: 12, note: "The seasoning packet is very salty." }],
    ["glutinous rice flour", {}], ["mochiko", {}], ["tapioca pearls", {}], ["instant dashi granules", { ...FISH, inf: 12, note: SALT }],
    ["curry roux blocks", { c: ["wheat"], m: ["milk", "soy"], inf: 12, note: SALT }], ["kecap manis", { c: ["soy", "wheat"], sugar: true, inf: 24, note: SUGAR }, { guide: "shelf_condiments" }],
    ["sweet chili sauce", { sugar: true, inf: 24, note: SUGAR }, { guide: "condiments_fridge" }],
    ["coconut milk powder", { m: ["milk"] }], ["canned jackfruit", {}, { guide: "canned" }], ["canned ackee", {}, { guide: "canned" }],
    ["canned callaloo", {}, { guide: "canned" }], ["canned nopalitos", {}, { guide: "canned" }],
    ["grape leaves", { inf: 12, note: SALT }, { guide: "canned" }],
  ]),

  // ================= BABY =================
  ...g("baby", "baby", "baby_jar", 365, false, [
    ["baby food puree", { inf: 6, note: "Start single-ingredient purees around 6 months, when your baby shows signs of readiness." }],
    ["baby food pouches", { inf: 6, note: "Squeeze onto a spoon rather than letting babies suck from the pouch." }],
    ["baby food, meat puree", { a: "meat", inf: 6 }, { guide: "baby_jar" }],
    ["toddler meals", { inf: 12 }],
  ]),
  ...g("baby", "baby", "baby_dry", 180, false, [
    ["infant oat cereal", { inf: 6, note: "Choose iron-fortified cereal; mix with breast milk or formula." }],
    ["infant rice cereal", { inf: 6, note: "Vary grains: rice cereal can contain arsenic, so oat or multigrain is a better everyday choice." }],
    ["infant multigrain cereal", { c: ["wheat"], inf: 6 }],
    ["baby puffs", { inf: 8, note: "Dissolvable puffs suit babies who sit up and pick up food; always supervise." }],
    ["yogurt melts", { ...DAIRY, inf: 8, note: "Dissolvable; always supervise." }],
    ["teething crackers", { c: ["wheat"], m: ["milk"], inf: 8, note: "Always supervise; they soften but can break off." }],
    ["toddler snacks", { m: ["wheat", "milk"], inf: 12 }],
  ]),
  ...g("baby", "baby", "formula", 30, false, [
    ["infant formula", { a: "dairy", c: ["milk"], inf: 0, note: "Follow the label exactly when mixing; never water it down." }],
    ["ready-to-feed formula", { a: "dairy", c: ["milk"], inf: 0, note: "Once opened, refrigerate and use within 48 hours (check the label)." }],
    ["hypoallergenic formula", { inf: 0, note: "Use as advised by your pediatrician." }],
    ["toddler formula", { a: "dairy", c: ["milk"], inf: 12, note: "Not needed for most toddlers; whole milk is fine from 12 months." }],
  ]),
  ...g("baby", "baby", "breast_milk", 4, true, [
    ["breast milk", { inf: 0 }],
    ["frozen breast milk", { inf: 0 }, { aisle: "baby", shelf: 180, per: false }],
  ]),
];

// Other names people type for catalog items, so free text still matches recipes and the list.
// alias -> catalog name
export const aliases = {
  "green onions": "scallions", "spring onion": "spring onions", "coriander": "cilantro", "cilantro leaves": "cilantro",
  "garbanzos": "garbanzo beans", "chickpeas": "canned chickpeas", "aubergine": "eggplant", "courgette": "zucchini",
  "capsicum": "bell pepper", "rocket": "arugula", "scallion": "scallions", "yellow onions": "yellow onion",
  "onions": "onion", "red onions": "red onion", "white onions": "white onion", "baby spinach": "spinach",
  "romaine": "romaine lettuce", "cremini": "cremini mushrooms", "baby bella mushrooms": "cremini mushrooms",
  "button mushrooms": "white button mushrooms", "portobello": "portobello mushrooms",
  "hamburger buns": "burger buns", "hamburger meat": "ground beef", "mince": "ground beef", "beef mince": "ground beef",
  "minced beef": "ground beef", "chicken breasts": "chicken breast", "boneless chicken breast": "chicken breast",
  "chicken thigh": "chicken thighs", "boneless chicken thighs": "chicken thighs", "prawns": "shrimp",
  "whipping cream, heavy": "heavy cream", "heavy whipping cream": "heavy cream", "double cream": "heavy cream",
  "single cream": "half and half", "cheddar": "cheddar cheese", "parmigiano reggiano": "parmesan",
  "parmesan cheese": "parmesan", "mozzarella cheese": "mozzarella", "feta cheese": "feta", "ricotta cheese": "ricotta",
  "yogurt": "plain yogurt", "greek yoghurt": "greek yogurt", "yoghurt": "plain yogurt", "egg": "eggs", "large eggs": "eggs",
  "all-purpose flour": "flour", "all purpose flour": "flour", "plain flour": "flour", "ap flour": "flour",
  "white sugar": "granulated sugar", "caster sugar": "granulated sugar", "icing sugar": "powdered sugar",
  "confectioners sugar": "powdered sugar", "bicarbonate of soda": "baking soda", "cornflour": "cornstarch",
  "vegetable oil, neutral": "neutral oil", "extra-virgin olive oil": "extra virgin olive oil", "evoo": "extra virgin olive oil",
  "red pepper flakes": "chili flakes", "crushed red pepper": "chili flakes", "cayenne pepper": "cayenne",
  "ground cumin": "cumin", "ground cinnamon": "cinnamon", "oregano": "dried oregano", "thyme": "fresh thyme",
  "flour tortilla": "flour tortillas", "tortilla": "tortillas", "spaghetti noodles": "spaghetti", "noodles": "egg noodles",
  "oats": "rolled oats", "oatmeal": "rolled oats", "old-fashioned oats": "rolled oats", "porridge oats": "rolled oats",
  "rice, white": "white rice", "long grain rice": "white rice", "chicken broth": "chicken stock", "vegetable broth": "vegetable stock",
  "beef stock": "beef broth", "tinned tomatoes": "canned tomatoes", "chopped tomatoes": "diced tomatoes",
  "tomato puree": "tomato passata", "passata": "tomato passata", "black beans, canned": "canned black beans",
  "peanutbutter": "peanut butter", "pb": "peanut butter", "nutella": "chocolate hazelnut spread",
  "soya sauce": "soy sauce", "soy milk, unsweetened": "soy milk", "almond beverage": "almond milk", "oatmilk": "oat milk",
  "sweet potatoes": "sweet potato", "yam": "yams", "kumara": "sweet potato", "cassava": "yuca", "manioc": "yuca",
  "pak choi": "bok choy", "chinese cabbage": "napa cabbage", "chinese broccoli": "gai lan", "mange tout": "snow peas",
  "sugar snap peas": "snap peas", "beansprouts": "bean sprouts", "lime leaves": "makrut lime leaves",
  "kaffir lime leaves": "makrut lime leaves", "chickpea flour, gram": "besan", "gram flour": "besan",
  "garam masala powder": "garam masala", "turmeric powder": "turmeric", "ground turmeric": "turmeric",
  "jalapenos": "jalapeno", "jalapeño": "jalapeno", "jalapeños": "jalapeno", "chili peppers": "thai chilies",
  "bananas, ripe": "bananas", "banana": "bananas", "apple": "apples", "lemons": "lemon", "limes": "lime",
  "orange": "oranges", "avocados": "avocado", "tomato": "tomatoes", "potato": "potatoes", "carrot": "carrots",
  "strawberry": "strawberries", "blueberry": "blueberries", "raspberry": "raspberries", "blackberry": "blackberries",
  "peach": "peaches", "pear": "pears", "mangoes": "mango", "plum": "plums", "cherry": "cherries",
  "seltzer water": "seltzer", "sparkling mineral water": "sparkling water", "fizzy water": "sparkling water",
  "formula": "infant formula", "baby formula": "infant formula", "baby cereal": "infant oat cereal",
  "baby food": "baby food puree", "pouches": "baby food pouches", "puffs": "baby puffs",
  "breastmilk": "breast milk", "expressed milk": "breast milk",
  "ketchup, tomato": "ketchup", "catsup": "ketchup", "mayo": "mayonnaise", "sriracha sauce": "sriracha",
  "bbq": "bbq sauce", "barbecue sauce": "bbq sauce", "salsa, jarred": "salsa",
};
