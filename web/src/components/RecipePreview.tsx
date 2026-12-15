import type { RecipePayload } from "./RecipeEditor";
import { labelOf, fmtMinutes, SKILL_LABEL, TEXTURE_LABEL, type Taxonomy } from "../library";

// Read-only view of a recipe payload: used for the review queue and for the author's own preview.
export default function RecipePreview({ p, tax }: { p: RecipePayload; tax: Taxonomy | null }) {
  const nut = p.nutrition ?? {};
  const facts: [string, string][] = [
    ["Prep", fmtMinutes(p.prep ?? 0)], ["Cook", fmtMinutes(p.cook ?? 0)],
    ...(p.rest ? [["Waiting", fmtMinutes(p.rest)] as [string, string]] : []),
    ["Skill", SKILL_LABEL[p.skill] ?? p.skill], ["Serves", String(p.servings ?? "")],
  ];
  return (
    <div className="recipe-preview">
      {p.description && <p>{p.description}</p>}
      <dl className="pv-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="mono">{v}</dd></div>)}
        {p.overnight && <div><dt>Timing</dt><dd>Overnight</dd></div>}
      </dl>
      <p className="small muted">
        {[...(p.categories.length ? [] : [p.meal_type]), ...p.categories.map((c) => labelOf(tax?.categories, c)), p.cuisine && labelOf(tax?.cuisines, p.cuisine)].filter(Boolean).join(" · ")}
        {p.stages.length > 0 && <><br />For: {p.stages.map((x) => labelOf(tax?.audiences, x)).join(", ")}</>}
        {p.diets.length > 0 && <><br />Also fits: {p.diets.map((x) => labelOf(tax?.diets, x)).join(", ")}</>}
        {p.extra_allergens.length > 0 && <><br />May contain: {p.extra_allergens.map((a) => labelOf(tax?.allergens, a.allergen)).join(", ")}</>}
      </p>
      <h3>Ingredients</h3>
      <ul className="preview-list">
        {p.ingredients.map((i, k) => <li key={k}><span className="mono">{i.quantity ?? ""}</span> {i.name}{i.note ? `, ${i.note}` : ""}{i.optional ? " (optional)" : ""}</li>)}
      </ul>
      <h3>Steps</h3>
      <ol className="preview-list">
        {p.steps.map((st, k) => <li key={k}>{st.text}{st.timer ? <span className="small muted mono"> · {st.timer} min</span> : null}</li>)}
      </ol>
      {Object.values(nut).some((v) => v != null) && (
        <p className="small mono">
          Per serving: {[["calories", " kcal"], ["protein_g", " g protein"], ["carbs_g", " g carbs"], ["fat_g", " g fat"], ["fiber_g", " g fiber"], ["sugar_g", " g sugar"], ["sodium_mg", " mg sodium"]]
            .filter(([k]) => nut[k] != null).map(([k, u]) => `${nut[k]}${u}`).join(", ")}
        </p>
      )}
      {p.infant && (
        <div className="safety">
          <b>Infant safety</b>
          <p className="small">From {p.infant.min_age} months, {TEXTURE_LABEL[p.infant.texture] ?? p.infant.texture}. Choking: {p.infant.choking}
            {p.infant.allergens ? ` Allergens: ${p.infant.allergens}` : ""} Storage: {p.infant.storage}
            {p.infant.exclude.length ? ` Leave out: ${p.infant.exclude.join(", ")}.` : ""}</p>
        </div>
      )}
      {p.storage && <p className="small">Storage: {p.storage}</p>}
      {p.allergy_note && <p className="small">Allergy note: {p.allergy_note}</p>}
    </div>
  );
}
