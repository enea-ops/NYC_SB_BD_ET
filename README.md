# Tote & Table: shop smarter, waste less

Built at **Supabase Builder Day NYC** (Dec 10, 2026).

Tote & Table is a market-list and pantry app where **recipes unlock as your shopping list grows**. It knows what is already in your pantry, when each item expires, and ranks meals that use up food before it goes bad. Plan breakfast, lunch, dinner and snacks for adults, kids, toddlers and infants, and let an AI chef invent meals from whatever is about to expire.

## What it does

| | |
|---|---|
| 🧺 **Pantry** | Add what you have. Expiry dates auto-fill from typical shelf life (berries ~4 days, eggs ~4 weeks, rice ~1 year) and are editable. Items are colour-coded by freshness. |
| 🛒 **Market list** | Build your list. Tick an item when it's in your basket and it moves to the pantry with its expiry date. Shared live across the household. |
| 📖 **Recipes unlock** | Every recipe shows how much of it you already have (pantry) and will have (list). Sections: *Ready to cook*, *Unlocked by your list*, *Almost there*. Recipes that use expiring food rank first. One tap adds missing ingredients to the list; "Cooked it" uses up the earliest-expiring items. |
| 🗓️ **Meal plan** | A 7-day planner by meal and audience (adults, kids, toddlers, infants). "Shop for this week" adds everything missing to the list. |
| ✨ **AI chef** | Suggests 3 meals that prioritise soon-to-expire food, with age-appropriate rules for little ones. Save any idea to your cookbook. |
| 📸 **Receipt / fridge scan** | Snap a receipt or your fridge; AI turns it into pantry items with shelf lives. |
| ⏰ **Expiry alerts** | A nightly job flags items expiring within 2 days. |
| 🏠 **Households** | Share one pantry and list with a partner or roommates via an invite code. |

## Supabase products used

| Product | How |
|---|---|
| **Auth** | Email/password and guest (anonymous) sign-in. A trigger gives every new user a household. |
| **Database + RLS** | Households, pantry, list, recipes, meal plan. Every table is protected by row-level security scoped to household membership. Matching logic (`recipe_matches`) runs in Postgres. |
| **Realtime** | `postgres_changes` on list, pantry, plan and alerts keeps every household member in sync. |
| **Edge Functions** | `ai-chef` calls Claude for recipe ideas and photo scanning, acting as the signed-in user so RLS still applies. |
| **Storage** | Private `receipts` bucket, one folder per household, with RLS policies. |
| **Cron** (`pg_cron`) | `pantry-expiry-sweep` runs daily at 12:00 UTC and writes expiry alerts. |

## Project layout

```
supabase/migrations/   schema, RLS, RPC functions, cron + storage, seed data (28 recipes, 63 ingredients)
supabase/functions/ai-chef/   Edge Function (Deno) for AI suggestions and photo scanning
web/                   React + Vite + TypeScript front end
```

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

- **Authentication → Sign In / Providers → Allow anonymous sign-ins** enables "Try it as a guest".
- Turning off **Confirm email** lets new accounts sign in instantly.
