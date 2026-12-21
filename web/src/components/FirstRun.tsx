import { useEffect, useMemo, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, type RecipeMatch } from "../supabase";
import { SKILL_LABEL } from "../library";
import { FIRST_RUN_ITEMS, pickDinners, type DinnerPick } from "../firstRun";
import type { CookingProfile } from "../profile";
import { NeedsPicker } from "./Needs";
import { readPhoto } from "./Scan";
import { track } from "../analytics";

// The first thing a new person sees: tick what's in the kitchen (or snap a grocery receipt),
// then three dinners they can make tonight. Everything else in setup can wait until after that.

type Read = { name: string; quantity: string | null; shelf_life_days: number | null };
interface Detail { ingredients: { quantity: string | null; note: string | null; optional: boolean; ingredients: { name: string } }[]; steps: string[] }

export type FirstRunExit = "recipes" | "plan" | "setup";

export default function FirstRun({ ctx, save, onDone }: {
  ctx: Ctx; save: (p: Partial<CookingProfile>) => Promise<unknown>; onDone: (to: FirstRunExit) => void;
}) {
  const [stage, setStage] = useState<"pick" | "dinners">("pick");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [have, setHave] = useState<Set<string>>(new Set());   // already in this household's pantry
  const [fromReceipt, setFromReceipt] = useState<Read[]>([]);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [picks, setPicks] = useState<DinnerPick<RecipeMatch>[] | null>(null);
  const [page, setPage] = useState(0);
  const [needsOpen, setNeedsOpen] = useState(false);
  const [allergens, setAllergens] = useState(ctx.cooking.avoid_allergens);
  const [diets, setDiets] = useState(ctx.cooking.diets);
  const fileRef = useRef<HTMLInputElement>(null);
  const known = useMemo(() => new Set(ctx.catalog.map((i) => i.name.toLowerCase())), [ctx.catalog]);
  // Time from opening to seeing dinners: the number this screen is meant to keep under a minute.
  const started = useRef(Date.now());
  useEffect(() => { track("first_run_step", { step: stage }); }, [stage]);
  const items = FIRST_RUN_ITEMS.filter((i) => !known.size || known.has(i.name));

  // Someone joining a household that already has a pantry sees those items as ticked
  useEffect(() => {
    supabase.from("pantry_items").select("ingredients(name)").eq("household_id", ctx.householdId)
      .then(({ data }) => setHave(new Set((data ?? []).map((r) => (r.ingredients as unknown as { name: string }).name))));
  }, [ctx.householdId]);

  const flip = (n: string) => setPicked((p) => { const s = new Set(p); if (s.has(n)) s.delete(n); else s.add(n); return s; });

  async function readReceipt(file: File) {
    setReading(true);
    try {
      const out = await readPhoto<{ items: { name: string; quantity: string; shelf_life_days: number }[] }>(ctx, file, "scan");
      const got = out.items.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim().toLowerCase(), quantity: i.quantity?.trim() || null, shelf_life_days: i.shelf_life_days || null }));
      track("first_run_receipt", { items: got.length });
      if (!got.length) { ctx.toast("Couldn’t find groceries in that photo. Try again with the whole receipt in frame, or tick what you have."); return; }
      const seen = new Set(fromReceipt.map((r) => r.name));
      setFromReceipt([...fromReceipt, ...got.filter((g) => !seen.has(g.name))]);
      setPicked((p) => { const s = new Set(p); for (const g of got) s.add(g.name); return s; });
      ctx.toast(`Read ${got.length} item${got.length === 1 ? "" : "s"} from your receipt. Untick anything that’s wrong.`);
    } catch (e) { ctx.toast(errMsg(e)); } finally { setReading(false); }
  }

  async function findDinners(a = allergens, d = diets) {
    const [{ data, error }, { data: pantry }] = await Promise.all([
      supabase.rpc("recipe_matches", {
        p_household: ctx.householdId, p_category: "dinner", p_life_stage: "adult_18_64", p_max_total: 60,
        p_free_from: a.length ? a : null, p_diets: d.length ? d : null,
      }),
      supabase.from("pantry_items").select("ingredients(name)").eq("household_id", ctx.householdId),
    ]);
    if (error) { ctx.toast(errMsg(error)); setPicks([]); return []; }
    const names = (pantry ?? []).map((r) => (r.ingredients as unknown as { name: string }).name);
    const found = pickDinners((data ?? []) as RecipeMatch[], names);
    setPicks(found); setPage(0);
    return found;
  }

  // Everything ticked goes in the pantry at once, then the dinners appear.
  async function showDinners() {
    setBusy("Stocking your pantry…");
    const receipt = new Map(fromReceipt.map((r) => [r.name, r]));
    const todo = [...picked].filter((n) => !have.has(n));
    const results = await Promise.all(todo.map((n) => supabase.rpc("add_to_pantry", {
      p_household: ctx.householdId, p_name: n, p_quantity: receipt.get(n)?.quantity ?? null, p_shelf_life_days: receipt.get(n)?.shelf_life_days ?? null,
    })));
    const failed = results.find((r) => r.error);
    if (failed?.error) ctx.toast(errMsg(failed.error));
    setBusy("Finding dinners…");
    setStage("dinners");
    const found = await findDinners();
    setBusy(null);
    // setup_done keeps the sign-up funnel's "Finished setup" step counting new people
    track("first_run_dinners", {
      ticked: todo.length, from_receipt: fromReceipt.filter((r) => picked.has(r.name)).length,
      seconds: Math.round((Date.now() - started.current) / 1000),
      dinners: Math.min(3, found.length), ready: found.slice(0, 3).filter((p) => p.need.length === 0).length,
    });
    track("setup_done", { via: "first_run" });
    // They've had the payoff: don't show the first run again on the next visit.
    save({ pantry_setup_done_at: new Date().toISOString(), tour_done_at: new Date().toISOString() });
    ctx.refresh();
  }

  async function skip() {
    track("setup_skipped", { via: "first_run", step: 0 });
    await save({ pantry_setup_done_at: new Date().toISOString(), tour_done_at: new Date().toISOString() });
    onDone("recipes");
  }

  async function needsChanged(a: string[], d: string[]) {
    setAllergens(a); setDiets(d);
    track("first_run_needs", { allergens: a.length, diets: d.length });
    save({ avoid_allergens: a, diets: d });
    await findDinners(a, d);
  }

  const count = [...picked].filter((n) => !have.has(n)).length;
  const extras = fromReceipt.filter((r) => !items.some((i) => i.name === r.name));
  const shown = (picks ?? []).slice(page * 3, page * 3 + 3);
  const more = (picks?.length ?? 0) > (page + 1) * 3;

  return (
    <div className="onboard-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard panel first-run">
        <ol className="onboard-steps" aria-label="Steps">
          <li className={stage === "pick" ? "on" : "done"} aria-current={stage === "pick" ? "step" : undefined}>What you have</li>
          <li className={stage === "dinners" ? "on" : ""} aria-current={stage === "dinners" ? "step" : undefined}>Dinner tonight</li>
        </ol>

        {stage === "pick" && (
          <div className="col gap">
            <h1 id="onboard-title">What’s in your kitchen?</h1>
            <p className="lead">Tick about ten things, or snap your last grocery receipt. We’ll show you three dinners you can make tonight.</p>

            <button type="button" className="scan-tile first-run-receipt" disabled={reading} onClick={() => fileRef.current?.click()}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z M9 7.5h6 M9 11h6 M9 14.5h3.5" /></svg>
              <span><b>{reading ? "Reading your receipt…" : fromReceipt.length ? "Snap another receipt" : "Snap a grocery receipt"}</b><small>Everything on it is ticked for you</small></span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => {
              const f = e.target.files?.[0]; e.target.value = "";
              if (f) readReceipt(f);
            }} />

            {extras.length > 0 && (
              <div className="staple-group">
                <h3>From your receipt</h3>
                <div className="chips">
                  {extras.map((r) => <button type="button" key={r.name} className={picked.has(r.name) ? "chip on" : "chip"} aria-pressed={picked.has(r.name)} onClick={() => flip(r.name)}>{r.name}</button>)}
                </div>
              </div>
            )}

            <div className="staple-group">
              <h3>{fromReceipt.length ? "Anything else?" : "Or tick what you have"}</h3>
              <div className="chips first-run-chips" role="group" aria-label="What you have">
                {items.map((i) => have.has(i.name)
                  ? <span key={i.name} className="chip on" title="Already in your pantry">{i.label}</span>
                  : <button type="button" key={i.name} className={picked.has(i.name) ? "chip on" : "chip"} aria-pressed={picked.has(i.name)} onClick={() => flip(i.name)}>{i.label}</button>)}
              </div>
              <p className="muted small">Salt, oil, spices and sauces like soy sauce and ketchup are counted as already in your kitchen.</p>
            </div>

            <div className="row gap onboard-nav first-run-bar">
              <span className="muted small first-run-count" aria-live="polite">{count === 0 ? "Nothing ticked yet" : `${count} ticked`}</span>
              <button type="button" className="ghost" onClick={skip}>Skip</button>
              <button type="button" className="primary" disabled={!!busy || reading || count + have.size === 0} onClick={showDinners}>
                {busy ?? "Show me dinners"}
              </button>
            </div>
          </div>
        )}

        {stage === "dinners" && (
          <div className="col gap">
            <h1 id="onboard-title">Three dinners for tonight</h1>
            {picks === null || busy
              ? <p className="muted">{busy ?? "Finding dinners…"}</p>
              : shown.length === 0
                ? <p>We couldn’t find a dinner from just those yet. Add a few more things to your pantry, or browse every recipe.</p>
                : <p className="lead">From what you ticked. Each one takes an hour or less.</p>}

            <div className="first-run-dinners">
              {shown.map((p) => <DinnerCard key={p.r.id} ctx={ctx} p={p} />)}
            </div>

            <div className="row gap wrap">
              {more && <button type="button" className="sm" onClick={() => { track("first_run_more", { page: page + 1 }); setPage(page + 1); }}>Show me three others</button>}
              {page > 0 && !more && <button type="button" className="sm" onClick={() => setPage(0)}>Back to the first three</button>}
              <button type="button" className="sm ghost" aria-expanded={needsOpen} onClick={() => setNeedsOpen(!needsOpen)}>
                {allergens.length + diets.length ? "Allergies and diet: on" : "Allergies or a diet?"}
              </button>
            </div>
            {needsOpen && (
              <div className="inset">
                <NeedsPicker allergens={allergens} diets={diets} onChange={needsChanged} />
                <p className="muted small">Saved to your profile. Every recipe in the app respects these.</p>
              </div>
            )}

            <div className="row gap onboard-nav first-run-bar">
              <button type="button" className="ghost" onClick={() => onDone("setup")}>Set my cooking level</button>
              <button type="button" className="primary" onClick={() => onDone("recipes")}>See all recipes</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DinnerCard({ ctx, p }: { ctx: Ctx; p: DinnerPick<RecipeMatch> }) {
  const { r, need, nice } = p;
  const [planned, setPlanned] = useState(false);
  const [listed, setListed] = useState(false);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);

  async function tonight() {
    const { error } = await supabase.from("meal_plan").insert({
      household_id: ctx.householdId, day: isoDate(new Date()), meal_type: "dinner", audience: "adults", recipe_id: r.id,
    });
    if (error) return ctx.toast(errMsg(error));
    track("first_run_tonight", { to_buy: need.length });
    setPlanned(true); ctx.toast(`${r.title} is on tonight’s meal plan`);
  }

  async function addNeed() {
    for (const n of need) {
      const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: n, p_quantity: null, p_for_recipe: r.title, p_aisle: null });
      if (error) return ctx.toast(errMsg(error));
    }
    track("first_run_list", { items: need.length });
    setListed(true); ctx.toast(`Added ${need.join(" and ")} to your market list`);
  }

  async function toggle() {
    setOpen(!open);
    if (detail) return;
    const [{ data: steps }, { data: ing }, { data: rec }] = await Promise.all([
      supabase.from("recipe_steps").select("instruction").eq("recipe_id", r.id).order("position"),
      supabase.from("recipe_ingredients").select("quantity, note, optional, ingredients(name)").eq("recipe_id", r.id).order("position"),
      supabase.from("recipes").select("steps").eq("id", r.id).single(),
    ]);
    setDetail({
      steps: steps?.length ? steps.map((s) => s.instruction as string) : ((rec?.steps as string[] | null) ?? []),
      ingredients: (ing ?? []) as unknown as Detail["ingredients"],
    });
  }

  return (
    <article className="first-run-dinner">
      <h2>{r.title}</h2>
      <p className="muted small">{r.minutes} min · {SKILL_LABEL[r.skill_level] ?? r.skill_level}{r.servings ? ` · serves ${r.servings}` : ""}</p>
      <p className="first-run-have"><b>You have {p.have} of {p.total}</b></p>
      <p className="small">
        {need.length === 0 ? "Ready to cook with what you have." : `Pick up ${need.join(" and ")}.`}
        {nice.length > 0 && <span className="muted"> Nice to have: {nice.join(", ")}.</span>}
      </p>
      <div className="row gap wrap">
        <button type="button" className={planned ? "sm" : "sm primary"} disabled={planned} onClick={tonight}>{planned ? "On tonight’s plan" : "Make it tonight"}</button>
        {need.length > 0 && <button type="button" className="sm" disabled={listed} onClick={addNeed}>{listed ? "On your list" : `Add ${need.length === 1 ? need[0] : "both"} to list`}</button>}
        <button type="button" className="sm ghost" aria-expanded={open} onClick={toggle}>{open ? "Close recipe" : "Recipe"}</button>
      </div>
      {open && (detail ? (
        <div className="first-run-recipe">
          <ul className="preview-list">
            {detail.ingredients.map((i, k) => <li key={k}><span className="mono">{i.quantity ?? ""}</span> {i.ingredients.name}{i.note ? `, ${i.note}` : ""}{i.optional ? " (optional)" : ""}</li>)}
          </ul>
          <ol className="preview-list">{detail.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
        </div>
      ) : <p className="muted small">Loading…</p>)}
    </article>
  );
}
