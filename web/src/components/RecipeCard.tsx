import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, AUDIENCE_LABEL, MEALS, type RecipeMatch, type Meal, type Audience } from "../supabase";
import { labelOf, fmtMinutes, SKILL_LABEL, COST_LABEL, TEXTURE_LABEL, type Taxonomy } from "../library";

interface Detail {
  steps: string[];
  ingredients: { quantity: string | null; note: string | null; optional: boolean; ingredients: { name: string; emoji: string } }[];
  storage: string | null; allergy_note: string | null; source_url: string | null;
}

// Diet tags worth showing on the card face (the rest are in the detail view)
const HEADLINE_DIETS = ["vegan", "vegetarian", "gluten_free", "dairy_free", "high_protein", "high_fiber", "keto", "no_added_sugar"];

export default function RecipeCard({ r, ctx, tax }: { r: RecipeMatch; ctx: Ctx; tax: Taxonomy | null }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [planning, setPlanning] = useState(false);
  const [day, setDay] = useState(isoDate(new Date()));
  const [meal, setMeal] = useState<Meal>(r.meal_type);
  const [aud, setAud] = useState<Audience>(r.audiences[0] ?? "adults");

  async function toggle() {
    setOpen(!open);
    if (!detail) {
      const [{ data: rec }, { data: steps }, { data: ing }] = await Promise.all([
        supabase.from("recipes").select("steps, storage_notes, allergy_note, source_url").eq("id", r.id).single(),
        supabase.from("recipe_steps").select("instruction").eq("recipe_id", r.id).order("position"),
        supabase.from("recipe_ingredients").select("quantity, note, optional, ingredients(name, emoji)").eq("recipe_id", r.id).order("position"),
      ]);
      setDetail({
        steps: steps?.length ? steps.map((s) => s.instruction as string) : (rec?.steps ?? []),
        ingredients: (ing ?? []) as unknown as Detail["ingredients"],
        storage: rec?.storage_notes ?? null, allergy_note: rec?.allergy_note ?? null, source_url: rec?.source_url ?? null,
      });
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
  const time = r.overnight
    ? `${fmtMinutes(r.active_minutes)} active, then overnight`
    : `${fmtMinutes(r.prep_minutes)} prep · ${fmtMinutes(r.cook_minutes)} cook${r.rest_minutes ? ` · ${fmtMinutes(r.rest_minutes)} rest` : ""}`;
  const diets = (r.diet_tags ?? []).filter((d) => HEADLINE_DIETS.includes(d)).slice(0, 3);
  const inf = r.infant_safety;

  return (
    <div className={`recipe meal-${r.meal_type} ${r.ready_now ? "ready" : ""}`}>
      <div className="recipe-head" onClick={toggle}>
        <div className="tile lg" aria-hidden="true">{r.emoji}</div>
        <div className="grow">
          <h3 className="name">{r.title} {r.source === "ai" && <span className="pill ai">AI</span>}</h3>
          <div className="meta">
            <span className="mono">{r.overnight ? "Overnight" : fmtMinutes(r.minutes)}</span>
            <span>{SKILL_LABEL[r.skill_level] ?? r.skill_level}</span>
            {r.cuisine && <span>{labelOf(tax?.cuisines, r.cuisine)}</span>}
            {r.cost_tier && <span className="mono" title={`About $${r.cost_per_serving} per serving (estimate)`}>{COST_LABEL[r.cost_tier].split(" ")[0]}</span>}
            <span>serves {r.servings}</span>
          </div>
          <div className="tags">
            {inf ? <span className="pill infant">From {inf.min_age_months} months · {TEXTURE_LABEL[inf.texture] ?? inf.texture}</span>
              : r.audiences.map((a) => <span key={a} className="pill">{AUDIENCE_LABEL[a]}</span>)}
            {diets.map((d) => <span key={d} className="pill diet">{labelOf(tax?.diets, d)}</span>)}
            {r.freezer_friendly && <span className="pill">Freezer-friendly</span>}
          </div>
        </div>
      </div>
      <div className="bar" title={`${r.in_pantry} in pantry, ${r.on_list} on list, of ${r.needed}`}>
        <div className="bar-pantry" style={{ width: `${pantryPct}%` }} />
        <div className="bar-list" style={{ width: `${pct - pantryPct}%` }} />
      </div>
      <div className="meta">
        {r.ready_now ? <span className="ready-text">Ready to cook now</span> : <span className="mono">{r.in_pantry + r.on_list}/{r.needed} ingredients{r.on_list ? ` (${r.on_list} on list)` : ""}</span>}
        {r.calories != null && <span className="mono">{r.calories} kcal · {r.protein_g} g protein</span>}
      </div>
      {r.uses_expiring.length > 0 && <div className="uses"><b>Uses up:</b> {r.uses_expiring.join(", ")}</div>}
      {r.missing.length > 0 && <div className="muted small">Need: {r.missing.join(", ")}</div>}
      {(r.allergens?.length > 0 || r.may_contain?.length > 0) && (
        <div className="small allergen-line">
          {r.allergens.length > 0 && <span><b>Contains:</b> {r.allergens.map((a) => labelOf(tax?.allergens, a)).join(", ")}</span>}
          {r.may_contain.length > 0 && <span className="muted"><b>May contain:</b> {r.may_contain.map((a) => labelOf(tax?.allergens, a)).join(", ")}</span>}
        </div>
      )}
      {r.allergen_data_complete === false && <div className="muted small">Allergen info not reviewed for every ingredient.</div>}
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
          <p className="muted"><span className="mono">{time}</span>{r.description ? ` · ${r.description}` : ""}</p>
          {inf && (
            <div className="safety">
              <b>Infant safety · from {inf.min_age_months} months · {TEXTURE_LABEL[inf.texture] ?? inf.texture}</b>
              <div><b>Choking:</b> {inf.choking_notes}</div>
              {inf.allergen_notes && <div><b>Allergens:</b> {inf.allergen_notes}</div>}
              <div><b>No added salt or sugar.</b> Never include: {inf.excluded_foods.join(", ")}.</div>
              <div><b>Storage:</b> {inf.prep_storage}</div>
              <div className="muted">Checked against {inf.reviewed_against}. Not medical advice; ask your pediatrician.</div>
            </div>
          )}
          <ul>{detail.ingredients.map((i) => (
            <li key={i.ingredients.name}>{i.ingredients.name} {i.quantity && <small className="muted mono">{i.quantity}</small>}
              {i.note && <small className="muted"> ({i.note})</small>}{i.optional && <small className="muted"> optional</small>}</li>
          ))}</ul>
          <ol>{detail.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {r.calories != null && (
            <dl className="nutrition" aria-label="Nutrition per serving (estimate)">
              <div><dt>kcal</dt><dd>{r.calories}</dd></div>
              <div><dt>Protein</dt><dd>{r.protein_g} g</dd></div>
              <div><dt>Carbs</dt><dd>{r.carbs_g} g</dd></div>
              <div><dt>Fat</dt><dd>{r.fat_g} g</dd></div>
              <div><dt>Fiber</dt><dd>{r.fiber_g} g</dd></div>
              <div><dt>Sodium</dt><dd>{r.sodium_mg} mg</dd></div>
            </dl>
          )}
          {r.calories != null && <p className="muted">Per serving, estimated.</p>}
          {r.diet_tags?.length > 0 && <div className="tags">{r.diet_tags.map((d) => <span key={d} className="pill diet">{labelOf(tax?.diets, d)}</span>)}</div>}
          <p className="muted">
            {r.methods?.length > 0 && <>Method: {r.methods.map((m) => labelOf(tax?.methods, m)).join(", ")}. </>}
            {r.equipment?.length > 0 && <>Equipment: {r.equipment.map((e) => labelOf(tax?.equipment, e)).join(", ")}. </>}
            {r.keeps_days != null && <>Leftovers: {r.keeps_days === 0 ? "best eaten fresh" : `keep ${r.keeps_days} day${r.keeps_days === 1 ? "" : "s"} in the fridge`}. </>}
          </p>
          {detail.storage && <p className="muted">Storage: {detail.storage}</p>}
          {detail.allergy_note && <p><b>Allergy note:</b> {detail.allergy_note}</p>}
          {r.source_name && (
            <p className="muted">Source: {detail.source_url ? <a href={detail.source_url} target="_blank" rel="noreferrer">{r.source_name}</a> : r.source_name}
              {r.license ? ` · ${r.license}` : ""}{r.attribution ? ` · ${r.attribution}` : ""}</p>
          )}
        </div>
      )}
    </div>
  );
}
