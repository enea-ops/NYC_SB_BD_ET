import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { track } from "../analytics";
import { SKILL_TIERS, TIER_INFO, type Skill } from "../cooking";
import type { CookingProfile } from "../profile";
import { NeedsPicker } from "./Needs";
import Illustration from "./Illustrations";
import ItemSearch from "./ItemSearch";

// Common staples most US kitchens keep, grouped the way people think about a cupboard.
// Only names that exist in the ingredient catalog are shown.
export const STAPLES: [string, string[]][] = [
  ["Oils, vinegar and sauces", ["olive oil", "neutral oil", "vinegar", "soy sauce", "dijon mustard", "mayonnaise", "ketchup", "hot sauce", "honey", "maple syrup", "bbq sauce", "salsa"]],
  ["Spices and seasonings", ["salt", "black pepper", "garlic powder", "onion powder", "chili flakes", "cumin", "paprika", "dried oregano", "italian seasoning", "cinnamon", "chili powder", "curry powder", "bay leaves", "seasoned salt", "taco seasoning"]],
  ["Baking", ["flour", "sugar", "brown sugar", "powdered sugar", "baking powder", "baking soda", "vanilla extract", "cornstarch", "yeast", "cocoa powder", "chocolate chips"]],
  ["Grains and pasta", ["rice", "pasta", "rolled oats", "quinoa", "bread", "tortillas", "breadcrumbs", "crackers"]],
  ["Cans and jars", ["canned tomatoes", "tomato paste", "tomato sauce", "marinara sauce", "chicken stock", "vegetable stock", "black beans", "canned chickpeas", "canned kidney beans", "refried beans", "canned tuna", "peanut butter", "coconut milk", "jam"]],
  ["Cans for busy nights", ["chili, canned", "nacho cheese sauce", "tortilla chips", "canned soup", "chicken noodle soup", "cream of mushroom soup", "canned corn", "canned green beans", "canned peaches", "fruit cocktail", "applesauce"]],
  ["Fridge", ["eggs", "butter", "milk", "cheddar cheese", "parmesan", "plain yogurt", "sour cream", "tortillas"]],
  ["Produce that keeps", ["onion", "garlic", "potatoes", "sweet potato", "carrots", "lemon", "apples", "oranges", "bananas"]],
  ["Freezer", ["peas", "corn", "frozen mixed vegetables", "frozen broccoli", "frozen spinach", "frozen mixed berries", "frozen shrimp", "frozen chicken breasts", "frozen waffles"]],
];

const STEPS = ["Welcome", "Your cooking", "Your table", "Your pantry"] as const;

// quick: opened after the first run, which already stocked the pantry. Just cooking level and the table.
export default function Onboarding({ ctx, profile, save, onDone, quick = false }: {
  ctx: Ctx; profile: CookingProfile; save: (p: Partial<CookingProfile>) => Promise<unknown>; onDone: (tour: boolean) => void; quick?: boolean;
}) {
  const [step, setStep] = useState(quick ? 1 : 0);
  // Setup funnel: which screen people reach, and whether they finish or skip.
  useEffect(() => { track("setup_step", { step }); }, [step]);
  const [skill, setSkill] = useState<Skill>(profile.skill_level);
  const [tips, setTips] = useState(profile.show_tips);
  const [servings, setServings] = useState(profile.servings);
  const [allergens, setAllergens] = useState(profile.avoid_allergens);
  const [diets, setDiets] = useState(profile.diets);
  const [share, setShare] = useState(profile.share_needs);

  async function next() {
    if (step === 1) await save({ skill_level: skill, show_tips: tips });
    if (step === 2) await save({ servings, avoid_allergens: allergens, diets, share_needs: share });
    if (quick && step === 2) { onDone(false); return; }
    setStep(step + 1);
  }
  async function skipAll() {
    track("setup_skipped", { step });
    await save({ tour_done_at: new Date().toISOString(), pantry_setup_done_at: new Date().toISOString() });
    onDone(false);
  }

  return (
    <div className="onboard-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard panel">
        <ol className="onboard-steps" aria-label="Setup steps">
          {STEPS.map((s, i) => (quick && (i === 0 || i === 3)) ? null : <li key={s} className={i === step ? "on" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>{s}</li>)}
        </ol>

        {step === 0 && (
          <div className="col gap-lg">
            <Illustration name="market" className="onboard-ill" />
            <h1 id="onboard-title">Welcome to Tote &amp; Table</h1>
            <p className="lead">Two minutes of setup and every recipe fits how you cook, who you cook for, and what's already in your kitchen.</p>
            <ul className="onboard-list">
              <li>Pick your cooking level and get tips from the next level up while you cook.</li>
              <li>Tell us how many people you cook for, and recipe amounts scale to match.</li>
              <li>Add allergies or diets, and group menus respect everyone at the table.</li>
              <li>Check off the staples you already have so recipes know what you can cook tonight.</li>
            </ul>
            <div className="row gap">
              <button type="button" className="primary" onClick={() => setStep(1)}>Get started</button>
              <button type="button" className="ghost" onClick={skipAll}>Skip for now</button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="col gap">
            <h1 id="onboard-title">How do you cook?</h1>
            <p className="muted">Recipes are labeled with the same four levels. You can change this any time under Cooking and diet, in the round button next to the bell.</p>
            <SkillPicker value={skill} onChange={setSkill} />
            <label className="check-row plain"><input type="checkbox" checked={tips} onChange={(e) => setTips(e.target.checked)} /> Show tips from the next levels up while I cook</label>
            <StepNav back={quick ? () => onDone(false) : () => setStep(0)} backLabel={quick ? "Later" : "Back"} next={next} />
          </div>
        )}

        {step === 2 && (
          <div className="col gap">
            <h1 id="onboard-title">Who are you cooking for?</h1>
            <label className="servings-row">
              <span>People I usually cook for</span>
              <Stepper value={servings} min={1} max={24} onChange={setServings} label="people" />
            </label>
            <p className="muted small">Recipe amounts scale to this number. You can change it on any recipe.</p>
            <h2>Your allergies and diet</h2>
            <NeedsPicker allergens={allergens} diets={diets} onChange={(a, d) => { setAllergens(a); setDiets(d); }} />
            <label className="check-row plain"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /> Let my household and events I join plan around my needs</label>
            <p className="muted small">They see one combined list for the whole table, never which need is yours. In a very small group, people may be able to guess. Household members without an account, like kids, can be added under Household in the round button next to the bell.</p>
            <StepNav back={() => setStep(1)} next={next} nextLabel={quick ? "Done" : "Next"} />
          </div>
        )}

        {step === 3 && (
          <StaplesPicker ctx={ctx} onDone={async () => {
            track("setup_done");
            await save({ pantry_setup_done_at: new Date().toISOString() });
            onDone(true);
          }} back={() => setStep(2)} />
        )}
      </div>
    </div>
  );
}

function StepNav({ back, next, backLabel = "Back", nextLabel = "Next" }: { back: () => void; next: () => void; backLabel?: string; nextLabel?: string }) {
  return (
    <div className="row gap onboard-nav">
      <button type="button" className="ghost" onClick={back}>{backLabel}</button>
      <button type="button" className="primary" onClick={next}>{nextLabel}</button>
    </div>
  );
}

export function Stepper({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="stepper" role="group" aria-label={label}>
      <button type="button" className="sm" aria-label={`Fewer ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="mono" aria-live="polite">{value}</span>
      <button type="button" className="sm" aria-label={`More ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </span>
  );
}

export function SkillPicker({ value, onChange }: { value: Skill; onChange: (s: Skill) => void }) {
  return (
    <div className="tiers" role="radiogroup" aria-label="Cooking level">
      {SKILL_TIERS.map((s) => {
        const t = TIER_INFO[s];
        return (
          <button type="button" role="radio" aria-checked={value === s} key={s} className={`tier ${value === s ? "on" : ""}`} onClick={() => onChange(s)}>
            <b>{t.label}</b>
            <span>{t.you}</span>
            <small className="muted">Recipes: {t.recipes}</small>
          </button>
        );
      })}
    </div>
  );
}

/** Tick the staples you already have and add them to the pantry in one go. */
export function StaplesPicker({ ctx, onDone, back, embedded = false }: { ctx: Ctx; onDone: () => void; back?: () => void; embedded?: boolean }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [have, setHave] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  // Staples go back on the market list when the last one is used up.
  const [asStaples, setAsStaples] = useState(true);
  const [extra, setExtra] = useState("");
  const known = useMemo(() => new Set(ctx.catalog.map((i) => i.name.toLowerCase())), [ctx.catalog]);
  const groups = STAPLES.map(([g, items]) => [g, items.filter((n) => known.has(n))] as const).filter(([, items]) => items.length);

  useEffect(() => {
    supabase.from("pantry_items").select("ingredients(name)").eq("household_id", ctx.householdId)
      .then(({ data }) => setHave(new Set((data ?? []).map((r) => (r.ingredients as unknown as { name: string }).name))));
  }, [ctx.householdId]);

  const flip = (n: string) => setPicked((p) => { const s = new Set(p); if (s.has(n)) s.delete(n); else s.add(n); return s; });
  const flipGroup = (items: readonly string[]) => setPicked((p) => {
    const s = new Set(p); const open = items.filter((n) => !have.has(n));
    const all = open.every((n) => s.has(n));
    for (const n of open) { if (all) s.delete(n); else s.add(n); }
    return s;
  });

  async function add() {
    setBusy(true);
    let n = 0;
    for (const name of picked) {
      const { error } = await supabase.rpc("add_to_pantry", { p_household: ctx.householdId, p_name: name });
      if (error) { ctx.toast(errMsg(error)); break; }
      n++;
    }
    if (n && asStaples) await supabase.rpc("set_staples", { p_household: ctx.householdId, p_names: [...picked] });
    setBusy(false);
    if (n) { ctx.toast(`Added ${n} item${n === 1 ? "" : "s"} to your pantry${asStaples ? " and your staples" : ""}`); ctx.refresh(); }
    onDone();
  }

  function addExtra() {
    const n = extra.trim().toLowerCase();
    if (!n) return;
    setPicked((p) => new Set(p).add(n));
    setExtra("");
  }
  const extras = [...picked].filter((n) => !groups.some(([, items]) => items.includes(n)));

  return (
    <div className="col gap">
      {embedded ? <h2>Build your pantry</h2> : <h1 id="onboard-title">What's already in your kitchen?</h1>}
      <p className="muted">Tap what you have. Recipes that use them move up, and they stay off your market list.</p>
      {groups.length === 0 && <p className="muted">Loading the ingredient list…</p>}
      <div className="staples">
        {groups.map(([g, items]) => (
          <div key={g} className="staple-group">
            <div className="row between">
              <h3>{g}</h3>
              <button type="button" className="link small" onClick={() => flipGroup(items)}>
                {items.filter((n) => !have.has(n)).every((n) => picked.has(n)) ? "Clear" : "All"}
              </button>
            </div>
            <div className="chips">
              {items.map((n) => have.has(n)
                ? <span key={n} className="chip on" title="Already in your pantry">{n}</span>
                : <button type="button" key={n} className={picked.has(n) ? "chip on" : "chip"} aria-pressed={picked.has(n)} onClick={() => flip(n)}>{n}</button>)}
            </div>
          </div>
        ))}
      </div>
      <div className="staple-group">
        <h3>Anything else you always keep?</h3>
        <form className="addrow" onSubmit={(e) => { e.preventDefault(); addExtra(); }}>
          <ItemSearch items={ctx} label="Another staple" placeholder="e.g. nacho cheese sauce" value={extra} onChange={setExtra} onPick={(v) => { setPicked((p) => new Set(p).add(v.toLowerCase())); setExtra(""); }} />
          <button type="submit" disabled={!extra.trim()}>Add</button>
        </form>
        {extras.length > 0 && <div className="chips">{extras.map((n) => <button type="button" key={n} className="chip on" aria-pressed onClick={() => flip(n)}>{n}</button>)}</div>}
      </div>
      <label className="check-row plain"><input type="checkbox" checked={asStaples} onChange={(e) => setAsStaples(e.target.checked)} /> Save these as my staples: when one runs out, put it back on the market list</label>
      <div className="row gap onboard-nav">
        {back && <button type="button" className="ghost" onClick={back}>Back</button>}
        <button type="button" className="ghost" onClick={onDone}>{embedded ? "Close" : "Skip"}</button>
        <button type="button" className="primary" disabled={busy || picked.size === 0} onClick={add}>
          {busy ? "Adding…" : `Add ${picked.size || ""} to pantry`}
        </button>
      </div>
    </div>
  );
}
