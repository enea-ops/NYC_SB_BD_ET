import type { Ctx } from "../App";
import Recipes from "./Recipes";
import MyRecipes from "./MyRecipes";
import ReviewQueue from "./ReviewQueue";
import QuickMeals from "./QuickMeals";

export type RecipeView = "library" | "quick" | "mine" | "review";

// Recipes section: the library, prepped & quick meals (store-bought shortcuts), your own recipes, and (for app admins)
// the catalog review queue. The section bar above picks the view.
export default function RecipeHub({ ctx, view, admin }: { ctx: Ctx; view: RecipeView; admin: boolean }) {
  return (
    <>
      {view === "library" && <Recipes ctx={ctx} />}
      {view === "quick" && <QuickMeals ctx={ctx} />}
      {view === "mine" && <MyRecipes ctx={ctx} />}
      {view === "review" && admin && <ReviewQueue ctx={ctx} />}
    </>
  );
}
