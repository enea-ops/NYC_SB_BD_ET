// Picky eaters: tips and tricks for toddlers and kids, written in our own words from public feeding guidance
// (AAP HealthyChildren.org, CDC, Children's Hospital of Philadelphia). General guidance, not medical advice.

export interface TipGroup { title: string; tips: string[] }

export const PICKY_LEDE =
  "Picky eating is very common from about age 1 to 5. Growth slows after the first birthday, so appetites drop, and toddlers are wary of new food by design. Most kids grow out of it with calm, steady exposure.";

export const PICKY_TIPS: TipGroup[] = [
  {
    title: "At the table",
    tips: [
      "You decide what, when and where food is served. Your child decides whether to eat and how much. Trust them to stop when full.",
      "Put one 'safe food' they usually eat on every plate, next to whatever is new.",
      "Serve small portions: a tablespoon per year of age is plenty to start. They can always ask for more.",
      "Eat together when you can and eat the new food yourself. Kids copy what they see more than what they're told.",
      "Keep meals to about 20 to 30 minutes, then clear the plate without comment.",
    ],
  },
  {
    title: "Trying new foods",
    tips: [
      "Expect to offer a new food 10 to 15 times before a child accepts it. A 'no' today is still progress.",
      "Start tiny: one pea-sized 'learning bite' next to favorites, with no rule that it has to be eaten.",
      "Build bridges: change one thing at a time from a food they like (same shape, color, dip or sauce).",
      "Let them touch, smell, lick and even spit out new food into a napkin. Exploring comes before eating.",
      "Serve dips (yogurt, hummus, ketchup, ranch) and sauce on the side, so they stay in control.",
    ],
  },
  {
    title: "Tricks that help",
    tips: [
      "Build-your-own meals (tacos, pizzas, bowls) and snack plates with foods in separate piles.",
      "Let kids help shop, wash, stir and pour. Food they helped make is far more likely to get tasted.",
      "Fun shapes and names help: 'trees' for broccoli, 'coins' for carrots, cookie-cutter sandwiches.",
      "Serve vegetables first, when they're hungriest, for example a few veggie sticks while dinner cooks.",
      "Blending veg into sauces adds nutrition, but also serve that vegetable where they can see it, and tell them it's in there.",
    ],
  },
  {
    title: "Things to avoid",
    tips: [
      "Pressure, bribes and 'one more bite' rules. They usually make kids eat less of the food, not more.",
      "Using dessert as a reward for eating vegetables: it teaches that vegetables are the price and dessert is the prize.",
      "Cooking separate 'kid meals' every night. Instead, make sure there's one thing they like in the family meal.",
      "All-day grazing and lots of milk or juice. Toddlers (1 to 2) need only about 16 to 24 oz of milk a day, and juice should be limited. Planned meals and snacks every 2 to 3 hours build appetite.",
      "Big reactions, good or bad, to what they eat. Keep the table relaxed and talk about other things.",
    ],
  },
];

export const PICKY_DOCTOR = {
  title: "When to check with your pediatrician",
  tips: [
    "They're losing weight, not growing as expected, or seem very tired.",
    "They gag, choke, cough or vomit often while eating, or meals are painful.",
    "They eat fewer than about 20 foods, or drop foods they used to eat and don't add new ones.",
    "They refuse a whole food group or texture (for example all fruit, or anything that isn't smooth).",
    "Mealtimes cause real distress for them or for your family.",
  ],
};

export const PICKY_SOURCES =
  "In our own words, from feeding guidance by the American Academy of Pediatrics (HealthyChildren.org), the CDC and Children's Hospital of Philadelphia. General information, not medical advice.";

export const TODDLER_SAFETY =
  "Under 4: cut round and firm foods (grapes, hot dogs, cherry tomatoes) lengthwise into small pieces, cook hard veg until soft, spread nut butters thinly, and keep kids seated while they eat.";
