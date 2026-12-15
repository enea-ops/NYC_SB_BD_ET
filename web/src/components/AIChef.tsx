import { useState } from "react";
import type { Ctx } from "../App";
import { PageHead } from "./Figure";
import { supabase, errMsg, MEALS, AUDIENCES, MEAL_LABEL, AUDIENCE_LABEL, type Meal, type Audience } from "../supabase";

interface Idea {
  title: string; description: string; meal_type: Meal; audiences: Audience[]; minutes: number; servings: number;
  emoji: string; ingredients: { name: string; quantity: string }[]; steps: string[]; uses_expiring: string[]; why: string;
}

export default function AIChef({ ctx }: { ctx: Ctx }) {
  const [meal, setMeal] = useState<Meal>("dinner");
  const [aud, setAud] = useState<Audience>("adults");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setBusy(true); setIdeas([]); setSaved(new Set()); setError(null);
    try {
      const { data, error } = await supabase.functions.invoke("ai-chef", {
        body: { action: "suggest", household_id: ctx.householdId, meal_type: meal, audience: aud, notes },
      });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      setIdeas(data.recipes);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  async function save(i: number) {
    const { error } = await supabase.rpc("save_recipe", { p_household: ctx.householdId, p_recipe: ideas[i] });
    if (error) return ctx.toast(errMsg(error));
    setSaved(new Set([...saved, i])); ctx.toast("Saved to your cookbook. Find it in Recipes."); ctx.refresh();
  }

  return (
    <section>
      <PageHead title="AI chef" lede="Looks at your pantry (soonest-expiring first) and your market list, then invents meals that waste nothing." figure="Phosphor" label="A dot matrix playing a loop" tint="sat">
        <p className="small muted">Runs in a Supabase Edge Function.</p>
      </PageHead>
      <div className="tray chef">
        <h2>What are you cooking?</h2>
        <div className="chips" role="group" aria-label="Meal">{MEALS.map((m) => <button type="button" key={m} className={meal === m ? "chip on" : "chip"} aria-pressed={meal === m} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}</div>
        <div className="chips" role="group" aria-label="Who it is for">{AUDIENCES.map((a) => <button type="button" key={a} className={aud === a ? "chip on" : "chip"} aria-pressed={aud === a} onClick={() => setAud(a)}>{AUDIENCE_LABEL[a]}</button>)}</div>
        <input aria-label="Anything else?" placeholder="Anything else? e.g. vegetarian, under 20 minutes, no dairy" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button type="button" className="primary" onClick={ask} disabled={busy}>{busy ? "Cooking up ideas… (about 20 seconds)" : "Suggest meals"}</button>
        {error && <p className="note error" role="alert">{error}</p>}
      </div>
      <div className="recipes">
        {ideas.map((r, i) => (
          <div key={i} className={`recipe meal-${r.meal_type}`}>
            <div className="recipe-head">
              <div className="tile lg" aria-hidden="true">{r.emoji}</div>
              <div className="grow">
                <h3 className="name">{r.title}</h3>
                <div className="meta"><span className="cap">{r.meal_type}</span><span className="mono">{r.minutes} min</span><span>serves {r.servings}</span></div>
              </div>
            </div>
            <p className="small">{r.description}</p>
            {r.uses_expiring.length > 0 && <div className="uses"><b>Uses up:</b> {r.uses_expiring.join(", ")}</div>}
            <p className="small muted">{r.why}</p>
            <div className="detail">
              <ul>{r.ingredients.map((x) => <li key={x.name}>{x.name} <small className="muted">{x.quantity}</small></li>)}</ul>
              <ol>{r.steps.map((s, j) => <li key={j}>{s}</li>)}</ol>
            </div>
            <button type="button" className="sm primary" disabled={saved.has(i)} onClick={() => save(i)}>{saved.has(i) ? "Saved" : "Save to cookbook"}</button>
          </div>
        ))}
      </div>
    </section>
  );
}
