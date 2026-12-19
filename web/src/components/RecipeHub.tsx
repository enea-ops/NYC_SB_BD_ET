import type { Ctx } from "../App";
import Recipes from "./Recipes";
import MyRecipes from "./MyRecipes";
import ReviewQueue from "./ReviewQueue";
import QuickMeals from "./QuickMeals";
import Drinks from "./Drinks";

export type RecipeView = "library" | "quick" | "drinks" | "mine" | "review";

// Recipes section: the library, prepped & quick meals (store-bought shortcuts), drinks, your own recipes, and (for app admins)
// the catalog review queue. The section bar above picks the view.
export default function RecipeHub({ ctx, view, admin, drinkFocus }: { ctx: Ctx; view: RecipeView; admin: boolean; drinkFocus?: { title: string; at: number } | null }) {
  return (
    <>
      {view === "library" && <Recipes ctx={ctx} />}
      {view === "quick" && <QuickMeals ctx={ctx} />}
      {view === "drinks" && <Drinks ctx={ctx} focus={drinkFocus} />}
      {view === "mine" && <MyRecipes ctx={ctx} />}
      {view === "review" && admin && <ReviewQueue ctx={ctx} />}
    </>
  );
}
