import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import Figure, { PageHead } from "./Figure";
import Who from "./Who";
import { supabase, errMsg, isoDate, MEALS, MEAL_LABEL, AUDIENCE_LABEL, type Audience, type Meal } from "../supabase";
import { PLAN_OUT_LABEL, PLAN_TO_OUT, useSpots, type PlanOutKind } from "../eatingOut";
import { planDraft } from "./EatingOut";

// A slot holds either a recipe or an eating-out block (dine out, takeout, delivery, leftovers).
// Recipes added with "Plan" start in the tray (no day or meal yet) until they're dragged onto a slot.
interface Entry {
  id: string; day: string | null; meal_type: Meal | null; audience: Audience; recipe_id: number | null;
  out_kind: PlanOutKind | null; spot_id: string | null; note: string | null;
  recipes: { title: string; emoji: string; audiences: Audience[] } | null;
  added_by: string | null;
}
const COLS = "id, day, meal_type, audience, recipe_id, out_kind, spot_id, note, added_by, recipes(title, emoji, audiences)";

// Where a meal can land: the tray, or a day and meal ("2026-12-16|dinner").
type Target = "tray" | `${string}|${Meal}`;
interface Drag { entry: Entry; x: number; y: number; over: Target | null }

const LONG_PRESS_MS = 280;  // touch: hold this long to pick a meal up, so a swipe still scrolls
const SLOP_PX = 8;          // movement allowed before a press counts as a scroll (touch) or a drag (mouse)
const EDGE_PX = 72;         // auto-scroll when dragging this close to the top or bottom of the screen

const entryName = (e: Entry) => e.out_kind ? PLAN_OUT_LABEL[e.out_kind] : e.recipes?.title ?? "meal";
const canDrop = (e: Entry, t: Target) => t !== "tray" || !e.out_kind; // eating-out blocks always have a slot

function targetAt(x: number, y: number): Target | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drop]");
  return (el?.dataset.drop as Target | undefined) ?? null;
}

export default function MealPlan({ ctx }: { ctx: Ctx }) {
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tray, setTray] = useState<Entry[]>([]);
  const [logged, setLogged] = useState<Set<string>>(new Set());
  const [outFor, setOutFor] = useState<{ day: string; meal: Meal } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [picked, setPicked] = useState<Entry | null>(null); // tap fallback: tap a meal, then tap where it goes
  const dragRef = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const spots = useSpots(ctx.householdId, ctx.version);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const from = isoDate(days[0]), to = isoDate(days[6]);

  useEffect(() => {
    supabase.from("meal_plan").select(COLS)
      .eq("household_id", ctx.householdId).gte("day", from).lte("day", to)
      .then(({ data }) => setEntries((data ?? []) as unknown as Entry[]));
    supabase.from("meals_out").select("plan_id").eq("household_id", ctx.householdId).gte("day", from).lte("day", to).not("plan_id", "is", null)
      .then(({ data }) => setLogged(new Set((data ?? []).map((r) => r.plan_id as string))));
  }, [ctx.householdId, ctx.version, from, to]);

  useEffect(() => {
    supabase.from("meal_plan").select(COLS).eq("household_id", ctx.householdId).is("day", null).order("created_at")
      .then(({ data }) => setTray((data ?? []) as unknown as Entry[]));
  }, [ctx.householdId, ctx.version]);

  // iPhone: once a meal is picked up, stop the page from scrolling under the finger. This has to be a
  // non-passive listener that exists before the touch starts, so it's registered once and checks the ref.
  useEffect(() => {
    const block = (ev: TouchEvent) => { if (dragRef.current) ev.preventDefault(); };
    document.addEventListener("touchmove", block, { passive: false });
    return () => document.removeEventListener("touchmove", block);
  }, []);

  async function remove(id: string) {
    if (picked?.id === id) setPicked(null);
    await supabase.from("meal_plan").delete().eq("id", id); ctx.refresh();
  }

  // Move a meal to a slot or back to the tray. The screen updates first; the database catches up.
  async function place(e: Entry, t: Target) {
    setPicked(null);
    if (!canDrop(e, t)) return;
    const [day, meal] = t === "tray" ? [null, null] : (t.split("|") as [string, Meal]);
    if (e.day === day && e.meal_type === meal) return;
    const moved = { ...e, day, meal_type: meal };
    setTray((list) => day ? list.filter((x) => x.id !== e.id) : [...list.filter((x) => x.id !== e.id), moved]);
    setEntries((list) => day ? [...list.filter((x) => x.id !== e.id), moved] : list.filter((x) => x.id !== e.id));
    const { error } = await supabase.from("meal_plan").update({ day, meal_type: meal }).eq("id", e.id);
    if (error) ctx.toast(errMsg(error));
    else if (day) ctx.toast(`${entryName(e)}: ${new Date(day + "T00:00:00").toLocaleDateString(undefined, { weekday: "long" })} ${MEAL_LABEL[meal!].toLowerCase()}`);
    ctx.refresh();
  }

  // Drag with a mouse, a finger or a pen. Mouse and pen: press and move. Touch: press and hold briefly,
  // then move (a quick swipe still scrolls the page), or press the grip to drag straight away.
  // Touch uses touch events rather than pointer events: once the hold has picked a meal up, cancelling
  // touchmove keeps the page still, whereas a pointer stream gets cancelled as soon as the page pans.
  function press(e: Entry, from: HTMLElement, sx: number, sy: number, touch: { identifier: number } | null, pointerId: number | null) {
    if (from.closest("button, select, input, a")) return;
    const grip = !!from.closest(".grip");
    let x = sx, y = sy, active = false, frame = 0;
    const timer = touch && !grip ? window.setTimeout(() => begin(), LONG_PRESS_MS) : 0;

    const set = (d: Drag | null) => { dragRef.current = d; setDrag(d); };
    function begin() {
      active = true; suppressClick.current = true; setPicked(null);
      window.getSelection()?.removeAllRanges();
      navigator.vibrate?.(8);
      set({ entry: e, x, y, over: targetAt(x, y) });
      frame = requestAnimationFrame(scroll);
    }
    // Keep scrolling while the finger rests near the top or bottom edge, so far-off days are reachable.
    function scroll() {
      const h = window.innerHeight;
      const dy = y < EDGE_PX ? -(EDGE_PX - y) / 4 : y > h - EDGE_PX ? (y - (h - EDGE_PX)) / 4 : 0;
      if (dy) { window.scrollBy(0, dy); set({ entry: e, x, y, over: targetAt(x, y) }); }
      frame = requestAnimationFrame(scroll);
    }
    function moveTo(nx: number, ny: number, ev: Event) {
      x = nx; y = ny;
      if (!active) {
        if (Math.hypot(x - sx, y - sy) < SLOP_PX / (grip ? 2 : 1)) return;
        if (touch && !grip) return finish(false); // moved before the hold finished: it's a scroll
        begin();
      }
      if (ev.cancelable) ev.preventDefault();
      set({ entry: e, x, y, over: targetAt(x, y) });
    }
    function finish(drop: boolean) {
      clearTimeout(timer); cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", pmove);
      window.removeEventListener("pointerup", pup);
      window.removeEventListener("pointercancel", pcancel);
      window.removeEventListener("touchmove", tmove);
      window.removeEventListener("touchend", tend);
      window.removeEventListener("touchcancel", tcancel);
      if (!active) return;
      const over = drop ? targetAt(x, y) : null;
      set(null);
      if (over) place(e, over);
      window.setTimeout(() => { suppressClick.current = false; }, 0);
    }
    const mine = (ev: TouchEvent) => touch ? Array.from(ev.changedTouches).find((t) => t.identifier === touch.identifier) : undefined;
    const pmove = (ev: PointerEvent) => { if (ev.pointerId === pointerId) moveTo(ev.clientX, ev.clientY, ev); };
    const pup = (ev: PointerEvent) => { if (ev.pointerId === pointerId) { x = ev.clientX; y = ev.clientY; finish(true); } };
    const pcancel = (ev: PointerEvent) => { if (ev.pointerId === pointerId) finish(false); };
    const tmove = (ev: TouchEvent) => { const t = mine(ev); if (t) moveTo(t.clientX, t.clientY, ev); };
    const tend = (ev: TouchEvent) => { const t = mine(ev); if (t) { x = t.clientX; y = t.clientY; finish(true); } };
    const tcancel = (ev: TouchEvent) => { if (mine(ev)) finish(false); };
    if (touch) {
      window.addEventListener("touchmove", tmove, { passive: false });
      window.addEventListener("touchend", tend);
      window.addEventListener("touchcancel", tcancel);
    } else {
      window.addEventListener("pointermove", pmove);
      window.addEventListener("pointerup", pup);
      window.addEventListener("pointercancel", pcancel);
    }
  }

  // Tap (or Enter/Space) on a meal picks it up; tap a slot's "Put here" to drop it.
  function tap(e: Entry) {
    if (suppressClick.current) return;
    setPicked((p) => (p?.id === e.id ? null : e));
  }

  async function setAudience(e: Entry, audience: Audience) {
    setTray((list) => list.map((x) => (x.id === e.id ? { ...x, audience } : x)));
    const { error } = await supabase.from("meal_plan").update({ audience }).eq("id", e.id);
    if (error) ctx.toast(errMsg(error));
    ctx.refresh();
  }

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
  const moving = drag?.entry ?? picked;

  // Props that make a planned meal draggable and tappable.
  const handle = (e: Entry, label: string) => ({
    role: "button", tabIndex: 0, "aria-pressed": picked?.id === e.id,
    "aria-label": `${label}. Drag to a day, or tap to pick up`,
    onPointerDown: (ev: React.PointerEvent<HTMLElement>) => {
      if (ev.pointerType !== "touch" && ev.button === 0) press(e, ev.target as HTMLElement, ev.clientX, ev.clientY, null, ev.pointerId);
    },
    onTouchStart: (ev: React.TouchEvent<HTMLElement>) => {
      const t = ev.changedTouches[0];
      if (t && ev.touches.length === 1) press(e, ev.target as HTMLElement, t.clientX, t.clientY, t, null);
    },
    onClick: (ev: React.MouseEvent) => { if (!(ev.target as HTMLElement).closest("button, select, input, a")) tap(e); },
    onKeyDown: (ev: React.KeyboardEvent) => {
      if ((ev.key === "Enter" || ev.key === " ") && ev.target === ev.currentTarget) { ev.preventDefault(); tap(e); }
    },
  });
  const lifted = (e: Entry) => `${drag?.entry.id === e.id ? " lifted" : ""}${picked?.id === e.id ? " picked" : ""}`;
  const dropCls = (t: Target) => moving && canDrop(moving, t) ? ` drop-ok${drag?.over === t ? " drop-over" : ""}` : "";
  const grip = <span className="grip" aria-hidden="true" />;

  return (
    <section className={drag ? "plan-dragging" : undefined}>
      <PageHead title="Meal plan" lede="A week of meals for everyone at the table, adults to infants, and nights off from cooking" figure="table" tint="fri">
        <div className="summary">
          <div className="figure"><b>{cooking.length}</b><span>meals to cook this week</span></div>
          <div className="figure"><b>{out.length}</b><span>meals out or ordered in</span></div>
          <div className="figure signal"><b>{7 - new Set(entries.map((e) => e.day)).size}</b><span>days still open</span></div>
          <button type="button" onClick={() => ctx.share("plan")}>Share my plan</button>
        </div>
      </PageHead>
      <div className="toolbar">
        <button type="button" className="ghost" onClick={() => shift(-7)}>Previous week</button>
        <b className="range">{fmt(days[0])} to {fmt(days[6])}</b>
        <button type="button" className="ghost" onClick={() => shift(7)}>Next week</button>
        <span className="grow" />
        <button type="button" className="primary" onClick={shopForWeek} disabled={!cooking.length}>Shop for this week</button>
      </div>

      <div className={`plan-tray${dropCls("tray")}`} data-drop="tray" aria-label="Meals to schedule">
        <div className="plan-tray-head">
          <h2>To schedule{tray.length > 0 && <small> {tray.length}</small>}</h2>
          {picked && !picked.day && <span className="muted small">Now tap “Put here” on a day</span>}
          {picked?.day && !picked.out_kind && <button type="button" className="sm" onClick={() => place(picked, "tray")}>Back to tray</button>}
          {picked && <button type="button" className="ghost sm" onClick={() => setPicked(null)}>Cancel</button>}
        </div>
        {tray.length === 0
          ? <p className="hint">Tap “Plan” on any recipe and it lands here. Then drag it onto a day and meal, or tap it and pick a slot.</p>
          : <ul className="plan-tray-list">
              {tray.map((e) => {
                const auds = e.recipes?.audiences ?? [];
                return (
                  <li key={e.id} className={`planned in-tray${lifted(e)}`} {...handle(e, e.recipes?.title ?? "Meal")}>
                    <span className="planned-title">{grip}{e.recipes?.title}</span>
                    <div className="planned-foot">
                      {auds.length > 1
                        ? <select className="sm" aria-label={`Who ${e.recipes?.title} is for`} value={e.audience} onChange={(ev) => setAudience(e, ev.target.value as Audience)}>
                            {auds.map((a) => <option key={a} value={a}>{AUDIENCE_LABEL[a]}</option>)}
                          </select>
                        : <small>{AUDIENCE_LABEL[e.audience]}</small>}
                      <Who people={ctx.people} id={e.added_by} verb="Planned" />
                      <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${e.recipes?.title ?? "meal"}`}>Remove</button>
                    </div>
                  </li>
                );
              })}
            </ul>}
      </div>

      {outFor && <OutBlockForm ctx={ctx} day={outFor.day} meal={outFor.meal} spots={spots} onDone={() => setOutFor(null)} />}
      <div className="week">
        {days.map((d) => {
          const key = isoDate(d);
          const weekday = d.toLocaleDateString(undefined, { weekday: "long" });
          return (
            <div key={key} className={`day d${d.getDay()}${key === todayKey ? " today" : ""}`}>
              <h2>{d.toLocaleDateString(undefined, { weekday: "short" })}<small>{fmt(d)}</small></h2>
              {MEALS.map((m) => {
                const t: Target = `${key}|${m}`;
                const list = entries.filter((e) => e.day === key && e.meal_type === m);
                const here = !!picked && picked.day === key && picked.meal_type === m;
                return (
                  <div key={m} className={`slot${dropCls(t)}`} data-drop={t}>
                    <div className="slot-label">{MEAL_LABEL[m]}</div>
                    {list.length === 0 && !picked && <div className="slot-empty">Nothing planned</div>}
                    {list.map((e) => e.out_kind ? (
                      <div key={e.id} className={`planned out out-${e.out_kind}${lifted(e)}`} {...handle(e, PLAN_OUT_LABEL[e.out_kind])}>
                        <span className="planned-title">{grip}<span><b>{PLAN_OUT_LABEL[e.out_kind]}</b>{spotName(e.spot_id) || e.note ? <>: {spotName(e.spot_id) ?? e.note}</> : null}</span></span>
                        {spotName(e.spot_id) && e.note && <small className="out-note">{e.note}</small>}
                        <div className="planned-foot">
                          {PLAN_TO_OUT[e.out_kind] && key <= todayKey && (logged.has(e.id)
                            ? <small>Logged</small>
                            : <button type="button" className="sm" onClick={() => ctx.logMealOut(planDraft({ ...e, day: key, meal_type: m, out_kind: e.out_kind! }, spots))}>Log it</button>)}
                          <span className="grow" />
                          <Who people={ctx.people} id={e.added_by} verb="Planned" />
                          <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${PLAN_OUT_LABEL[e.out_kind]}`}>Remove</button>
                        </div>
                      </div>
                    ) : (
                      <div key={e.id} className={`planned${lifted(e)}`} {...handle(e, e.recipes?.title ?? "Meal")}>
                        <span className="planned-title">{grip}{e.recipes?.title}</span>
                        <div className="planned-foot">
                          <small>{AUDIENCE_LABEL[e.audience]}</small>
                          <Who people={ctx.people} id={e.added_by} verb="Planned" />
                          <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${e.recipes?.title ?? "meal"}`}>Remove</button>
                        </div>
                      </div>
                    ))}
                    {picked && !here && (
                      <button type="button" className="slot-put" onClick={() => place(picked, t)}
                        aria-label={`Put ${entryName(picked)} on ${weekday} ${MEAL_LABEL[m].toLowerCase()}`}>Put here</button>
                    )}
                    {!picked && list.every((e) => !e.out_kind) && (
                      <button type="button" className="link slot-out" onClick={() => setOutFor({ day: key, meal: m })}
                        aria-label={`Not cooking ${weekday} ${MEAL_LABEL[m].toLowerCase()}`}>Not cooking</button>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!entries.length && !tray.length && <div className="empty"><Figure name="table" className="empty-figure" /><p>Nothing planned yet. <button type="button" className="link" onClick={() => ctx.go("recipes")}>Browse recipes</button> or <button type="button" className="link" onClick={() => ctx.go("out")}>pick a spot to eat out</button>.</p></div>}
      {drag && (
        <div className="drag-ghost" style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }} aria-hidden="true">
          {entryName(drag.entry)}
        </div>
      )}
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
