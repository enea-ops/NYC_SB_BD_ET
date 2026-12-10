import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, MEALS, AUDIENCES, MEAL_LABEL, AUDIENCE_LABEL, type Meal, type Audience, type RecipeMatch } from "../supabase";
import RecipeCard from "./RecipeCard";

export default function Recipes({ ctx }: { ctx: Ctx }) {
  const [meal, setMeal] = useState<Meal | null>(null);
  const [aud, setAud] = useState<Audience | null>(null);
  const [rows, setRows] = useState<RecipeMatch[]>([]);

  useEffect(() => {
    supabase.rpc("recipe_matches", { p_household: ctx.householdId, p_meal_type: meal, p_audience: aud })
      .then(({ data }) => setRows((data ?? []) as RecipeMatch[]));
  }, [ctx.householdId, ctx.version, meal, aud]);

  const ready = rows.filter((r) => r.ready_now);
  const unlocked = rows.filter((r) => !r.ready_now && r.coverage >= 1);
  const close = rows.filter((r) => r.coverage < 1 && r.missing.length <= 2 && r.coverage > 0);
  const rest = rows.filter((r) => !ready.includes(r) && !unlocked.includes(r) && !close.includes(r));

  const Section = ({ title, hint, list }: { title: string; hint: string; list: RecipeMatch[] }) =>
    list.length ? (
      <>
        <h3 className="section">{title} <small>{hint}</small></h3>
        <div className="recipes">{list.map((r) => <RecipeCard key={r.id} r={r} ctx={ctx} />)}</div>
      </>
    ) : null;

  return (
    <section>
      <div className="chips">
        <button className={!meal ? "chip on" : "chip"} onClick={() => setMeal(null)}>All meals</button>
        {MEALS.map((m) => <button key={m} className={meal === m ? "chip on" : "chip"} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}
      </div>
      <div className="chips">
        <button className={!aud ? "chip on" : "chip"} onClick={() => setAud(null)}>Everyone</button>
        {AUDIENCES.map((a) => <button key={a} className={aud === a ? "chip on" : "chip"} onClick={() => setAud(a)}>{AUDIENCE_LABEL[a]}</button>)}
      </div>
      <p className="hint"><span className="sw pantry" /> in pantry <span className="sw list" /> on your list. Recipes that use food about to expire rank first.</p>
      <Section title="✅ Ready to cook" hint="everything is in your pantry" list={ready} />
      <Section title="🔓 Unlocked by your list" hint="cookable once you shop" list={unlocked} />
      <Section title="🤏 Almost there" hint="1 or 2 items away" list={close} />
      <Section title="📖 More ideas" hint="" list={rest} />
    </section>
  );
}
