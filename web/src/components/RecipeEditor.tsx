import { useEffect, useMemo, useState } from "react";
import ItemSearch from "./ItemSearch";
import type { Ctx } from "../App";
import { supabase, errMsg, MEALS, MEAL_LABEL } from "../supabase";
import { useTaxonomy, SKILLS, SKILL_LABEL, SKILL_HINT, TEXTURE_LABEL, fmtMinutes } from "../library";
import { UNITS, UNIT_GROUP_LABEL, defaultUnit, formatQuantity, parseQuantity } from "../units";
import { HACK_CATEGORY, useHackLookups, type HackPayload } from "../hacks";
import type { ImportDraft, RecipeSource } from "./ImportRecipe";
import PantryCheck from "./PantryCheck";

// The recipe shape the database reads and writes (private.recipe_payload / private.write_recipe).
export interface RecipePayload {
  title: string; description: string | null; meal_type: string; servings: number | null;
  prep: number | null; cook: number | null; rest: number | null; active: number | null; overnight: boolean;
  skill: string; cuisine: string | null; cost: number | null; freezer: boolean; make_ahead: boolean;
  keeps_days: number | null; storage: string | null; allergy_note: string | null;
  categories: string[]; stages: string[]; diets: string[]; methods: string[]; equipment: string[];
  extra_allergens: { allergen: string; level: string; note?: string | null }[];
  ingredients: { ingredient_id?: number | null; name: string; quantity: string | null; note: string | null; optional: boolean }[];
  steps: { text: string; timer: number | null }[];
  nutrition: Record<string, number | null> | null;
  infant: { min_age: number; texture: string; choking: string; allergens: string | null; storage: string; exclude: string[] } | null;
  hack?: HackPayload | null;  // store-bought shortcut details (Prepped & quick meals)
}

interface IngRow { key: number; ingredient_id: number | null; idName: string; name: string; amount: string; unit: string; note: string; optional: boolean }
interface StepRow { key: number; text: string; timer: string }

const NUTRIENTS: [string, string, string][] = [
  ["calories", "Calories", "kcal"], ["protein_g", "Protein", "g"], ["carbs_g", "Carbohydrates", "g"], ["fat_g", "Fat", "g"],
  ["fiber_g", "Fiber", "g"], ["sugar_g", "Sugar", "g"], ["sodium_mg", "Sodium (salt)", "mg"],
];
const INFANT_STAGES = ["infant_6_8", "infant_9_11"];

let seq = 1;
const ingRow = (p: Partial<IngRow> = {}): IngRow => ({ key: seq++, ingredient_id: null, idName: "", name: "", amount: "", unit: "", note: "", optional: false, ...p });
const stepRow = (text = "", timer = ""): StepRow => ({ key: seq++, text, timer });
const n = (v: string) => (v.trim() === "" ? null : Number(v));
const s = (v: number | null | undefined) => (v == null ? "" : String(v));

// draft: a recipe read from a website, social post, photos or a PDF (ImportRecipe). It is saved as an imported recipe,
// private to the household, with its source credited.
export default function RecipeEditor({ ctx, recipeId, onDone, startAsHack = false, draft = null }: { ctx: Ctx; recipeId: number | null; onDone: (savedId: number | null) => void; startAsHack?: boolean; draft?: ImportDraft | null }) {
  const tax = useTaxonomy();
  const look = useHackLookups();
  const [loading, setLoading] = useState(recipeId !== null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [meal, setMeal] = useState("dinner");
  const [servings, setServings] = useState("4");
  const [prep, setPrep] = useState(""); const [cook, setCook] = useState(""); const [rest, setRest] = useState(""); const [active, setActive] = useState("");
  const [overnight, setOvernight] = useState(false);
  const [skill, setSkill] = useState("easy");
  const [cuisine, setCuisine] = useState("");
  const [cost, setCost] = useState("");
  const [categories, setCategories] = useState<string[]>([]);
  const [stages, setStages] = useState<string[]>(["adult_18_64"]);
  const [diets, setDiets] = useState<string[]>([]);
  const [methods, setMethods] = useState<string[]>([]);
  const [equipment, setEquipment] = useState<string[]>([]);
  const [mayContain, setMayContain] = useState<string[]>([]);
  const [allergyNote, setAllergyNote] = useState("");
  const [freezer, setFreezer] = useState(false); const [makeAhead, setMakeAhead] = useState(false);
  const [keeps, setKeeps] = useState(""); const [storage, setStorage] = useState("");
  const [ings, setIngs] = useState<IngRow[]>([ingRow(), ingRow(), ingRow()]);
  const [steps, setSteps] = useState<StepRow[]>([stepRow(), stepRow()]);
  const [nut, setNut] = useState<Record<string, string>>({});
  const [inf, setInf] = useState({ min_age: "6", texture: "puree", choking: "", allergens: "", storage: "", exclude: "" });
  const [hackOn, setHackOn] = useState(startAsHack);
  const [hack, setHack] = useState<HackPayload>({ base: "", markets: ["any_supermarket"], store_items: [], market_tips: {}, note: null });
  // Imported recipes: where it's from. null = not an imported recipe.
  const [source, setSource] = useState<{ url: string; name: string; author: string } | null>(
    draft ? { url: draft.source.url ?? "", name: draft.source.name ?? "", author: draft.source.author ?? "" } : null);

  function fill(p: RecipePayload) {
    setTitle(p.title); setDescription(p.description ?? ""); setMeal(p.meal_type); setServings(s(p.servings));
    setPrep(s(p.prep)); setCook(s(p.cook)); setRest(p.rest ? String(p.rest) : ""); setActive(s(p.active)); setOvernight(p.overnight);
    setSkill(p.skill); setCuisine(p.cuisine ?? ""); setCost(s(p.cost));
    setCategories(p.categories); setStages(p.stages); setDiets(p.diets); setMethods(p.methods); setEquipment(p.equipment);
    setMayContain(p.extra_allergens.map((a) => a.allergen)); setAllergyNote(p.allergy_note ?? "");
    setFreezer(p.freezer); setMakeAhead(p.make_ahead); setKeeps(s(p.keeps_days)); setStorage(p.storage ?? "");
    setIngs(p.ingredients.map((i) => ({ ...ingRow(), ingredient_id: i.ingredient_id ?? null, idName: i.name, name: i.name, ...parseQuantity(i.quantity), note: i.note ?? "", optional: i.optional })));
    setSteps(p.steps.length ? p.steps.map((x) => stepRow(x.text, s(x.timer))) : [stepRow()]);
    setNut(Object.fromEntries(Object.entries(p.nutrition ?? {}).map(([k, v]) => [k, s(v)])));
    if (p.hack) { setHackOn(true); setHack({ ...p.hack, market_tips: p.hack.market_tips ?? {} }); }
    if (p.infant) setInf({ min_age: String(p.infant.min_age), texture: p.infant.texture, choking: p.infant.choking, allergens: p.infant.allergens ?? "", storage: p.infant.storage, exclude: p.infant.exclude.join(", ") });
  }

  useEffect(() => { if (draft) fill(draft.recipe); }, [draft]);

  useEffect(() => {
    if (recipeId === null) return;
    supabase.rpc("get_recipe_for_edit", { p_id: recipeId }).then(({ data, error }) => {
      setLoading(false);
      if (error || !data) { setError(error ? errMsg(error) : "Recipe not found"); return; }
      fill(data as RecipePayload);
    });
    supabase.from("recipes").select("source_id, source_url, attribution, source_author").eq("id", recipeId).maybeSingle().then(({ data }) => {
      const r = data as { source_id: string | null; source_url: string | null; attribution: string | null; source_author: string | null } | null;
      if (r?.source_id === "imported") setSource({ url: r.source_url ?? "", name: r.attribution ?? "", author: r.source_author ?? "" });
    });
  }, [recipeId]);

  const forBabies = stages.some((x) => INFANT_STAGES.includes(x));
  const total = (n(prep) ?? 0) + (n(cook) ?? 0) + (n(rest) ?? 0);
  const pickDiets = useMemo(() => tax?.diets.filter((d) => !d.derived) ?? [], [tax]);
  const autoDiets = useMemo(() => tax?.diets.filter((d) => d.derived).map((d) => d.label) ?? [], [tax]);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // For "you already have 7 of 10" on an import: recomputed as names are fixed below.
  const checkKey = ings.map((r) => `${r.name.trim().toLowerCase()}|${r.optional ? 1 : 0}`).join("\n");
  const checkNames = useMemo(() => ings.map((r) => ({ name: r.name, optional: r.optional })), [checkKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setIng = (key: number, patch: Partial<IngRow>) => setIngs((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const setStep = (key: number, patch: Partial<StepRow>) => setSteps((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = <T,>(list: T[], i: number, d: number) => { const c = [...list]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c; };

  function payload(): RecipePayload {
    const nutrition = Object.fromEntries(NUTRIENTS.map(([k]) => [k, n(nut[k] ?? "")]));
    const cats = categories.filter((c) => c !== HACK_CATEGORY);
    const ingNames = new Set(ings.map((r) => r.name.trim().toLowerCase()).filter(Boolean));
    return {
      title: title.trim(), description: description.trim() || null, meal_type: meal, servings: n(servings),
      prep: n(prep), cook: n(cook), rest: n(rest), active: n(active), overnight, skill, cuisine: cuisine || null, cost: n(cost),
      freezer, make_ahead: makeAhead, keeps_days: n(keeps), storage: storage.trim() || null, allergy_note: allergyNote.trim() || null,
      categories: hackOn ? [...cats, HACK_CATEGORY] : cats, stages, diets, methods, equipment,
      extra_allergens: mayContain.map((a) => ({ allergen: a, level: "may_contain" })),
      ingredients: ings.filter((r) => r.name.trim()).map((r) => ({
        ingredient_id: r.ingredient_id && r.name.trim().toLowerCase() === r.idName ? r.ingredient_id : null,
        name: r.name.trim().toLowerCase(), quantity: formatQuantity(r.amount, r.unit) || null, note: r.note.trim() || null, optional: r.optional,
      })),
      steps: steps.filter((r) => r.text.trim()).map((r) => ({ text: r.text.trim(), timer: n(r.timer) })),
      nutrition: Object.values(nutrition).some((v) => v !== null) ? nutrition : null,
      infant: forBabies ? {
        min_age: Number(inf.min_age), texture: inf.texture, choking: inf.choking.trim(), allergens: inf.allergens.trim() || null,
        storage: inf.storage.trim(), exclude: inf.exclude.split(",").map((x) => x.trim()).filter(Boolean),
      } : null,
      hack: hackOn ? {
        base: hack.base, markets: hack.markets, note: hack.note?.trim() || null,
        store_items: hack.store_items.filter((x) => ingNames.has(x)),
        market_tips: Object.fromEntries(Object.entries(hack.market_tips).filter(([k, v]) => hack.markets.includes(k) && v.trim())),
      } : null,
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (hackOn && !hack.base) { setError("Pick what the shortcut is built around"); return; }
    if (hackOn && !payload().hack?.store_items.length) { setError("Tick at least one store-bought ingredient for the shortcut"); return; }
    const src: RecipeSource | null = source && { url: source.url.trim() || null, name: source.name.trim() || null, author: source.author.trim() || null };
    if (src && !src.url && !src.name) { setError("Say where the recipe is from: a website, book or person"); return; }
    if (src?.url && !/^https?:\/\/\S+/i.test(src.url)) { setError("The source link must start with http:// or https://"); return; }
    setBusy(true); setError(null);
    const { data, error } = draft && recipeId === null
      ? await supabase.rpc("import_my_recipe", { p_household: ctx.householdId, p_recipe: payload(), p_source: src })
      : await supabase.rpc("upsert_my_recipe", { p_household: ctx.householdId, p_recipe: payload(), p_id: recipeId });
    if (!error && src && recipeId !== null) {
      const { error: e2 } = await supabase.rpc("set_my_recipe_source", { p_recipe: recipeId, p_source: src, p_own: false });
      if (e2) { setBusy(false); setError(errMsg(e2)); return; }
    }
    setBusy(false);
    if (error) { setError(errMsg(error)); return; }
    ctx.toast(draft ? "Imported to your household's recipes" : recipeId ? "Recipe saved" : "Recipe added to your household");
    ctx.refresh();
    onDone(data as number);
  }

  if (loading) return <p className="hint">Loading recipe…</p>;

  const chipGroup = (label: string, opts: { slug: string; label: string }[], list: string[], set: (v: string[]) => void) => (
    <>
      <div className="filter-label">{label}</div>
      <div className="chips" role="group" aria-label={label}>
        {opts.map((o) => <button type="button" key={o.slug} className={list.includes(o.slug) ? "chip on" : "chip"} aria-pressed={list.includes(o.slug)} onClick={() => toggle(list, set, o.slug)}>{o.label}</button>)}
      </div>
    </>
  );

  return (
    <form className="tray recipe-editor" onSubmit={save} noValidate>
      <div className="row gap wrap">
        <h2 className="grow">{recipeId ? "Edit recipe" : draft ? "Check the imported recipe" : startAsHack ? "New shortcut meal" : "New recipe"}</h2>
        <button type="button" className="ghost sm" onClick={() => onDone(null)}>Cancel</button>
      </div>
      {source
        ? <p className="hint">{draft ? "Here's what we read. Check the amounts and steps against the original, fix anything that's off, then save. " : ""}Imported recipes are only visible to your household and keep a credit to where they came from.</p>
        : <p className="hint">Saved recipes are only visible to your household. You can share them with your followers or submit them to the main catalog afterwards.</p>}
      {draft && <PantryCheck ctx={ctx} ingredients={checkNames} />}
      {draft && draft.warnings.length > 0 && (
        <div className="note import-warnings" role="status"><b>Worth checking</b><ul>{draft.warnings.map((w) => <li key={w}>{w}</li>)}</ul></div>
      )}

      {source && (
        <fieldset className="editor-block">
          <legend>Where it's from</legend>
          <div className="filter-grid">
            <label>Website, book or person<input maxLength={120} value={source.name} onChange={(e) => setSource({ ...source, name: e.target.value })} placeholder="Example Kitchen" /></label>
            <label>Recipe by<input maxLength={120} value={source.author} onChange={(e) => setSource({ ...source, author: e.target.value })} placeholder="Optional" /></label>
          </div>
          <label className="field">Link<input type="url" maxLength={500} value={source.url} onChange={(e) => setSource({ ...source, url: e.target.value })} placeholder="Optional: https://…" /></label>
          {source.url && /^https?:\/\//i.test(source.url) && <p className="hint"><a href={source.url} target="_blank" rel="noreferrer">Open the original</a> to compare.</p>}
        </fieldset>
      )}

      <fieldset className="editor-block">
        <legend>The basics</legend>
        <label className="field">Name<input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Grandma's red lentil soup" /></label>
        <label className="field">Short description<textarea rows={2} maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What it is and why you make it" /></label>
        <div className="filter-grid">
          <label>Meal<select value={meal} onChange={(e) => setMeal(e.target.value)}>{MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select></label>
          <label>Servings<input type="number" inputMode="numeric" min={1} max={50} value={servings} onChange={(e) => setServings(e.target.value)} /></label>
          <label>Cuisine<select value={cuisine} onChange={(e) => setCuisine(e.target.value)}><option value="">Not set</option>{tax?.cuisines.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></label>
          <label>Cost per serving ($)<input type="number" inputMode="decimal" min={0} step="0.25" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="Optional" /></label>
        </div>
        {tax && chipGroup("Categories", tax.categories.filter((c) => c.slug !== meal && c.slug !== HACK_CATEGORY), categories, setCategories)}
      </fieldset>

      <fieldset className="editor-block">
        <legend>Store-bought shortcut</legend>
        <label className="check-row"><input type="checkbox" checked={hackOn} onChange={(e) => setHackOn(e.target.checked)} /> Built around something ready-made from the store (it shows up in Quick meals)</label>
        {hackOn && look && (
          <>
            <div className="filter-grid">
              <label>Built around<select value={hack.base} onChange={(e) => setHack({ ...hack, base: e.target.value })}>
                <option value="">Pick one</option>{look.bases.map((b) => <option key={b.slug} value={b.slug}>{b.label}</option>)}
              </select></label>
            </div>
            {hack.base && <p className="hint">{look.bases.find((b) => b.slug === hack.base)?.blurb}</p>}
            <div className="filter-label">Which ingredients are store-bought?</div>
            {ings.some((r) => r.name.trim()) ? (
              <div className="chips" role="group" aria-label="Store-bought ingredients">
                {[...new Set(ings.map((r) => r.name.trim().toLowerCase()).filter(Boolean))].map((nm) => {
                  const on = hack.store_items.includes(nm);
                  return <button type="button" key={nm} className={on ? "chip on" : "chip"} aria-pressed={on}
                    onClick={() => setHack({ ...hack, store_items: on ? hack.store_items.filter((x) => x !== nm) : [...hack.store_items, nm] })}>{nm}</button>;
                })}
              </div>
            ) : <p className="hint">Add the ingredients below, then tick the ones you buy ready-made.</p>}
            <div className="filter-label">Where you buy them</div>
            <div className="chips" role="group" aria-label="Stores">
              {look.markets.map((m) => {
                const on = hack.markets.includes(m.slug);
                return <button type="button" key={m.slug} className={on ? "chip on" : "chip"} aria-pressed={on}
                  onClick={() => setHack({ ...hack, markets: on ? hack.markets.filter((x) => x !== m.slug) : [...hack.markets, m.slug] })}>{m.name}</button>;
              })}
            </div>
            {hack.markets.filter((m) => m !== "any_supermarket").map((m) => (
              <label key={m} className="field">Where to look at {look.markets.find((x) => x.slug === m)?.name}
                <input maxLength={200} value={hack.market_tips[m] ?? ""} placeholder="Optional: e.g. freezer case, near the deli"
                  onChange={(e) => setHack({ ...hack, market_tips: { ...hack.market_tips, [m]: e.target.value } })} />
              </label>
            ))}
            <label className="field">What the store does for you<input maxLength={400} value={hack.note ?? ""} placeholder="Optional: e.g. the chicken is already cooked, so dinner is 15 minutes"
              onChange={(e) => setHack({ ...hack, note: e.target.value })} /></label>
            <p className="hint">Describe store items in your own words ("frozen orange chicken"), not a product's label text or photos. Store lineups change, so a generic name keeps the recipe useful anywhere.</p>
          </>
        )}
      </fieldset>

      <fieldset className="editor-block">
        <legend>Time and skill</legend>
        <div className="filter-grid">
          <label>Prep (min)<input type="number" inputMode="numeric" min={0} value={prep} onChange={(e) => setPrep(e.target.value)} placeholder="Chopping, mixing" /></label>
          <label>Cook (min)<input type="number" inputMode="numeric" min={0} value={cook} onChange={(e) => setCook(e.target.value)} placeholder="On the heat or in the oven" /></label>
          <label>Waiting (min)<input type="number" inputMode="numeric" min={0} value={rest} onChange={(e) => setRest(e.target.value)} placeholder="Soaking, chilling, rising" /></label>
          <label>Hands-on (min)<input type="number" inputMode="numeric" min={0} value={active} onChange={(e) => setActive(e.target.value)} placeholder="Optional" /></label>
        </div>
        <label className="check-row"><input type="checkbox" checked={overnight} onChange={(e) => setOvernight(e.target.checked)} /> Needs to sit overnight (start the day before)</label>
        <p className="hint mono">{overnight ? `Prep ${fmtMinutes(n(prep) ?? 0)} the day before, then ${fmtMinutes(n(cook) ?? 0)} to finish` : total ? `Total ${fmtMinutes(total)}` : "Prep and cook time are kept separate"}</p>
        <div className="filter-label">Skill level</div>
        <div className="seg" role="radiogroup" aria-label="Skill level">
          {SKILLS.map((k) => <button type="button" role="radio" key={k} aria-checked={skill === k} className={skill === k ? "on" : ""} onClick={() => setSkill(k)}>{SKILL_LABEL[k]}</button>)}
        </div>
        <p className="hint">{SKILL_HINT[skill]}</p>
      </fieldset>

      <fieldset className="editor-block">
        <legend>Ingredients</legend>
        <p className="hint">Use US measures: teaspoons and tablespoons for spices and oils, cups for grains and liquids, ounces or pounds for meat and cheese, and a count for things like eggs or onions.</p>
        <ol className="ing-rows">
          {ings.map((r, i) => (
            <li key={r.key} className="ing-row">
              <input className="ing-amount" aria-label={`Amount ${i + 1}`} value={r.amount} placeholder="1 1/2" onChange={(e) => setIng(r.key, { amount: e.target.value })} />
              <select className="ing-unit" aria-label={`Unit ${i + 1}`} value={r.unit} onChange={(e) => setIng(r.key, { unit: e.target.value })}>
                {(["count", "volume", "weight", "other"] as const).map((g) => (
                  <optgroup key={g} label={UNIT_GROUP_LABEL[g]}>
                    {UNITS.filter((u) => u.group === g).map((u) => <option key={u.id || "each"} value={u.id}>{u.id ? u.many : "whole / each"}</option>)}
                  </optgroup>
                ))}
              </select>
              <ItemSearch className="ing-name" items={ctx} label={`Ingredient ${i + 1}`} value={r.name} placeholder="Ingredient"
                onChange={(v) => setIng(r.key, { name: v })}
                onPick={(v) => { if (!r.unit && !r.amount) { const c = ctx.catalog.find((x) => x.name === v.trim().toLowerCase()); setIng(r.key, { name: v, unit: defaultUnit(c?.category, v) }); } }} />
              <input className="ing-note" aria-label={`Note ${i + 1}`} value={r.note} maxLength={120} placeholder="diced, room temperature" onChange={(e) => setIng(r.key, { note: e.target.value })} />
              <label className="check-row small"><input type="checkbox" checked={r.optional} onChange={(e) => setIng(r.key, { optional: e.target.checked })} /> optional</label>
              <button type="button" className="ghost sm" aria-label={`Remove ingredient ${i + 1}`} onClick={() => setIngs(ings.filter((x) => x.key !== r.key))}>Remove</button>
            </li>
          ))}
        </ol>
        <button type="button" className="sm" onClick={() => setIngs([...ings, ingRow()])}>Add ingredient</button>
      </fieldset>

      <fieldset className="editor-block">
        <legend>Steps</legend>
        <ol className="step-rows">
          {steps.map((r, i) => (
            <li key={r.key} className="step-row">
              <textarea rows={2} aria-label={`Step ${i + 1}`} maxLength={1000} value={r.text} onChange={(e) => setStep(r.key, { text: e.target.value })} />
              <div className="step-tools">
                <input type="number" min={1} inputMode="numeric" aria-label={`Timer for step ${i + 1} (minutes)`} placeholder="Timer min" value={r.timer} onChange={(e) => setStep(r.key, { timer: e.target.value })} />
                <button type="button" className="ghost sm" disabled={i === 0} onClick={() => setSteps(move(steps, i, -1))} aria-label={`Move step ${i + 1} up`}>Up</button>
                <button type="button" className="ghost sm" onClick={() => setSteps(steps.filter((x) => x.key !== r.key))} aria-label={`Remove step ${i + 1}`}>Remove</button>
              </div>
            </li>
          ))}
        </ol>
        <button type="button" className="sm" onClick={() => setSteps([...steps, stepRow()])}>Add step</button>
      </fieldset>

      <fieldset className="editor-block">
        <legend>Who it's for</legend>
        {tax && chipGroup("Ages and life stages", tax.audiences.filter((a) => a.kind === "life_stage" && a.slug !== "infant_0_5"), stages, setStages)}
        {tax && chipGroup("Groups", tax.audiences.filter((a) => a.kind === "group"), stages, setStages)}
        {forBabies && (
          <div className="safety-block">
            <p className="note">Baby recipes need safety notes. No honey before 12 months, no added salt before 12 months, no added sugar before 2 years, and no whole nuts, whole grapes or other choking hazards. The app checks ingredients against these ages.</p>
            <div className="filter-grid">
              <label>Youngest age (months)<input type="number" min={6} max={24} value={inf.min_age} onChange={(e) => setInf({ ...inf, min_age: e.target.value })} /></label>
              <label>Texture<select value={inf.texture} onChange={(e) => setInf({ ...inf, texture: e.target.value })}>{Object.entries(TEXTURE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <label className="field">Choking notes<textarea rows={2} value={inf.choking} onChange={(e) => setInf({ ...inf, choking: e.target.value })} placeholder="Mash completely smooth; no lumps for first tastes" /></label>
            <label className="field">Allergen notes<textarea rows={2} value={inf.allergens} onChange={(e) => setInf({ ...inf, allergens: e.target.value })} placeholder="Optional: e.g. contains egg, introduce on its own first" /></label>
            <label className="field">Storage<textarea rows={2} value={inf.storage} onChange={(e) => setInf({ ...inf, storage: e.target.value })} placeholder="Fridge up to 2 days; freeze in cubes up to 1 month" /></label>
            <label className="field">Leave out for babies (comma separated)<input value={inf.exclude} onChange={(e) => setInf({ ...inf, exclude: e.target.value })} placeholder="salt, honey" /></label>
          </div>
        )}
      </fieldset>

      <fieldset className="editor-block">
        <legend>Diet and allergens</legend>
        <p className="hint">Vegetarian, vegan, gluten-free, dairy-free and the major allergens are worked out from the ingredients, so you don't need to tag them ({autoDiets.slice(0, 6).join(", ")} and more).</p>
        {chipGroup("Also fits", pickDiets, diets, setDiets)}
        {tax && chipGroup("May contain (cross-contact or brand-dependent)", tax.allergens, mayContain, setMayContain)}
        <label className="field">Allergy note<input maxLength={600} value={allergyNote} onChange={(e) => setAllergyNote(e.target.value)} placeholder="Optional: e.g. check your curry paste for shrimp" /></label>
      </fieldset>

      <fieldset className="editor-block">
        <legend>Nutrition per serving</legend>
        <p className="hint">Optional estimates. Leave blank if you don't know.</p>
        <div className="filter-grid">
          {NUTRIENTS.map(([k, label, unit]) => (
            <label key={k}>{label} ({unit})<input type="number" inputMode="decimal" min={0} value={nut[k] ?? ""} onChange={(e) => setNut({ ...nut, [k]: e.target.value })} /></label>
          ))}
        </div>
      </fieldset>

      <fieldset className="editor-block">
        <legend>Method, kit and storage</legend>
        {tax && chipGroup("Cooking method", tax.methods, methods, setMethods)}
        {tax && chipGroup("Equipment", tax.equipment, equipment, setEquipment)}
        <div className="row gap wrap toggles">
          <label className="check-row"><input type="checkbox" checked={freezer} onChange={(e) => setFreezer(e.target.checked)} /> Freezer-friendly</label>
          <label className="check-row"><input type="checkbox" checked={makeAhead} onChange={(e) => setMakeAhead(e.target.checked)} /> Good to make ahead</label>
        </div>
        <div className="filter-grid">
          <label>Keeps in the fridge (days)<input type="number" min={0} max={30} value={keeps} onChange={(e) => setKeeps(e.target.value)} /></label>
        </div>
        <label className="field">Storage notes<input maxLength={600} value={storage} onChange={(e) => setStorage(e.target.value)} placeholder="Optional" /></label>
      </fieldset>

      {error && <p className="note error" role="alert">{error}</p>}
      <div className="row gap">
        <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save recipe"}</button>
        <button type="button" className="ghost" onClick={() => onDone(null)}>Cancel</button>
      </div>
    </form>
  );
}
