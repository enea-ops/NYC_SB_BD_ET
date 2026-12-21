import type { ScanRequest } from "./Scan";
import type { Ctx } from "../App";
import Recipes from "./Recipes";
import MyRecipes from "./MyRecipes";
import ReviewQueue from "./ReviewQueue";
import QuickMeals from "./QuickMeals";
import Drinks from "./Drinks";
import Bottles from "./Bottles";

export type RecipeView = "library" | "quick" | "drinks" | "bottles" | "mine" | "review";

// Recipes section: the library, prepped & quick meals (store-bought shortcuts), drinks, bottles (wine and spirits you keep), your own recipes, and (for app admins)
// the catalog review queue. The section bar above picks the view.
export default function RecipeHub({ ctx, view, admin, drinkFocus, scanReq }: { ctx: Ctx; view: RecipeView; admin: boolean; drinkFocus?: { title: string; at: number } | null; scanReq?: ScanRequest | null }) {
  return (
    <>
      {view === "library" && <Recipes ctx={ctx} />}
      {view === "quick" && <QuickMeals ctx={ctx} />}
      {view === "drinks" && <Drinks ctx={ctx} focus={drinkFocus} />}
      {view === "bottles" && <Bottles ctx={ctx} />}
      {view === "mine" && <MyRecipes ctx={ctx} scanReq={scanReq} />}
      {view === "review" && admin && <ReviewQueue ctx={ctx} />}
    </>
  );
}
