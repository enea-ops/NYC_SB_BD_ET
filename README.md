# Tote & Table: shop smarter, waste less

Built at **Supabase Builder Day NYC** (Dec 10, 2026).

Tote & Table is a market-list and pantry app where **recipes unlock as your shopping list grows**. It knows what is already in your pantry, tells you how to store each thing so it lasts, and ranks meals by what you already have. Plan breakfast, lunch, dinner and snacks for adults, kids, toddlers and infants, and let an AI chef invent meals from the fresh food you have.

## What it does

| | |
|---|---|
| 🧺 **Pantry** | Add anything you have. Items are grouped by where they live (fridge, freezer, counter, cupboard), each with a storage tip: how long it keeps and how to keep it fresh. |
| 🛒 **Market list** | Build your list from a 1,250-item catalog or type anything (new items get an aisle you pick). Grouped by store section, with storage tips. Tick an item when it's in your basket and it moves to the pantry. Shared live across the household. |
| 📖 **Recipes unlock** | Every recipe shows how much of it you already have (pantry) and will have (list). Sections: *Ready to cook*, *Unlocked by your list*, *Almost there*. One tap adds missing ingredients to the list; "Cooked it" uses up the matching pantry items. |
| 🔎 **Recipe library** | 643 recipes (492 originals, 32 store-bought quick meals among them, plus 28 adapted from USDA Team Nutrition and 91 from three NIH heart-healthy cookbooks) you can filter by meal type (breakfast to drinks and desserts, plus sides, soups, sauces, baking, freezer meals), name, prep and total time, skill level, who you're cooking for (infant stages to older adults, plus groups like picky eaters or athletes), diet, allergens, cuisine, cooking method, cost per serving, calories and protein, ingredient count, freezer-friendly and basic equipment. Pantry ranking still applies to every result. |
| 👶 **Infant recipes** | A separately reviewed category: each recipe has a minimum age, texture, choking and allergen notes, storage guidance and excluded foods. The database refuses infant recipes that use honey, added salt or added sugar below the safe age. |
| 🗓️ **Meal plan** | A 7-day planner by meal and audience (adults, kids, toddlers, infants). "Shop for this week" adds everything missing to the list. Any slot can be a night off instead: eating out, takeout, delivery or leftovers. |
| 🍜 **Eating out** | A household guide to good local places (neighborhood, cuisine, price, dishes worth ordering, notes), a log of meals out you can fill from a scanned receipt after checking it, and an opt-in spending summary. |
| ✨ **AI chef** | Suggests 3 meals that use up fresh pantry food first, with age-appropriate rules for little ones. Save any idea to your cookbook. |
| 📸 **Receipt / fridge scan** | Snap a receipt or your fridge; AI turns it into pantry items with shelf lives. |
| 🧊 **Storage tips** | 74 storage guides (fridge, freezer, counter or cupboard, how long, how to keep it fresh) written from USDA FoodKeeper, FoodSafety.gov and CDC infant-feeding guidance. Expiry dates and alerts are paused for now: the data and the job are kept, only hidden and unscheduled. |
| 🏠 **Households** | Share one pantry and list with a partner or roommates via an invite code. |

## Supabase products used

| Product | How |
|---|---|
| **Auth** | Email/password accounts (no guest access). A trigger gives every new user a household. |
| **Database + RLS** | Households, pantry, list, recipes, meal plan. Every table is protected by row-level security scoped to household membership. Matching logic (`recipe_matches`) runs in Postgres. |
| **Realtime** | `postgres_changes` on list, pantry, plan and alerts keeps every household member in sync. |
| **Edge Functions** | `ai-chef` calls Claude for recipe ideas and photo scanning, and `meal-receipt` reads restaurant and takeout receipts. Both act as the signed-in user so RLS still applies. |
| **Storage** | Private `receipts` bucket, one folder per household, with RLS policies. |
| **Cron** (`pg_cron`) | `pantry-expiry-sweep` (expiry alerts) is paused: unscheduled in migration 0019, function kept. Re-schedule it to bring alerts back. |

## Project layout

```
supabase/migrations/   schema, RLS, RPC functions, cron + storage, seed data
supabase/library/      recipe library source data (ingredients*.mjs, recipes*.mjs) and build.mjs, which generates the seed migrations
supabase/functions/ai-chef/   Edge Function (Deno) for AI suggestions and photo scanning
supabase/functions/meal-receipt/   Edge Function that reads restaurant, takeout and delivery receipts
web/                   React + Vite + TypeScript front end
```

## Recipe library

The recipe side is a normalized discovery and meal-planning database:

| Table | Holds |
|---|---|
| `recipes` | name, description, prep / cook / rest / active minutes, overnight flag, skill level, cuisine, cost per serving (tier derived), servings, freezer / make-ahead / leftovers, seasons, occasions, source and licensing |
| `meal_categories` + `recipe_meal_categories` | 6 primary (breakfast, lunch, dinner, snacks, drinks, desserts) and 10 secondary categories |
| `audiences` + `recipe_audiences` | 9 life stages (infant 0–5 months to 65+) and 10 groups (family-friendly, pregnancy, athletes…) |
| `recipe_ingredients`, `recipe_steps` | ingredients with quantity, note, optional flag and order; numbered steps |
| `ingredients` + `ingredient_allergens` | allergen (contains / may contain), animal product, added sugar, alcohol and infant minimum age per ingredient |
| `dietary_tags` + `recipe_diet_tags` | 19 tags. Most are **derived** from ingredients or nutrition (vegan, gluten-free, high-protein…), so they can't drift; a few are curated (Mediterranean) |
| `recipe_allergens` | extra recipe-level warnings beyond what ingredients imply |
| `recipe_nutrition` | per-serving calories, protein, carbs, fat, fiber, sugar, sodium (estimates) |
| `cooking_methods`, `equipment`, `cuisines` (+ join tables) | method, equipment (basic or not) and cuisine lookups |
| `recipe_infant_safety` | min age, texture, choking notes, allergen notes, added salt / sugar flags, excluded foods, prep and storage, what it was checked against |
| `recipe_sources` | publisher, license, whether it can be republished, attribution and share-alike rules |

`recipe_library` (a view) puts every derived fact on one row, and `recipe_matches(...)` combines the library filters with pantry ranking. `private.library_issues()` lists data problems (missing nutrition, infant recipes without a safety record or using an unsuitable ingredient, and so on); the seed migration fails if it finds any.

**Allergen filters are not a safety guarantee.** "Free from" hides recipes whose ingredients contain or may contain an allergen, and hides recipes with unreviewed ingredients (such as AI-created ones), but brands and kitchens vary. The app says so next to the filter.

**Licensing.** Seeded recipes are originals written for Tote & Table, plus 28 recipes adapted from USDA Team Nutrition's *Recipes for Healthy Kids Cookbook for Homes* (a U.S. government publication USDA says anyone may copy) and 91 from three National Heart, Lung, and Blood Institute cookbooks: *Keep the Beat Recipes: Deliciously Healthy Family Meals* (43), *Delicious Heart Healthy Latino Recipes / Platillos Latinos ¡Sabrosos y Saludables!* (25) and *Heart Healthy Home Cooking African American Style* (23) (public domain per NHLBI; credited to NHLBI, NIH and HHS, no photos or logos used). Batch 7's originals (`recipes_inspired.mjs`) cover dish styles that are popular right now on recipe sites and TV, written from scratch without copying or naming anyone's version. Those carry the source, credit line and a "modified" flag because the directions were rewritten. A trigger refuses any public catalog recipe whose source can't be republished, so content from commercial sites (Allrecipes, BBC Good Food…) can't be added by mistake. Batch 15 (`recipes_open.mjs`) adds 48 recipes adapted from openly licensed sites: 42 from Foodista (CC BY 4.0) and 6 from Opensource.com (CC BY-SA 4.0, so our versions of those are CC BY-SA 4.0 too). Each names its author and links to the original and the license. OpenStove, Make Better Food and RecipeDB are non-commercial (CC BY-NC-SA), so they aren't used. Batches 16 to 20 (`recipes_wikibooks1-17.mjs`, helper `wikibooks.mjs`) add 991 recipes adapted from the Wikibooks Cookbook: 194 from Africa, the Middle East, Eastern and Northern Europe, Malta and South Asia, then 195 from East and Southeast Asia, Latin America and the Caribbean, then 231 from the United States, Britain, Ireland, France, Italy and Spain, then 266 breads, breakfasts, soups, salads, sides, sauces and main dishes, then 105 desserts and drinks (with a few last mains). They are CC BY-SA 4.0, as the original pages require: each links its page, credits Wikibooks contributors and links the license, and no photos are used. A source for USDA MyPlate (public domain) is set up for future imports.

To add or edit recipes: change the files in `supabase/library/`, run `node supabase/library/build.mjs`, and apply the regenerated seed migrations (`20261215000007` to `20261215000010` for the first batch, `20261216000011` to `20261216000015` for the second). They upsert by title, so it is safe to re-run.

## Your own recipes and the catalog

Recipes > My recipes lets anyone write a recipe in the library's structure: ingredients in US measures (tsp, tbsp, cups, oz, lb or a count), steps with optional timers, prep, cook and waiting time kept separate, overnight recipes, skill level, who it's for, hand-picked diet tags (vegetarian, gluten-free and the allergens are still worked out from the ingredients), "may contain" warnings, and nutrition per serving including fiber, sugar, sodium and protein.

- A recipe lives in your household, so only your household sees it. It shows up in your recipe matches like any library recipe.
- Share with followers posts a copy to the Community feed (followers or everyone), using the same posts and audiences as the rest of the feed.
- Submit to catalog asks the author to confirm it is their own recipe and to accept the contributor terms (the exact text and version are stored with the submission). An app admin reviews a frozen snapshot in Recipes > Review queue, then approves it (a separate catalog copy, credited to the author under the `community` source) or sends it back with a note. Both sides get an in-app notification.
- Recipes tagged for babies need the same safety record as the seeded infant recipes, and the app refuses ingredients that aren't safe at the stated age (honey, salt and others). Approving an infant recipe also needs the admin to say what guidance they checked it against.
- Nothing can write to the catalog directly: `recipes` and its detail tables have no insert or update policies, and only `review_submission` (admin only) creates catalog rows. `supabase/tests/user_recipes_test.sql` checks this.

Add an admin in the SQL editor: `insert into private.app_admins(user_id) values ('<auth user id>');`

## Prepped & quick meals

- **Recipes → Quick meals** lists 59 original meals built around store-bought shortcuts: a rotisserie chicken (plus a bone broth from the carcass), the frozen aisle, oven-ready pans from the prepared foods case, the deli and hot bar, salad kits and fresh dough, and jars or pouches. Filter by store (Costco, Trader Joe's, Wegmans, Whole Foods, Aldi or any supermarket), by what a meal is built around, and by 20 minutes or less.
- Each card names its store-bought items and has **Add store items to list** (`add_hack_items_to_list`), plus optional "where to look" tips per store. They are ordinary recipes in the `store_shortcut` category, so they also rank by pantry coverage, show in the Library's category filter and can be planned.
- The recipe editor has a **Store-bought shortcut** section, so people can mark their own recipes as hacks; the hack travels with a catalog submission and is copied on approval.
- The recipes are our own, written around generic items ("frozen orange chicken"). Store names only say where an item is usually sold; the app says lineups change and that Tote & Table isn't affiliated with any store. A `prepared_foods` storage guide covers store-cooked food (fridge within 2 hours, 3 to 4 days, freeze 2 to 4 months).
- Data: `supabase/library/storehacks.mjs` → `node supabase/library/build.mjs` regenerates `20261218000041_store_meal_hacks_seed.sql`. Schema in `20261218000040_store_meal_hacks.sql`; checks in `supabase/tests/store_hacks_test.sql`.
- **Trader Joe's finds:** picking Trader Joe's shows a product finder with 111 products across the freezer, fresh and prepared, produce, bakery, cheese, dairy, dips and sauces, meat and plant-based, pantry, snacks and drinks. Each product stands for a generic catalog item (Mandarin Orange Chicken is "frozen orange chicken"); **Add** puts the generic item on the market list with the product name as its note (`add_market_product_to_list`). Typing a product name in the item search finds the generic item (product-name aliases). Meal cards list the matching products under "At Trader Joe's".
- 27 more shortcut meals use Trader Joe's items (soup dumpling noodle bowls, shawarma chicken platters, carne asada bowls, spinach artichoke dip pasta, green curry shrimp, halloumi bowls and more), and 41 new generic items were added to the catalog. Product names appear only as names; the descriptions are ours, there are no store photos or logos, and the lineup changes.
- **Stores are worked out, not hand-tagged:** `supabase/library/markets.mjs` lists which stores carry each store-bought item (for example, whole rotisserie chickens at Costco, Wegmans, Whole Foods and most supermarkets but not Trader Joe's or Aldi; Gold Pan oven-ready pans only at Wegmans). A meal shows under a store only when that store carries all of its store-bought items, and tips for other stores are dropped.
- Data: `supabase/library/storehacks_tj.mjs` → batch 8, `20261222000002_trader_joes_finds_seed.sql`. Schema in `20261222000001_market_products.sql`; checks in `supabase/tests/market_products_test.sql`.

## Community and events

- **Profiles are private by default.** A private profile is left out of search and suggestions. People find it by exact handle and ask to follow, and you approve each request. A public profile can be followed straight away.
- **Feed:** publish a recipe (one of yours, or write one), a copy of your market list, or a note, with tags, a neighborhood, a market, and an audience (followers or everyone). People can like posts, save a recipe to their own household, or add a list to their own market list.
- **Cooks like you:** suggests public profiles that share your diets, cuisines, markets and neighborhood. It also matches on who you cook for (kids, toddlers, infants), but only for people who turned that on.
- **Parties and potlucks:** a calendar, invites (to followers, people you follow, or your household), RSVPs, a dish sign-up where a dish can only be claimed once, chat for guests, an .ics "add to my calendar" file, and a button that puts your dishes on the market list.
- **Who can join an event:** the host makes a public page (`?p=<token>`) and picks fully open (anyone with the link is on the list right away), approve people (they ask, the host says yes or no), or invite only (the default; the page is just an announcement). Optional: a guest limit with a waitlist, one question for guests, and hiding how many are coming. Joining takes a name and an email, no account. People who are waiting live in `event_requests`, not on the guest list, so they can't see the details, the board or the chat (`supabase/migrations/20270116000001_event_access.sql`, checked by `supabase/tests/event_access_test.sql`).
- **Notifications are in-app only.** Follows, likes, invites, RSVPs, dish claims and event messages show up under the bell. Nothing is emailed or pushed.
- **Safety:** location is a neighborhood from a fixed NYC list, never an address. Block hides two people from each other everywhere. Reports go to `public.reports`, which you read in the Supabase dashboard.
- All of this is enforced in the database (`supabase/migrations/20261216000017_social.sql`). `supabase/tests/social_rls_test.sql` checks the privacy rules against a scratch database.

## Cooking profile, group meals and first-run setup

- **First-run setup:** new accounts get a short setup (cooking level, how many people they cook for, allergies and diet), a staples checklist that stocks the pantry in one tap, and a tour of each tab. Household has buttons to stock staples, take the tour or run setup again.
- **Cooking levels:** Beginner, Easy, Intermediate and Advanced, each explained in plain words. Recipes above your level say so and what makes them harder. With tips on, an open recipe shows a few tips from the next levels up that match its cooking methods (`web/src/cooking.ts`).
- **Scaling:** ingredient amounts scale to the number of people you cook for, or to the group you picked, and can be changed on any recipe.
- **Timing:** prep, cook and waiting time are shown separately. Overnight recipes say to start the day before, and long rests say to plan ahead.
- **Nutrition per serving:** calories, protein, carbs, fat, fiber, sugar, sodium and the salt it works out to.
- **Cooking for a group:** pick yourself, your household (plus family members without an account) or an event, and recipes are filtered to fit everyone's allergies and diets, pantry-ready first. `public.group_needs()` returns one combined list, never whose need is whose, and other people's needs only count when they leave sharing on. Cooking profiles are readable only by their owner; household diners only by that household (`supabase/migrations/20261217000001_cooking_profile.sql`, checked by `supabase/tests/cooking_profile_test.sql`).

## Eating out

Not every day is a cooking day (`supabase/migrations/20261218000001_eating_out.sql`, checked by `supabase/tests/eating_out_test.sql`).

- **Plan nights off:** "Not cooking" on any meal plan slot adds an eating out, takeout, delivery or leftovers block, optionally at one of your spots. Once the day comes, "Log it" turns it into a log entry.
- **My spots:** the household's own guide. Name, NYC neighborhood (no address or GPS), cuisine, kind of place, price, been or want to try, favorite, rating, dishes worth ordering, what it's good for and notes, with search and filters and a map search link. Only household members can see or change spots.
- **Meals out log:** where, when, which meal, dine in, takeout or delivery, how many people, what you had, rating and notes. "Scan a receipt" uploads the photo to the household's private receipts folder and the `meal-receipt` function reads the place, date, items and amounts; everything opens in the form to check and edit, and nothing is saved until you do.
- **Spending (opt-in):** off unless a person switches it on (`cooking_profiles.track_spending`). With it off, amounts aren't shown or saved from receipts. With it on: monthly total, per meal and per person, by dine in, takeout and delivery, top places and the last six months.
- **Sharing:** "Share" on a spot posts a Community snapshot (`publish_spot`) under the usual post privacy rules, with only the public facts: never notes, ratings or visits. Others can save it to their own spots as want to try (`save_shared_spot`).

## Install it on your iPhone

Tote & Table is an installable home-screen web app, so it opens full screen with its own icon and no App Store.

1. On your iPhone, open **Safari** and go to https://enea-ops.github.io/NYC_SB_BD_ET/
2. Tap the **Share** button (the square with an arrow; on iOS 26 it is under the **...** menu at the bottom right).
3. Scroll down and tap **Add to Home Screen**. Keep **Open as Web App** switched on if you see it.
4. Check the name says **Tote**, then tap **Add**.
5. Open Tote from your home screen and sign in once. You stay signed in from then on.

The app shell (pages, styles, icons, fonts) works offline. Your pantry, list and plan always load live from Supabase and are never cached by the service worker, so you never see another session's or stale household data. New deploys show up the next time you open the app with a connection.

Password reset links from email open in Safari, not the home-screen app (iOS keeps their sign-ins separate). Set the new password there, then sign in with it in the home-screen app.

PWA files live in `web/public/`: `manifest.webmanifest`, `sw.js` (offline shell), `icons/` (source `icon.svg`, PNGs for iOS and Android) and `splash/` (iPhone launch screens). Paths are relative, so the same build works on the GitHub Pages subpath or wrapped later with Capacitor (the service worker is skipped there).

## Run it locally

```bash
cd web
npm install
npm run dev
```

The app points at the hosted Builder Day project by default. To use your own project, copy `web/.env.example` to `web/.env` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then apply `supabase/migrations/*` and deploy `supabase/functions/ai-chef`.

### Enabling the AI features

Add an `ANTHROPIC_API_KEY` secret under **Edge Functions → Secrets** in the Supabase dashboard. Everything else works without it.

### Optional dashboard toggles for demos

- Keep **Authentication → Sign In / Providers → Allow anonymous sign-ins** off. Guest access was removed, and the database refuses anonymous sessions anyway.
- Turning off **Confirm email** lets new accounts sign in instantly.
