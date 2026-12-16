import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import Figure, { PageHead } from "./Figure";
import { supabase, errMsg, isoDate, MEALS, MEAL_LABEL, AUDIENCE_LABEL, type Audience, type Meal } from "../supabase";
import { PLAN_OUT_LABEL, PLAN_TO_OUT, useSpots, type PlanOutKind } from "../eatingOut";
import { planDraft } from "./EatingOut";

// A slot holds either a recipe or an eating-out block (dine out, takeout, delivery, leftovers).
interface Entry {
  id: string; day: string; meal_type: Meal; audience: Audience; recipe_id: number | null;
  out_kind: PlanOutKind | null; spot_id: string | null; note: string | null;
  recipes: { title: string; emoji: string } | null;
}

export default function MealPlan({ ctx }: { ctx: Ctx }) {
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [logged, setLogged] = useState<Set<string>>(new Set());
  const [outFor, setOutFor] = useState<{ day: string; meal: Meal } | null>(null);
  const spots = useSpots(ctx.householdId, ctx.version);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const from = isoDate(days[0]), to = isoDate(days[6]);

  useEffect(() => {
    supabase.from("meal_plan").select("id, day, meal_type, audience, recipe_id, out_kind, spot_id, note, recipes(title, emoji)")
      .eq("household_id", ctx.householdId).gte("day", from).lte("day", to)
      .then(({ data }) => setEntries((data ?? []) as unknown as Entry[]));
    supabase.from("meals_out").select("plan_id").eq("household_id", ctx.householdId).gte("day", from).lte("day", to).not("plan_id", "is", null)
      .then(({ data }) => setLogged(new Set((data ?? []).map((r) => r.plan_id as string))));
  }, [ctx.householdId, ctx.version, from, to]);

  async function remove(id: string) { await supabase.from("meal_plan").delete().eq("id", id); ctx.refresh(); }

  async function shopForWeek() {
    let n = 0;
    for (const id of new Set(entries.map((e) => e.recipe_id).filter((x): x is number => x !== null))) {
      const { data, error } = await supabase.rpc("add_missing_to_list", { p_household: ctx.householdId, p_recipe: id });
      if (error) return ctx.toast(errMsg(error));
      n += (data as number) ?? 0;
    }
    ctx.toast(`Added ${n} item(s) to your market list for this week`); ctx.refresh();
  }

  const shift = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); setStart(d); };

  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const todayKey = isoDate(new Date());
  const cooking = entries.filter((e) => e.recipe_id !== null);
  const out = entries.filter((e) => e.out_kind && e.out_kind !== "leftovers");
  const spotName = (id: string | null) => spots.find((s) => s.id === id)?.name ?? null;

  return (
    <section>
      <PageHead title="Meal plan" lede="A week of meals for everyone at the table, adults to infants, and nights off from cooking" figure="table" tint="fri">
        <div className="summary">
          <div className="figure"><b>{cooking.length}</b><span>meals to cook this week</span></div>
          <div className="figure"><b>{out.length}</b><span>meals out or ordered in</span></div>
          <div className="figure signal"><b>{7 - new Set(entries.map((e) => e.day)).size}</b><span>days still open</span></div>
        </div>
      </PageHead>
      <div className="toolbar">
        <button type="button" className="ghost" onClick={() => shift(-7)}>Previous week</button>
        <b className="range">{fmt(days[0])} to {fmt(days[6])}</b>
        <button type="button" className="ghost" onClick={() => shift(7)}>Next week</button>
        <span className="grow" />
        <button type="button" className="primary" onClick={shopForWeek} disabled={!cooking.length}>Shop for this week</button>
      </div>
      <p className="hint">Add meals from the Recipes tab or the AI chef with “Plan”. Not cooking? Use “Not cooking” on any slot for eating out, takeout, delivery or leftovers.</p>
      {outFor && <OutBlockForm ctx={ctx} day={outFor.day} meal={outFor.meal} spots={spots} onDone={() => setOutFor(null)} />}
      <div className="week">
        {days.map((d) => {
          const key = isoDate(d);
          return (
            <div key={key} className={`day d${d.getDay()}${key === todayKey ? " today" : ""}`}>
              <h2>{d.toLocaleDateString(undefined, { weekday: "short" })}<small>{fmt(d)}</small></h2>
              {MEALS.map((m) => {
                const list = entries.filter((e) => e.day === key && e.meal_type === m);
                return (
                  <div key={m} className="slot">
                    <div className="slot-label">{MEAL_LABEL[m]}</div>
                    {list.length === 0 && <div className="slot-empty">Nothing planned</div>}
                    {list.map((e) => e.out_kind ? (
                      <div key={e.id} className={`planned out out-${e.out_kind}`}>
                        <span><b>{PLAN_OUT_LABEL[e.out_kind]}</b>{spotName(e.spot_id) || e.note ? <>: {spotName(e.spot_id) ?? e.note}</> : null}</span>
                        {spotName(e.spot_id) && e.note && <small className="out-note">{e.note}</small>}
                        <div className="planned-foot">
                          {PLAN_TO_OUT[e.out_kind] && key <= todayKey && (logged.has(e.id)
                            ? <small>Logged</small>
                            : <button type="button" className="sm" onClick={() => ctx.logMealOut(planDraft({ ...e, out_kind: e.out_kind! }, spots))}>Log it</button>)}
                          <span className="grow" />
                          <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${PLAN_OUT_LABEL[e.out_kind]}`}>Remove</button>
                        </div>
                      </div>
                    ) : (
                      <div key={e.id} className="planned">
                        <span>{e.recipes?.title}</span>
                        <div className="planned-foot">
                          <small>{AUDIENCE_LABEL[e.audience]}</small>
                          <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${e.recipes?.title ?? "meal"}`}>Remove</button>
                        </div>
                      </div>
                    ))}
                    {list.every((e) => !e.out_kind) && (
                      <button type="button" className="link slot-out" onClick={() => setOutFor({ day: key, meal: m })}
                        aria-label={`Not cooking ${d.toLocaleDateString(undefined, { weekday: "long" })} ${MEAL_LABEL[m].toLowerCase()}`}>Not cooking</button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!entries.length && <div className="empty"><Figure name="table" className="empty-figure" /><p>Nothing planned yet. <button type="button" className="link" onClick={() => ctx.go("recipes")}>Browse recipes</button> or <button type="button" className="link" onClick={() => ctx.go("out")}>pick a spot to eat out</button>.</p></div>}
    </section>
  );
}

// Mark a slot as eating out, takeout, delivery or leftovers, optionally at one of your spots.
function OutBlockForm({ ctx, day, meal, spots, onDone }: {
  ctx: Ctx; day: string; meal: Meal; spots: ReturnType<typeof useSpots>; onDone: () => void;
}) {
  const [kind, setKind] = useState<PlanOutKind>(meal === "dinner" ? "takeout" : "dine_out");
  const [spot, setSpot] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const when = `${new Date(day + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}, ${MEAL_LABEL[meal].toLowerCase()}`;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("meal_plan").insert({
      household_id: ctx.householdId, day, meal_type: meal, out_kind: kind,
      spot_id: kind === "leftovers" ? null : spot || null, note: note.trim().slice(0, 120) || null,
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${PLAN_OUT_LABEL[kind]} on ${when}`); ctx.refresh(); onDone();
  }

  const favorites = spots.filter((s) => s.favorite);
  const rest = spots.filter((s) => !s.favorite);
  return (
    <form className="panel out-block" onSubmit={add}>
      <div className="panel-head"><h2>Not cooking {when}</h2><button type="button" className="ghost sm" onClick={onDone}>Cancel</button></div>
      <div className="seg" role="group" aria-label="Instead">
        {(Object.keys(PLAN_OUT_LABEL) as PlanOutKind[]).map((k) => <button type="button" key={k} className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>{PLAN_OUT_LABEL[k]}</button>)}
      </div>
      <div className="filter-grid">
        {kind !== "leftovers" && (
          <label>Where
            <select value={spot} onChange={(e) => setSpot(e.target.value)}>
              <option value="">{spots.length ? "Decide later" : "No spots saved yet"}</option>
              {favorites.length > 0 && <optgroup label="Favorites">{favorites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
              {rest.length > 0 && <optgroup label={favorites.length ? "Other spots" : "Your spots"}>{rest.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>}
            </select>
          </label>
        )}
        <label>Note<input value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={kind === "leftovers" ? "Sunday's chili" : "Pizza with the kids"} /></label>
      </div>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Adding…" : "Add to plan"}</button>
    </form>
  );
}
