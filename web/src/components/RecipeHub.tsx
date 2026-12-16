import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase } from "../supabase";
import Recipes from "./Recipes";
import MyRecipes from "./MyRecipes";
import ReviewQueue from "./ReviewQueue";
import QuickMeals from "./QuickMeals";

export type RecipeView = "library" | "quick" | "mine" | "review";

// Recipes tab: the library, prepped & quick meals (store-bought shortcuts), your own recipes, and (for app admins) the catalog review queue.
export default function RecipeHub({ ctx, initial }: { ctx: Ctx; initial?: RecipeView | null }) {
  const [view, setView] = useState<RecipeView>(initial ?? "library");
  const [admin, setAdmin] = useState(false);
  useEffect(() => { supabase.rpc("am_i_admin").then(({ data }) => setAdmin(data === true)); }, []);
  useEffect(() => { if (initial) setView(initial); }, [initial]);

  const views: [RecipeView, string][] = [["library", "Library"], ["quick", "Quick meals"], ["mine", "My recipes"], ...(admin ? [["review", "Review queue"] as [RecipeView, string]] : [])];
  return (
    <>
      <div className="seg hub-seg" role="group" aria-label="Recipes">
        {views.map(([id, label]) => (
          <button type="button" key={id} className={view === id ? "on" : ""} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>
        ))}
      </div>
      {view === "library" && <Recipes ctx={ctx} />}
      {view === "quick" && <QuickMeals ctx={ctx} />}
      {view === "mine" && <MyRecipes ctx={ctx} />}
      {view === "review" && admin && <ReviewQueue ctx={ctx} />}
    </>
  );
}
