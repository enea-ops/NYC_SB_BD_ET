import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, MEALS, AUDIENCES, MEAL_LABEL, AUDIENCE_LABEL, type Meal, type Audience, type RecipeMatch } from "../supabase";
import RecipeCard from "./RecipeCard";
import { PageHead } from "./Figure";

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
        <div className="section"><h2>{title}</h2>{hint && <small>{hint}</small>}</div>
        <div className="recipes">{list.map((r) => <RecipeCard key={r.id} r={r} ctx={ctx} />)}</div>
      </>
    ) : null;

  return (
    <section>
      <PageHead title="Recipes" lede="Ranked by what you already have and what’s about to expire." figure="Riffle" label="A tray of recipe cards; the one under the pointer stands up" tint="wed">
        <div className="summary">
          <div className="figure signal"><b>{ready.length}</b><span>ready to cook</span></div>
          <div className="figure"><b>{unlocked.length}</b><span>once you shop</span></div>
          <div className="figure"><b>{close.length}</b><span>almost there</span></div>
        </div>
      </PageHead>
      <div className="filters">
        <div className="chips" role="group" aria-label="Meal">
          <button type="button" className={!meal ? "chip on" : "chip"} aria-pressed={!meal} onClick={() => setMeal(null)}>All meals</button>
          {MEALS.map((m) => <button type="button" key={m} className={meal === m ? "chip on" : "chip"} aria-pressed={meal === m} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}
        </div>
        <div className="chips" role="group" aria-label="Who it is for">
          <button type="button" className={!aud ? "chip on" : "chip"} aria-pressed={!aud} onClick={() => setAud(null)}>Everyone</button>
          {AUDIENCES.map((a) => <button type="button" key={a} className={aud === a ? "chip on" : "chip"} aria-pressed={aud === a} onClick={() => setAud(a)}>{AUDIENCE_LABEL[a]}</button>)}
        </div>
      </div>
      <p className="hint legend"><span className="sw pantry" /> In pantry <span className="sw sw-list" /> On your list. Recipes that use food about to expire rank first.</p>
      <Section title="Ready to cook" hint="Everything is in your pantry" list={ready} />
      <Section title="Unlocked by your list" hint="Cookable once you shop" list={unlocked} />
      <Section title="Almost there" hint="1 or 2 items away" list={close} />
      <Section title="More ideas" hint="" list={rest} />
    </section>
  );
}
