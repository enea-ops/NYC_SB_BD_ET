// Drink styles (what to pour when there's no recipe: a bottle of wine, a beer, something alcohol-free) and the
// pairing rules that link drinks to food. Written for Tote & Table in our own words from common, long-standing
// pairing principles (acid with fat, bubbles with salt and fried food, sweetness against chili heat, tannin with
// red meat, match weight to weight, wine sweeter than dessert). Nothing copied from a guide or site.
//
// A rule says "this drink goes with food that matches X". X is one of:
//   cu  cuisine slug            cat  meal category slug (also 'board' and 'finger_food' from batch 11)
//   ing catalog item name(s)     pro  protein: meat (beef, lamb, goat) poultry pork fish shellfish, or plant (none of those)
//   rec a recipe title
// Weight 1-3 says how strong the match is. Recipes can also carry pair: ["style", ...] for hand-picked matches.

// [slug, label, family, alcoholic, what to ask for, taste, how to serve, tip]
export const styles = [
  ["sparkling", "Sparkling wine", "wine", true, "Prosecco, Cava, Crémant, Champagne",
    "Bubbly, crisp and refreshing. Brut means dry.", "Well chilled, 40 to 45°F, in a flute or white wine glass.",
    "Cava and Crémant are made like Champagne for a fraction of the price."],
  ["crisp_white", "Crisp, light white", "wine", true, "Sauvignon Blanc, Pinot Grigio, Albariño, Vinho Verde, Muscadet",
    "Zesty and dry with citrus and green-apple notes, like a squeeze of lemon.", "Chilled, 45 to 50°F.",
    "If a dish would get a squeeze of lemon, a crisp white works."],
  ["aromatic_white", "Aromatic or off-dry white", "wine", true, "Off-dry Riesling, Gewürztraminer, Chenin Blanc, Moscato d'Asti",
    "Floral and fruity, often with a touch of sweetness that cools chili heat.", "Chilled, 45 to 50°F.",
    "Look for Kabinett or 'off-dry' on Riesling labels for a little sweetness."],
  ["rich_white", "Rich, full white", "wine", true, "Oaked Chardonnay, Viognier, white Rhône blends",
    "Round and creamy, sometimes buttery or toasty from oak.", "Lightly chilled, 50 to 55°F.",
    "Creamy sauces, butter and roast chicken like a richer white."],
  ["rose", "Dry rosé", "wine", true, "Provence rosé, Spanish rosado, rosé of Pinot Noir",
    "Dry, light and berry-scented. Goes with almost everything.", "Chilled, 45 to 50°F.",
    "When people at the table want different things, rosé is the safe middle."],
  ["light_red", "Light red", "wine", true, "Pinot Noir, Gamay (Beaujolais), Frappato",
    "Silky and fruity with soft tannins.", "Slightly cool, about 55°F: 20 minutes in the fridge.",
    "The red for fish, mushrooms, turkey and charcuterie."],
  ["medium_red", "Medium red", "wine", true, "Sangiovese (Chianti), Merlot, Grenache, Barbera, Tempranillo",
    "Juicy, with enough acidity for tomato sauce and enough body for meat.", "Cool room temperature, 60 to 65°F.",
    "Tomato-based dishes want a red with good acidity, like Sangiovese or Barbera."],
  ["bold_red", "Bold red", "wine", true, "Cabernet Sauvignon, Syrah or Shiraz, Malbec, Zinfandel",
    "Full and firm, with tannins that grip the fat in red meat.", "Room temperature, 60 to 65°F; open it 30 minutes early.",
    "Chili heat makes tannins taste harsher, so skip bold reds with very spicy food."],
  ["dessert_wine", "Sweet and dessert wine", "wine", true, "Port, late-harvest Riesling, Sauternes, Moscato",
    "Sweet and concentrated. Small pours.", "Port at cool room temperature, sweet whites chilled.",
    "Pick a wine sweeter than the dessert, or the wine tastes sour."],
  ["light_beer", "Lager or pilsner", "beer_cider", true, "Pilsner, Mexican-style lager, Kölsch, light lager",
    "Crisp, clean and refreshing.", "Cold, 38 to 45°F.",
    "The easiest match for spicy, salty and fried food."],
  ["wheat_beer", "Wheat beer", "beer_cider", true, "Hefeweizen, witbier",
    "Soft, hazy and fruity, sometimes with clove or orange peel.", "Cold, 40 to 45°F, with a lemon or orange slice for witbier.",
    "Lovely with mussels, salads and brunch."],
  ["ipa", "IPA or pale ale", "beer_cider", true, "Pale ale, IPA, hazy IPA",
    "Hoppy and bitter with citrus or pine notes.", "Cold, 40 to 50°F.",
    "Stands up to burgers and fried food; very hoppy beers make chili feel hotter."],
  ["dark_beer", "Stout, porter or brown ale", "beer_cider", true, "Dry stout, porter, brown ale",
    "Roasty, with coffee and chocolate notes.", "Cool, 45 to 55°F.",
    "Great with stews, barbecue, oysters and chocolate desserts."],
  ["dry_cider", "Dry hard cider", "beer_cider", true, "Dry hard cider, cidre brut",
    "Crisp and appley, a little tart.", "Cold, 40 to 45°F.",
    "Naturally gluten-free, and a classic with pork and cheddar."],
  ["na_sparkling", "Alcohol-free sparkling wine", "alcohol_free", false, "Dealcoholized sparkling wine, sparkling grape juice (sweeter)",
    "Bubbly and festive without alcohol.", "Well chilled.",
    "Dealcoholized wines can keep up to 0.5% alcohol; sparkling juice has none."],
  ["sparkling_water", "Sparkling water with citrus", "alcohol_free", false, "Seltzer, club soda or mineral water with lemon or lime",
    "Clean bubbles that refresh the palate between bites.", "Ice cold with a citrus wedge.",
    "Goes with anything. Add cucumber or mint for something special."],
  ["na_beer", "Alcohol-free beer", "alcohol_free", false, "Non-alcoholic lager, IPA or stout",
    "The taste of beer with almost no alcohol.", "Cold.",
    "Most contain up to 0.5% alcohol, so they aren't for pregnancy or anyone avoiding alcohol completely."],
  ["iced_tea", "Unsweetened iced tea", "alcohol_free", false, "Black, green or hibiscus iced tea",
    "Gently tannic and refreshing, like a light red without the alcohol.", "Over ice with lemon.",
    "Green tea suits Japanese and Chinese food; black tea suits barbecue."],
];

const MEATS = ["beef steak", "ribeye steak", "beef short ribs", "beef brisket", "chuck roast", "stew beef", "lamb chops", "leg of lamb", "ground lamb"];
const TOMATO = ["marinara sauce", "canned tomatoes", "crushed tomatoes", "tomato sauce", "pizza sauce", "tomato paste"];
const CHILI = ["thai chilies", "habanero peppers", "serrano peppers", "jalapeno", "gochujang", "chili crisp", "sriracha"];
const MUSHROOMS = ["mushrooms", "cremini mushrooms", "shiitake mushrooms"];
const FRIED = ["chicken wings", "frozen french fries", "buffalo sauce", "potato chips", "tortilla chips"];
const CREAMY = ["heavy cream", "half and half", "gruyere"];
const TURKEY = ["whole turkey", "turkey breast"];
const CURED = ["salami", "prosciutto", "chorizo", "pepperoni"];

// [drink (style slug or "r:Recipe title"), match, value, note, weight]
export const rules = [
  // ---- sparkling wine
  ["sparkling", "cat", "appetizer", "Bubbles and acidity scrub away salt and richness, perfect with starters.", 3],
  ["sparkling", "cat", "board", "Bubbles cut through cheese and cured meat between bites.", 3],
  ["sparkling", "cat", "finger_food", "Fizz and fried, salty bites are a classic party pairing.", 3],
  ["sparkling", "ing", FRIED, "Bubbles and fried food: the salt makes the wine taste fruitier.", 2],
  ["sparkling", "pro", "shellfish", "Crisp bubbles with shrimp, crab, lobster and oysters.", 2],
  ["sparkling", "ing", ["oysters", "smoked salmon", "lox"], "Sparkling wine with oysters or smoked salmon is a celebration.", 3],
  ["sparkling", "cat", "breakfast", "A brunch pour with eggs and pastries.", 1],
  // ---- crisp white
  ["crisp_white", "pro", "fish", "Zesty whites work like a squeeze of lemon on fish.", 3],
  ["crisp_white", "pro", "shellfish", "Bright acidity and shellfish, as by the sea.", 3],
  ["crisp_white", "cat", "salad", "Crisp, herbal whites match green salads and vinaigrettes.", 2],
  ["crisp_white", "ing", ["goat cheese", "feta", "asparagus", "fresh peas"], "Sauvignon Blanc is the classic with goat cheese and green vegetables.", 2],
  ["crisp_white", "cu", "greek", "Greek food's lemon, herbs and olive oil love a crisp white.", 2],
  ["crisp_white", "cu", "mediterranean", "Light and herbal with Mediterranean food.", 1],
  ["crisp_white", "cu", "vietnamese", "Fresh herbs and lime go well with a crisp white.", 1],
  ["crisp_white", "cat", "appetizer", "A crisp, easy white for nibbles.", 1],
  // ---- aromatic / off-dry white
  ["aromatic_white", "cu", "thai", "A touch of sweetness cools chili heat and loves lime and lemongrass.", 3],
  ["aromatic_white", "cu", "indian", "Off-dry, fruity whites calm spice and suit warm curry flavors.", 3],
  ["aromatic_white", "cu", "chinese", "Fruity whites with ginger, soy and sweet-sour sauces.", 2],
  ["aromatic_white", "cu", "vietnamese", "Floral whites with herbs, fish sauce and chili.", 2],
  ["aromatic_white", "cu", "korean", "Off-dry Riesling balances gochujang heat.", 2],
  ["aromatic_white", "ing", CHILI, "Sweetness and low alcohol tame chili heat.", 2],
  ["aromatic_white", "pro", "pork", "Riesling and pork is a classic.", 1],
  // ---- rich white
  ["rich_white", "pro", "poultry", "Round whites match roast chicken and creamy chicken dishes.", 2],
  ["rich_white", "ing", CREAMY, "Creamy, buttery dishes want a creamy, full white.", 2],
  ["rich_white", "ing", ["lobster", "lobster tails", "scallops", "crab meat"], "Rich shellfish and a rich white.", 3],
  ["rich_white", "ing", ["pumpkin", "canned pumpkin", "butternut squash"], "Full whites with roasted squash and pumpkin.", 1],
  ["rich_white", "cu", "french", "Butter, cream and a glass of Chardonnay.", 1],
  // ---- rosé
  ["rose", "cu", "mediterranean", "Dry rosé is made for Mediterranean summer food.", 2],
  ["rose", "cat", "board", "Rosé suits every corner of a mixed board.", 2],
  ["rose", "cat", "appetizer", "A versatile pink for mixed starters.", 2],
  ["rose", "cat", "salad", "Light and fruity with salads.", 1],
  ["rose", "cat", "lunch", "A light lunch wine.", 1],
  ["rose", "ing", ["salmon"], "Rosé and salmon match in weight and color.", 2],
  ["rose", "cu", "french", "Provence food and Provence rosé.", 1],
  // ---- light red
  ["light_red", "ing", ["salmon", "tuna steak"], "Pinot Noir is the red that likes fish, especially salmon.", 3],
  ["light_red", "ing", MUSHROOMS, "Earthy Pinot Noir loves mushrooms.", 3],
  ["light_red", "ing", ["duck breast"], "Pinot Noir and duck is a classic.", 3],
  ["light_red", "ing", TURKEY, "Light, fruity reds suit the whole Thanksgiving table.", 3],
  ["light_red", "pro", "poultry", "Soft tannins with chicken.", 1],
  ["light_red", "cat", "board", "Light reds go with charcuterie and soft cheese.", 2],
  ["light_red", "ing", CURED, "Fruity reds and salty cured meat.", 1],
  ["light_red", "cu", "french", "Bistro food and Beaujolais.", 1],
  // ---- medium red
  ["medium_red", "cu", "italian", "Italian reds have the acidity for tomato, cheese and olive oil.", 3],
  ["medium_red", "ing", TOMATO, "Tomato sauce needs a red with good acidity, like Sangiovese.", 2],
  ["medium_red", "pro", "pork", "Juicy reds with pork and sausages.", 2],
  ["medium_red", "ing", ["ground beef", "italian sausage", "frozen meatballs"], "Burgers, meatballs and sausages with an easy red.", 2],
  ["medium_red", "cu", "mediterranean", "Grenache and Tempranillo with Mediterranean food.", 1],
  ["medium_red", "cat", "board", "A crowd-pleasing red for cured meats and aged cheese.", 1],
  // ---- bold red
  ["bold_red", "pro", "meat", "Firm tannins love the fat and char of red meat.", 3],
  ["bold_red", "ing", MEATS, "Steak, lamb and braised beef with a big red.", 3],
  ["bold_red", "ing", ["bbq sauce"], "Jammy Zinfandel and Shiraz match smoky-sweet barbecue.", 2],
  ["bold_red", "ing", ["manchego"], "Aged, firm cheeses stand up to big reds.", 1],
  // ---- dessert wine
  ["dessert_wine", "cat", "dessert", "Pick a wine sweeter than the dessert.", 3],
  ["dessert_wine", "ing", ["blue cheese"], "Port and blue cheese: sweet and salty.", 2],
  ["dessert_wine", "ing", ["dark chocolate", "chocolate chips"], "Port and chocolate.", 2],
  // ---- lager / pilsner
  ["light_beer", "cu", "mexican", "Crisp lager with lime cools spicy, salty Mexican food.", 3],
  ["light_beer", "ing", CHILI, "Cold, clean lager puts out chili fires.", 2],
  ["light_beer", "ing", FRIED, "Lager and anything fried.", 2],
  ["light_beer", "ing", ["hot dogs", "bratwurst"], "Cookout food and cold lager.", 2],
  ["light_beer", "cu", "thai", "A crisp lager with Thai street food.", 1],
  ["light_beer", "cu", "vietnamese", "Light lager with Vietnamese food.", 1],
  ["light_beer", "cu", "indian", "Cold lager with curry.", 1],
  ["light_beer", "cat", "finger_food", "Easy beer for party bites.", 1],
  // ---- wheat beer
  ["wheat_beer", "ing", ["mussels", "clams"], "Witbier and mussels is a Belgian classic.", 3],
  ["wheat_beer", "cat", "salad", "Soft, citrusy wheat beer with salads.", 1],
  ["wheat_beer", "cat", "breakfast", "A brunch beer with eggs and sausages.", 1],
  ["wheat_beer", "pro", "fish", "Gentle with white fish.", 1],
  // ---- IPA
  ["ipa", "ing", FRIED, "Hoppy bitterness cuts through fried food.", 3],
  ["ipa", "ing", ["ground beef", "cheddar cheese"], "Hoppy pale ale with burgers and beefy, cheesy food.", 2],
  ["ipa", "cu", "indian", "Pale ale and curry go back a long way.", 2],
  ["ipa", "cu", "american", "Bar and diner food with a pale ale.", 1],
  // ---- dark beer
  ["dark_beer", "cat", "soup_stew", "Roasty stout with stews and chili.", 2],
  ["dark_beer", "ing", ["beef brisket", "chuck roast", "stew beef", "beef short ribs"], "Dark beer and slow-braised beef.", 2],
  ["dark_beer", "ing", ["oysters"], "Stout and oysters: an old pub pairing.", 2],
  ["dark_beer", "ing", ["bbq sauce"], "Porter and barbecue smoke.", 2],
  ["dark_beer", "ing", ["dark chocolate", "cocoa powder"], "Stout's coffee-chocolate notes with chocolate desserts.", 2],
  ["dark_beer", "cu", "british", "Pub food and a pint of stout or brown ale.", 2],
  // ---- dry cider
  ["dry_cider", "pro", "pork", "Apples and pork: cider is a natural match.", 3],
  ["dry_cider", "ing", ["cheddar cheese", "brie", "camembert"], "Cider with cheddar and soft cheeses.", 2],
  ["dry_cider", "cat", "board", "Crisp cider with a cheese board.", 2],
  ["dry_cider", "ing", TURKEY, "A gluten-free, crowd-friendly Thanksgiving drink.", 2],
  ["dry_cider", "cu", "british", "Ploughman's lunch and a cider.", 1],
  ["dry_cider", "cu", "french", "Normandy cider with crepes and galettes.", 1],
  // ---- alcohol-free sparkling wine
  ["na_sparkling", "cat", "appetizer", "Festive bubbles for starters, without the alcohol.", 2],
  ["na_sparkling", "cat", "board", "Bubbles to cut through cheese and cured meat.", 2],
  ["na_sparkling", "cat", "finger_food", "A celebratory alcohol-free pour for party food.", 2],
  ["na_sparkling", "cat", "breakfast", "Alcohol-free brunch bubbles.", 1],
  ["na_sparkling", "cat", "dessert", "Something festive with dessert.", 1],
  ["na_sparkling", "pro", "shellfish", "Crisp bubbles with shellfish.", 1],
  // ---- sparkling water: always fine
  ["sparkling_water", "cat", "dinner", "Bubbles and citrus refresh between bites of anything.", 1],
  ["sparkling_water", "cat", "lunch", "Bubbles and citrus refresh between bites of anything.", 1],
  ["sparkling_water", "cat", "appetizer", "Clean fizz for nibbles.", 1],
  ["sparkling_water", "cat", "board", "Clean fizz between cheeses.", 1],
  ["sparkling_water", "cat", "finger_food", "Clean fizz for party food.", 1],
  ["sparkling_water", "cat", "soup_stew", "A palate-refresher with soup.", 1],
  ["sparkling_water", "pro", "fish", "Seltzer and lemon with fish.", 1],
  ["sparkling_water", "ing", CHILI, "Cold bubbles and lime with spicy food.", 1],
  // ---- alcohol-free beer
  ["na_beer", "cu", "mexican", "A cold alcohol-free beer with tacos.", 2],
  ["na_beer", "ing", FRIED, "Beer flavor with wings and fries, minus the alcohol.", 2],
  ["na_beer", "ing", ["hot dogs", "bratwurst", "ground beef"], "Cookout food.", 1],
  ["na_beer", "cat", "finger_food", "An alcohol-free party beer.", 1],
  // ---- iced tea
  ["iced_tea", "ing", ["bbq sauce"], "Black iced tea with barbecue, Southern style.", 2],
  ["iced_tea", "cu", "japanese", "Green tea with Japanese food.", 2],
  ["iced_tea", "cu", "chinese", "Tea cuts richness in Chinese food.", 2],
  ["iced_tea", "cu", "american", "Iced tea with burgers and sandwiches.", 1],
  ["iced_tea", "cu", "thai", "Cold tea with Thai food.", 1],
  ["iced_tea", "cu", "indian", "Cold tea with curry.", 1],
  ["iced_tea", "pro", "poultry", "Iced tea and fried or grilled chicken.", 1],
  ["iced_tea", "cat", "lunch", "An easy lunch drink.", 1],

  // ---- drinks already in the library (batches 1-10)
  ["r:Mango Lassi", "cu", "indian", "Cool, creamy mango calms curry heat.", 3],
  ["r:Masala Chai", "cu", "indian", "Spiced tea with Indian snacks and sweets.", 2],
  ["r:Masala Chai", "cat", "dessert", "Chai with cookies and cake.", 1],
  ["r:Watermelon Agua Fresca", "cu", "mexican", "A taqueria cooler.", 2],
  ["r:Cinnamon Rice Horchata", "cu", "mexican", "Creamy horchata soothes spicy tacos.", 3],
  ["r:Vietnamese Iced Coffee", "cu", "vietnamese", "Strong, sweet coffee with banh mi.", 2],
  ["r:Hibiscus Iced Tea", "cu", "mexican", "Agua de jamaica with Mexican food.", 2],
  ["r:Hibiscus Iced Tea", "cu", "african", "Tart hibiscus is loved across West Africa.", 1],
  ["r:Fresh Squeezed Lemonade", "cu", "american", "Lemonade with cookout food.", 1],
  ["r:Fresh Squeezed Lemonade", "ing", ["chicken wings", "hot dogs"], "A classic with fried chicken and hot dogs.", 1],
  ["r:Sparkling Citrus Mocktail", "cat", "appetizer", "A bright alcohol-free starter drink.", 1],
  ["r:Sparkling Cranberry Lime Spritzer", "ing", TURKEY, "Cranberry for the holiday table.", 2],
  ["r:Real Hot Cocoa", "cat", "dessert", "Hot chocolate and cookies.", 1],
  ["r:Hot Spiced Apple Cider", "pro", "pork", "Apple and spice with roast pork.", 1],
  ["r:Hot Spiced Apple Cider", "cat", "dessert", "With pie and fall desserts.", 1],
  ["r:Iced Green Tea with Ginger", "cu", "japanese", "Green tea with Japanese food.", 2],
  ["r:Rhubarb Ginger Spritzer", "cat", "salad", "Tart and spring-like with salads.", 1],
  ["r:Cucumber Mint Limeade", "cu", "indian", "Cooling cucumber and mint with spice.", 1],
  ["r:Cold Brew Iced Coffee", "cat", "breakfast", "Coffee with breakfast.", 1],
];
