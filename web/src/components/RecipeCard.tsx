import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, AUDIENCE_LABEL, MEALS, type RecipeMatch, type Meal, type Audience } from "../supabase";

interface Detail { steps: string[]; ingredients: { quantity: string | null; ingredients: { name: string; emoji: string } }[] }

export default function RecipeCard({ r, ctx }: { r: RecipeMatch; ctx: Ctx }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [planning, setPlanning] = useState(false);
  const [day, setDay] = useState(isoDate(new Date()));
  const [meal, setMeal] = useState<Meal>(r.meal_type);
  const [aud, setAud] = useState<Audience>(r.audiences[0]);

  async function toggle() {
    setOpen(!open);
    if (!detail) {
      const [{ data: rec }, { data: ing }] = await Promise.all([
        supabase.from("recipes").select("steps").eq("id", r.id).single(),
        supabase.from("recipe_ingredients").select("quantity, ingredients(name, emoji)").eq("recipe_id", r.id),
      ]);
      setDetail({ steps: rec?.steps ?? [], ingredients: (ing ?? []) as unknown as Detail["ingredients"] });
    }
  }

  async function addMissing() {
    const { data, error } = await supabase.rpc("add_missing_to_list", { p_household: ctx.householdId, p_recipe: r.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${data} item(s) to your market list` : "Nothing to add"); ctx.refresh();
  }

  async function cooked() {
    const { data, error } = await supabase.rpc("cook_recipe", { p_household: ctx.householdId, p_recipe: r.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Enjoy! Used up ${data} pantry item(s)`); ctx.refresh();
  }

  async function plan() {
    const { error } = await supabase.from("meal_plan").insert({ household_id: ctx.householdId, day, meal_type: meal, audience: aud, recipe_id: r.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Planned ${r.title}`); setPlanning(false); ctx.refresh();
  }

  const pct = Math.round(r.coverage * 100);
  const pantryPct = r.needed ? Math.round((r.in_pantry / r.needed) * 100) : 100;

  return (
    <div className={`recipe meal-${r.meal_type} ${r.ready_now ? "ready" : ""}`}>
      <div className="recipe-head" onClick={toggle}>
        <div className="tile lg" aria-hidden="true">{r.emoji}</div>
        <div className="grow">
          <h3 className="name">{r.title} {r.source === "ai" && <span className="pill ai">AI</span>}</h3>
          <div className="meta"><span className="cap">{r.meal_type}</span><span className="mono">{r.minutes} min</span><span>serves {r.servings}</span></div>
          <div className="tags">{r.audiences.map((a) => <span key={a} className="pill">{AUDIENCE_LABEL[a]}</span>)}</div>
        </div>
      </div>
      <div className="bar" title={`${r.in_pantry} in pantry, ${r.on_list} on list, of ${r.needed}`}>
        <div className="bar-pantry" style={{ width: `${pantryPct}%` }} />
        <div className="bar-list" style={{ width: `${pct - pantryPct}%` }} />
      </div>
      <div className="meta">
        {r.ready_now ? <span className="ready-text">Ready to cook now</span> : <span className="mono">{r.in_pantry + r.on_list}/{r.needed} ingredients{r.on_list ? ` (${r.on_list} on list)` : ""}</span>}
      </div>
      {r.uses_expiring.length > 0 && <div className="uses"><b>Uses up:</b> {r.uses_expiring.join(", ")}</div>}
      {r.missing.length > 0 && <div className="muted small">Need: {r.missing.join(", ")}</div>}
      <div className="row gap wrap">
        {r.ready_now && <button type="button" className="sm primary" onClick={cooked}>Cooked it</button>}
        {r.missing.length > 0 && <button type="button" className="sm" onClick={addMissing}>Add missing to list</button>}
        <button type="button" className="sm" aria-expanded={planning} onClick={() => setPlanning(!planning)}>Plan</button>
        <button type="button" className="sm ghost" aria-expanded={open} onClick={toggle}>{open ? "Hide" : "Recipe"}</button>
      </div>
      {planning && (
        <div className="plan-form">
          <input type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} />
          <select aria-label="Meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>{MEALS.map((m) => <option key={m}>{m}</option>)}</select>
          <select aria-label="Who it is for" value={aud} onChange={(e) => setAud(e.target.value as Audience)}>{r.audiences.map((a) => <option key={a}>{a}</option>)}</select>
          <button type="button" className="sm primary" onClick={plan}>Save</button>
        </div>
      )}
      {open && detail && (
        <div className="detail">
          <ul>{detail.ingredients.map((i) => <li key={i.ingredients.name}>{i.ingredients.emoji} {i.ingredients.name} {i.quantity && <small className="muted">{i.quantity}</small>}</li>)}</ul>
          <ol>{detail.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </div>
      )}
    </div>
  );
}
