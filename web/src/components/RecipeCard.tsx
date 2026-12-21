import { useMemo, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, AUDIENCE_LABEL, type RecipeMatch, type Audience } from "../supabase";
import { labelOf, SKILL_LABEL, COST_LABEL, TEXTURE_LABEL, type Taxonomy } from "../library";
import { scaleQuantity, timeParts, tipsFor, tierIndex, saltGrams, TIER_INFO, type Skill } from "../cooking";
import { Stepper } from "./Onboarding";
import { HACK_CATEGORY } from "../hacks";
import { useSeasonal, seasonState, STATE_LABEL, STATE_HINT } from "../seasonal";
import { DrinkPairings } from "./DrinkPairings";
import CookMode, { hasSavedRun } from "./CookMode";
import { usePhoto, addRecipePhoto, removeRecipePhoto } from "../photos";
import ShareLink from "./ShareLink";
import LicenseLink from "./LicenseLink";
import { shortDate } from "../expiry";

// recipe_matches plus sugar, which the Recipes tab reads from recipe_library
export type CardRecipe = RecipeMatch & { sugar_g?: number | null };

interface Detail {
  steps: { text: string; timer: number | null }[];
  ingredients: { quantity: string | null; note: string | null; optional: boolean; ingredients: { name: string; emoji: string } }[];
  storage: string | null; allergy_note: string | null; source_url: string | null;
}

// Diet tags worth showing on the card face (the rest are in the detail view)
const TRICK = "Picky-eater trick: ";
const HEADLINE_DIETS = ["vegan", "vegetarian", "gluten_free", "dairy_free", "high_protein", "high_fiber", "keto", "no_added_sugar"];

// A pantry item the recipe uses, and what the cook says is left of it
interface CookRow { id: string; name: string; quantity: string | null; staple: boolean; optional: boolean; use: "all" | "some" | "none"; left: string }

// How long a cooked recipe stays off the ranked list (cook_recipe sets the same)
export const COOKED_HIDE_DAYS = 7;
// save_leftovers takes 1 to 24 portions
const MAX_LEFTOVERS = 24;

// extra: shown under the card head (the Quick meals view puts the store-bought details there)
// hideable: offer "Hide" (the Recipes tab keeps hidden recipes in their own section)
// inSeason: when a season filter is on, the produce in this recipe that peaks then
export default function RecipeCard({ r, ctx, tax, serves, extra, hideable, inSeason }: { r: CardRecipe; ctx: Ctx; tax: Taxonomy | null; serves: number; extra?: React.ReactNode; hideable?: boolean; inSeason?: string[] }) {
  const seasonal = useSeasonal();
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<number | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [planned, setPlanned] = useState(false);
  const [cookRows, setCookRows] = useState<CookRow[] | null>(null);
  const [saving, setSaving] = useState(false);
  // Extra portions to keep, and whether to put them on tomorrow's lunch
  const [leftovers, setLeftovers] = useState(0);
  const [lunch, setLunch] = useState(true);
  const photo = usePhoto(ctx.householdId, r.id);
  const [cookPhoto, setCookPhoto] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [cooking, setCooking] = useState(false);
  // Timers left running in cook mode before a reload or the phone closing the app
  const resumable = useMemo(() => hasSavedRun(`recipe-${r.id}`), [r.id, cooking]);

  async function toggle() {
    setOpen(!open);
    await loadDetail();
  }

  // Cook mode needs the steps and ingredients, which load the first time the recipe opens.
  async function cookMode() {
    const d = await loadDetail();
    if (!d) return;
    if (!d.steps.length) return ctx.toast("This recipe has no steps to cook from.");
    setCooking(true);
  }

  async function loadDetail(): Promise<Detail | null> {
    if (detail) return detail;
    const [{ data: rec }, { data: steps }, { data: ing }] = await Promise.all([
      supabase.from("recipes").select("steps, storage_notes, allergy_note, source_url").eq("id", r.id).single(),
      supabase.from("recipe_steps").select("instruction, timer_minutes").eq("recipe_id", r.id).order("position"),
      supabase.from("recipe_ingredients").select("quantity, note, optional, ingredients(name, emoji)").eq("recipe_id", r.id).order("position"),
    ]);
    if (!rec && !steps?.length) { ctx.toast("Couldn't load this recipe. Try again."); return null; }
    const d: Detail = {
      steps: steps?.length ? steps.map((s) => ({ text: s.instruction as string, timer: (s.timer_minutes as number | null) ?? null }))
        : ((rec?.steps ?? []) as string[]).map((t) => ({ text: t, timer: null })),
      ingredients: (ing ?? []) as unknown as Detail["ingredients"],
      storage: rec?.storage_notes ?? null, allergy_note: rec?.allergy_note ?? null, source_url: rec?.source_url ?? null,
    };
    setDetail(d);
    return d;
  }

  async function addMissing() {
    const { data, error } = await supabase.rpc("add_missing_to_list", { p_household: ctx.householdId, p_recipe: r.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${data} item(s) to your market list` : "Nothing to add"); ctx.refresh();
  }

  // "Cooked it" asks what's left of each pantry item the recipe uses before taking anything out
  async function startCook() {
    if (cookRows) { setCookRows(null); return; }
    const { data: ri, error } = await supabase.from("recipe_ingredients").select("ingredient_id, optional").eq("recipe_id", r.id);
    if (error) return ctx.toast(errMsg(error));
    const opt = new Map((ri ?? []).map((x) => [x.ingredient_id as number, x.optional as boolean]));
    const { data: items, error: e2 } = opt.size
      ? await supabase.from("pantry_items").select("id, quantity, ingredient_id, created_at, ingredients(name, staple)")
        .eq("household_id", ctx.householdId).in("ingredient_id", [...opt.keys()]).order("created_at")
      : { data: [], error: null };
    if (e2) return ctx.toast(errMsg(e2));
    // A first guess at what's left over: the batch made (the amounts picked, or the whole recipe) minus the
    // household's usual servings. People fix it with the stepper.
    const guess = Math.max(0, Math.min(MAX_LEFTOVERS, Math.round((people ?? r.servings ?? 0) - serves)));
    setLeftovers(guess); setLunch(guess > 0);
    setCookRows(((items ?? []) as unknown as { id: string; quantity: string | null; ingredient_id: number; ingredients: { name: string; staple: boolean } }[])
      .map((p) => {
        const staple = p.ingredients.staple, optional = !!opt.get(p.ingredient_id);
        // Staples (oil, salt, spices) and optional extras usually aren't used up
        return { id: p.id, name: p.ingredients.name, quantity: p.quantity, staple, optional, use: staple || optional ? "none" : "all", left: "" } as CookRow;
      }));
  }

  const setRow = (id: string, patch: Partial<CookRow>) => setCookRows((rows) => rows && rows.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  async function cooked() {
    if (!cookRows) return;
    const used = cookRows.filter((x) => x.use === "all" || (x.use === "some" && x.left.trim()))
      .map((x) => ({ id: x.id, left: x.use === "some" ? x.left.trim() : null }));
    setSaving(true);
    const { data, error } = await supabase.rpc("cook_recipe", { p_household: ctx.householdId, p_recipe: r.id, p_used: used });
    if (error) { setSaving(false); return ctx.toast(errMsg(error)); }
    const kept = used.length - (data as number);
    let saved = "";
    if (leftovers > 0) {
      const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
      const { data: lo, error: le } = await supabase.rpc("save_leftovers", {
        p_household: ctx.householdId, p_recipe: r.id, p_portions: leftovers, p_lunch: lunch ? isoDate(tomorrow) : null });
      if (le) ctx.toast(`Cooked, but the leftovers didn't save: ${errMsg(le)}`);
      else {
        const due = (lo as { expires_on: string }).expires_on;
        saved = ` ${leftovers} portion${leftovers === 1 ? "" : "s"} in the pantry, use by ${shortDate(due)}${lunch ? ", on tomorrow's lunch" : ""}.`;
      }
    }
    setSaving(false);
    ctx.toast(`Cooked ${r.title}. ${data ? `Used up ${data} item${data === 1 ? "" : "s"}` : "Nothing used up"}${kept ? `, updated ${kept}` : ""}.${saved} Off your list for a week.`);
    // A photo of how it turned out goes up before the card leaves the list
    if (cookPhoto) {
      try { await addRecipePhoto(ctx.householdId, r.id, cookPhoto, photo?.own ? photo.path : undefined); }
      catch (err) { ctx.toast(`Cooked, but the photo didn't save: ${errMsg(err)}`); }
    }
    setCookRows(null); setCookPhoto(null); ctx.refresh();
  }

  async function photoPicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    if (cookRows) { setCookPhoto(file); return; }  // saved with "Done"
    setUploading(true);
    try {
      await addRecipePhoto(ctx.householdId, r.id, file, photo?.own ? photo.path : undefined);
      ctx.toast(`Added your photo of ${r.title}`);
    } catch (err) { ctx.toast(errMsg(err)); }
    setUploading(false);
  }

  async function removePhoto() {
    if (!photo?.own || !photo.path) return;
    try { await removeRecipePhoto(ctx.householdId, r.id, photo.path); ctx.toast("Removed your photo"); }
    catch (err) { ctx.toast(errMsg(err)); }
  }

  async function hide() {
    const { error } = await supabase.from("recipe_hides").upsert({ household_id: ctx.householdId, recipe_id: r.id, hidden_until: null }, { onConflict: "household_id,recipe_id" });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Hid ${r.title}. Find it under Cooked and hidden.`); ctx.refresh();
  }

  // "Plan" drops the recipe into the meal plan's tray; people drag it onto a day and meal there.
  async function plan() {
    const audience: Audience = r.audiences.includes("adults") ? "adults" : r.audiences[0] ?? "adults";
    const { error } = await supabase.from("meal_plan").insert({ household_id: ctx.householdId, day: null, meal_type: null, audience, recipe_id: r.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Added ${r.title} to your meal plan. Drag it onto a day there.`); setPlanned(true); ctx.refresh();
  }

  const pct = Math.round(r.coverage * 100);
  const pantryPct = r.needed ? Math.round((r.in_pantry / r.needed) * 100) : 100;
  const parts = timeParts(r);
  const planAhead = r.overnight || r.rest_minutes >= 120;
  const me = ctx.cooking.skill_level;
  const stretch = tierIndex(r.skill_level) - tierIndex(me);
  const forPeople = people ?? serves;
  const factor = r.servings ? forPeople / r.servings : 1;
  const tips = ctx.cooking.show_tips ? tipsFor(me, r.methods ?? []) : [];
  const diets = (r.diet_tags ?? []).filter((d) => HEADLINE_DIETS.includes(d)).slice(0, 3);
  const inf = r.infant_safety;

  return (
    <div className={`recipe meal-${r.meal_type} ${r.ready_now ? "ready" : ""}`}>
      <div className="recipe-head" onClick={toggle}>
        {photo && !open && <img className="recipe-thumb" src={photo.url} alt="" loading="lazy" decoding="async" />}
        <div className="grow">
          <h3 className="name">{r.title} {r.source === "ai" && <span className="pill ai">AI</span>}</h3>
          <div className="meta">
            {parts.map((p) => <span key={p.label} className={`mono ${p.wait ? "wait" : ""}`}>{p.label} {p.value}</span>)}
            <span className={stretch > 0 ? "stretch" : ""} title={stretch > 0 ? `Above your level (${TIER_INFO[me].label})` : undefined}>{SKILL_LABEL[r.skill_level] ?? r.skill_level}</span>
            {r.cuisine && <span>{labelOf(tax?.cuisines, r.cuisine)}</span>}
            {r.cost_tier && <span className="mono" title={`About $${r.cost_per_serving} per serving (estimate)`}>{COST_LABEL[r.cost_tier].split(" ")[0]}</span>}
            <span>serves {r.servings}</span>
          </div>
          <div className="tags">
            {inf ? <span className="pill infant">From {inf.min_age_months} months · {TEXTURE_LABEL[inf.texture] ?? inf.texture}</span>
              : r.audiences.map((a) => <span key={a} className="pill">{AUDIENCE_LABEL[a]}</span>)}
            {diets.map((d) => <span key={d} className="pill diet">{labelOf(tax?.diets, d)}</span>)}
            {planAhead && <span className="pill plan-ahead">{r.overnight ? "Start the day before" : "Plan ahead"}</span>}
            {r.freezer_friendly && <span className="pill">Freezer-friendly</span>}
            {inSeason && inSeason.length > 0 && <span className="pill season" title="Produce at its best this season">In season: {inSeason.slice(0, 3).join(", ")}{inSeason.length > 3 ? ` +${inSeason.length - 3}` : ""}</span>}
            {!extra && r.categories?.includes(HACK_CATEGORY) && <span className="pill hack">Store shortcut</span>}
          </div>
        </div>
      </div>
      {extra}
      <div className="bar" title={`${r.in_pantry} in pantry, ${r.on_list} on list, of ${r.needed}`}>
        <div className="bar-pantry" style={{ width: `${pantryPct}%` }} />
        <div className="bar-list" style={{ width: `${pct - pantryPct}%` }} />
      </div>
      <div className="meta">
        {r.ready_now ? <span className="ready-text">Ready to cook now</span> : <span className="mono">{r.in_pantry + r.on_list}/{r.needed} ingredients{r.on_list ? ` (${r.on_list} on list)` : ""}</span>}
        {r.calories != null && (
          <span className="mono nutri-line" title="Per serving, estimated">
            {r.calories} kcal · {r.protein_g} g protein · {r.fiber_g} g fiber{r.sugar_g != null ? ` · ${r.sugar_g} g sugar` : ""} · {r.sodium_mg} mg sodium
          </span>
        )}
      </div>
      {r.uses_expiring?.length > 0 && <div className="small uses-soon"><b>Uses up soon:</b> {r.uses_expiring.join(", ")}</div>}
      {r.missing.length > 0 && <div className="muted small">Need: {r.missing.join(", ")}</div>}
      {(r.allergens?.length > 0 || r.may_contain?.length > 0) && (
        <div className="small allergen-line">
          {r.allergens.length > 0 && <span><b>Contains:</b> {r.allergens.map((a) => labelOf(tax?.allergens, a)).join(", ")}</span>}
          {r.may_contain.length > 0 && <span className="muted"><b>May contain:</b> {r.may_contain.map((a) => labelOf(tax?.allergens, a)).join(", ")}</span>}
        </div>
      )}
      {r.allergen_data_complete === false && <div className="muted small">Allergen info not reviewed for every ingredient.</div>}
      <div className="row gap wrap">
        {r.ready_now && <button type="button" className="sm primary" aria-expanded={!!cookRows} onClick={startCook}>Cooked it</button>}
        {r.missing.length > 0 && <button type="button" className="sm" onClick={addMissing}>Add missing to list</button>}
        <button type="button" className="sm" onClick={plan}>{planned ? "Plan again" : "Plan"}</button>
        {planned && <button type="button" className="sm link" onClick={() => ctx.go("plan")}>Open meal plan</button>}
        <button type="button" className="sm ghost" aria-expanded={open} onClick={toggle}>{open ? "Close recipe" : "Recipe"}</button>
        <button type="button" className={`sm ${resumable && !cooking ? "primary" : "ghost"}`} onClick={cookMode} title="Big text, one step at a time, timers, screen stays on">
          {resumable && !cooking ? "Back to cook mode (timer running)" : "Cook mode"}</button>
        {hideable && <button type="button" className="sm ghost" title="Take this recipe off your list" onClick={hide}>Hide</button>}
        <ShareLink ctx={ctx} target={{ kind: "recipe", recipeId: r.id, title: r.title }} />
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={photoPicked} />
      {cookRows && (
        <div className="cook-form" role="group" aria-label="What you used">
          <b>What's left in the pantry?</b>
          {cookRows.length === 0 && <p className="muted small">This one only uses staples, so nothing comes out of your pantry.</p>}
          {cookRows.map((x) => (
            <div key={x.id} className="cook-row">
              <span className="grow">{x.name}{x.quantity && <small className="muted mono"> {x.quantity}</small>}{x.staple && <small className="muted"> staple</small>}{x.optional && <small className="muted"> optional</small>}</span>
              <select aria-label={`${x.name}: what's left`} value={x.use} onChange={(e) => setRow(x.id, { use: e.target.value as CookRow["use"] })}>
                <option value="all">Used it all</option>
                <option value="some">Some left</option>
                <option value="none">Didn't use it</option>
              </select>
              {x.use === "some" && <input className="amount" aria-label={`${x.name}: amount left`} placeholder={x.quantity ? `of ${x.quantity}` : "how much"} value={x.left} maxLength={40} onChange={(e) => setRow(x.id, { left: e.target.value })} />}
            </div>
          ))}
          <div className="cook-leftovers" role="group" aria-label="Leftovers">
            <span className="grow"><b>Leftover portions</b> <small className="muted">Extras go in your pantry with their own use-by date. Cooked food keeps 3 to 4 days in the fridge.</small></span>
            <Stepper value={leftovers} min={0} max={MAX_LEFTOVERS} label="leftover portions" onChange={(n) => { setLeftovers(n); if (n > 0 && leftovers === 0) setLunch(true); }} />
            {leftovers > 0 && (
              <label className="lunch-check"><input type="checkbox" checked={lunch} onChange={(e) => setLunch(e.target.checked)} /> Have it for lunch tomorrow</label>
            )}
          </div>
          <div className="cook-photo">
            <span className="grow">{cookPhoto ? <>Photo ready: <b>{cookPhoto.name}</b>. It saves when you tap Done.</> : "How did it turn out? Add a photo for your household (optional)."}</span>
            <button type="button" className="sm" onClick={() => fileRef.current?.click()}>{cookPhoto ? "Pick another" : "Add a photo"}</button>
            {cookPhoto && <button type="button" className="sm ghost" onClick={() => setCookPhoto(null)}>No photo</button>}
          </div>
          <p className="muted small">It moves off your list for {COOKED_HIDE_DAYS} days. Used-up staples go back on your market list.</p>
          <div className="row gap">
            <button type="button" className="sm primary" disabled={saving} onClick={cooked}>Done</button>
            <button type="button" className="sm ghost" onClick={() => { setCookRows(null); setCookPhoto(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {cooking && detail && (
        <CookMode title={r.title} steps={detail.steps} saveKey={`recipe-${r.id}`}
          ingredients={detail.ingredients.map((i) => ({ name: i.ingredients.name, quantity: scaleQuantity(i.quantity, factor), note: i.note, optional: i.optional }))}
          servingsNote={`Amounts for ${forPeople} ${forPeople === 1 ? "person" : "people"}`}
          onClose={() => setCooking(false)}
          onCooked={r.ready_now ? () => { setCooking(false); if (!cookRows) startCook(); } : undefined} />
      )}
      {open && detail && (
        <div className="detail">
          {photo && (
            <figure className="recipe-photo">
              <img src={photo.url} alt={`${r.title}${photo.own ? ", your photo" : ""}`} decoding="async" />
              <figcaption className="muted small">
                {photo.own ? "Your household's photo"
                  : <>Photo{photo.credit ? `: ${photo.credit}` : ""}{photo.license ? ` · ${photo.license}` : ""}{photo.source && <> · <a href={photo.source} target="_blank" rel="noreferrer">source</a></>}. Shows the dish, not necessarily this exact recipe.</>}
              </figcaption>
            </figure>
          )}
          <div className="row gap photo-actions">
            <button type="button" className="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Adding..." : photo?.own ? "Change your photo" : "Add your photo"}</button>
            {photo?.own && <button type="button" className="sm ghost" onClick={removePhoto}>Remove your photo</button>}
          </div>
          {r.description && <p className="muted">{r.description}</p>}
          <dl className="timing" aria-label="Time">
            {parts.map((p) => <div key={p.label} className={p.wait ? "wait" : ""}><dt>{p.label}</dt><dd className="mono">{p.value}</dd></div>)}
            {!r.overnight && <div><dt>Total</dt><dd className="mono">{r.minutes} min</dd></div>}
          </dl>
          {r.overnight && <p className="plan-note"><b>Start the day before.</b> Do the prep ({r.prep_minutes} min) the evening before; it then sits overnight{r.cook_minutes ? ` and needs ${r.cook_minutes} min of cooking the next day` : " and is ready in the morning"}.</p>}
          {!r.overnight && r.rest_minutes >= 120 && <p className="plan-note"><b>Plan ahead.</b> After the hands-on part it needs {Math.round(r.rest_minutes / 60)} hours to rest, chill or marinate.</p>}
          {stretch > 0 && (
            <p className="plan-note"><b>{SKILL_LABEL[r.skill_level]} recipe, {stretch === 1 ? "one level" : `${stretch} levels`} above your setting.</b> {TIER_INFO[r.skill_level as Skill]?.recipes} Read it through before you start.</p>
          )}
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
          <div className="row gap scale-row">
            <span>Amounts for</span>
            <Stepper value={forPeople} min={1} max={48} label="people" onChange={setPeople} />
            <span className="muted small">{forPeople === r.servings ? "as written" : `recipe serves ${r.servings}`}</span>
          </div>
          <ul>{detail.ingredients.map((i) => (
            <li key={i.ingredients.name}>{i.ingredients.name} {i.quantity && <small className="muted mono">{scaleQuantity(i.quantity, factor)}</small>}
              {i.note && <small className="muted"> ({i.note})</small>}{i.optional && <small className="muted"> optional</small>}
              {!seasonal.get(i.ingredients.name)?.basic && <SeasonTag state={seasonState(seasonal.get(i.ingredients.name))} />}</li>
          ))}</ul>
          {factor !== 1 && <p className="muted small">Amounts like "to taste" aren't scaled. Cooking times stay about the same; larger batches may need a bigger pan or a few extra minutes.</p>}
          {detail.steps.length > 0 && (
            <div className="row gap cook-mode-row">
              <button type="button" className="sm primary" onClick={() => setCooking(true)}>Start cook mode</button>
              <span className="muted small">Big text, one step at a time, timers, and the screen stays on.</span>
            </div>
          )}
          <ol>{detail.steps.map(({ text: s }, i) => s.startsWith(TRICK)
            ? <li key={i} className="picky-trick"><b>Picky-eater trick:</b> {s.slice(TRICK.length)}</li>
            : <li key={i}>{s}</li>)}</ol>
          {tips.length > 0 && (
            <div className="tips">
              <b>Tips from the next level up</b>
              <ul>{tips.map((t) => <li key={t.text}><span className="pill">{TIER_INFO[t.tier].label}</span> {t.text}</li>)}</ul>
            </div>
          )}
          {r.calories != null && (
            <dl className="nutrition" aria-label="Nutrition per serving (estimate)">
              <div><dt>kcal</dt><dd>{r.calories}</dd></div>
              <div><dt>Protein</dt><dd>{r.protein_g} g</dd></div>
              <div><dt>Carbs</dt><dd>{r.carbs_g} g</dd></div>
              <div><dt>Fat</dt><dd>{r.fat_g} g</dd></div>
              <div><dt>Fiber</dt><dd>{r.fiber_g} g</dd></div>
              {r.sugar_g != null && <div><dt>Sugar</dt><dd>{r.sugar_g} g</dd></div>}
              <div><dt>Sodium</dt><dd>{r.sodium_mg} mg</dd></div>
              {r.sodium_mg != null && <div><dt>Salt</dt><dd>{saltGrams(r.sodium_mg)} g</dd></div>}
            </dl>
          )}
          {r.calories != null && <p className="muted">Per serving, estimated. Salt is worked out from sodium. Adults are advised to keep sodium under 2,300 mg a day.</p>}
          {r.diet_tags?.length > 0 && <div className="tags">{r.diet_tags.map((d) => <span key={d} className="pill diet">{labelOf(tax?.diets, d)}</span>)}</div>}
          <p className="muted">
            {r.methods?.length > 0 && <>Method: {r.methods.map((m) => labelOf(tax?.methods, m)).join(", ")}. </>}
            {r.equipment?.length > 0 && <>Equipment: {r.equipment.map((e) => labelOf(tax?.equipment, e)).join(", ")}. </>}
            {r.keeps_days != null && <>Leftovers: {r.keeps_days === 0 ? "best eaten fresh" : `keep ${r.keeps_days} day${r.keeps_days === 1 ? "" : "s"} in the fridge`}. </>}
          </p>
          {!r.categories?.includes("drink") && <DrinkPairings recipeId={r.id} ctx={ctx} />}
          {detail.storage && <p className="muted">Storage: {detail.storage}</p>}
          {detail.allergy_note && <p><b>Allergy note:</b> {detail.allergy_note}</p>}
          {r.source_name && (
            <p className="muted">Source: {detail.source_url ? <a href={detail.source_url} target="_blank" rel="noreferrer">{r.source_name}</a> : r.source_name}
              {r.license && <> · <LicenseLink license={r.license} /></>}{r.attribution ? ` · ${r.attribution}` : ""}</p>
          )}
        </div>
      )}
    </div>
  );
}

// Small tag beside an ingredient that is in season this month
export function SeasonTag({ state }: { state: ReturnType<typeof seasonState> }) {
  if (!state) return null;
  return <small className={`season-tag ${state}`} title={STATE_HINT[state]}> {STATE_LABEL[state]}</small>;
}
