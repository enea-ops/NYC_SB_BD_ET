import { useMemo, useState } from "react";
import type { Ctx } from "../App";
import Figure from "./Figure";
import { supabase, errMsg, isoDate, MEALS, MEAL_LABEL, type Meal } from "../supabase";
import { BOROUGHS, tagify, useCuisines, useNeighborhoods } from "../social";
import {
  GOOD_FOR_LABEL, PLAN_OUT_LABEL, SPOT_KIND_LABEL, mapsLink, priceLabel,
  type GoodFor, type MealOut, type OutDraft, type PlanOutKind, type Spot, type SpotKind,
} from "../eatingOut";

type Show = "all" | "favorites" | "been" | "want_to_try";

// The household's own guide to good local places. Only people in the household see it;
// a spot reaches anyone else only when someone shares it to Community.
export default function Spots({ ctx, spots, log, onLog }: {
  ctx: Ctx; spots: Spot[]; log: MealOut[]; onLog: (d: OutDraft) => void;
}) {
  const hoods = useNeighborhoods();
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [hood, setHood] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [editing, setEditing] = useState<Spot | "new" | null>(null);

  const hoodLabel = (slug: string | null) => hoods.find((h) => h.slug === slug)?.label ?? null;
  const visits = useMemo(() => {
    const m = new Map<string, { n: number; last: string }>();
    for (const v of log) if (v.spot_id) {
      const cur = m.get(v.spot_id);
      m.set(v.spot_id, { n: (cur?.n ?? 0) + 1, last: !cur || v.day > cur.last ? v.day : cur.last });
    }
    return m;
  }, [log]);
  const cuisines = [...new Set(spots.map((s) => s.cuisine).filter(Boolean) as string[])].sort();
  const usedHoods = new Set(spots.map((s) => s.neighborhood).filter(Boolean));

  const shown = spots.filter((s) =>
    (show === "all" || (show === "favorites" ? s.favorite : s.status === show))
    && (!hood || s.neighborhood === hood) && (!cuisine || s.cuisine === cuisine)
    && (!q.trim() || `${s.name} ${s.cuisine ?? ""} ${s.dishes.join(" ")} ${s.notes ?? ""} ${hoodLabel(s.neighborhood) ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || (b.rating ?? 0) - (a.rating ?? 0) || a.name.localeCompare(b.name));

  if (editing) return <SpotForm ctx={ctx} spot={editing === "new" ? null : editing} onDone={() => setEditing(null)} />;

  return (
    <div className="col gap">
      <div className="toolbar">
        <button type="button" className="primary" onClick={() => setEditing("new")}>Add a spot</button>
        <input className="grow" aria-label="Search your spots" placeholder="Search by name, dish or note" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {spots.length > 0 && (
        <div className="row gap wrap">
          <div className="chips" role="group" aria-label="Show">
            {([["all", "All"], ["favorites", "Favorites"], ["been", "Been"], ["want_to_try", "Want to try"]] as const).map(([id, l]) => (
              <button type="button" key={id} className={show === id ? "chip on" : "chip"} aria-pressed={show === id} onClick={() => setShow(id)}>{l}</button>
            ))}
          </div>
          <select className="chip-select" aria-label="Neighborhood" value={hood} onChange={(e) => setHood(e.target.value)}>
            <option value="">Any neighborhood</option>
            {hoods.filter((h) => usedHoods.has(h.slug)).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}
          </select>
          {cuisines.length > 1 && (
            <select className="chip-select" aria-label="Cuisine" value={cuisine} onChange={(e) => setCuisine(e.target.value)}>
              <option value="">Any cuisine</option>
              {cuisines.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
      )}
      <p className="hint">Only your household sees your spots. Share one to Community when you want friends to know about it.</p>

      {spots.length === 0 && <div className="empty"><Figure name="takeout" className="empty-figure" /><p>No spots yet. Add the places you love and the ones you want to try, with the dishes worth ordering.</p></div>}
      {spots.length > 0 && shown.length === 0 && <p className="muted">No spots match. <button type="button" className="link" onClick={() => { setQ(""); setShow("all"); setHood(""); setCuisine(""); }}>Clear filters</button></p>}

      <div className="shelf">
        {shown.map((s) => (
          <SpotCard key={s.id} ctx={ctx} s={s} hood={hoodLabel(s.neighborhood)} visits={visits.get(s.id)}
            onEdit={() => setEditing(s)} onLog={() => onLog({ spot_id: s.id, place: s.name, kind: s.kind === "takeout" ? "takeout" : "dine_in" })} />
        ))}
      </div>
    </div>
  );
}

function SpotCard({ ctx, s, hood, visits, onEdit, onLog }: {
  ctx: Ctx; s: Spot; hood: string | null; visits?: { n: number; last: string }; onEdit: () => void; onLog: () => void;
}) {
  const [panel, setPanel] = useState<"plan" | "share" | null>(null);
  async function toggleFavorite() {
    const { error } = await supabase.from("spots").update({ favorite: !s.favorite }).eq("id", s.id);
    if (error) return ctx.toast(errMsg(error));
    ctx.refresh();
  }
  async function remove() {
    if (!window.confirm(`Remove ${s.name} from your spots? Meals you logged there stay in your log.`)) return;
    const { error } = await supabase.from("spots").delete().eq("id", s.id);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Removed ${s.name}`); ctx.refresh();
  }
  const fmt = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });

  return (
    <article className="label spot">
      <div className="label-main">
        <div className="grow col">
          <div className="row gap wrap spot-title">
            <h3 className="name grow">{s.name}</h3>
            <button type="button" className={`sm fav ${s.favorite ? "on" : ""}`} aria-pressed={s.favorite} onClick={toggleFavorite}>{s.favorite ? "Favorite" : "Mark favorite"}</button>
          </div>
          <div className="meta">
            <span>{SPOT_KIND_LABEL[s.kind]}</span>
            {s.cuisine && <span>{s.cuisine}</span>}
            {hood && <span>{hood}</span>}
            {s.price && <span className="mono">{priceLabel(s.price)}</span>}
            {s.rating && <span className="mono">{s.rating}/5</span>}
            {s.status === "want_to_try" && <span className="pill diet">Want to try</span>}
          </div>
          {s.dishes.length > 0 && <p className="small"><b>Order:</b> {s.dishes.join(", ")}</p>}
          {s.good_for.length > 0 && <div className="tags">{s.good_for.map((g) => <span key={g} className="pill">{GOOD_FOR_LABEL[g]}</span>)}</div>}
          {s.notes && <p className="small muted spot-notes">{s.notes}</p>}
          <p className="small muted">{visits ? `${visits.n} ${visits.n === 1 ? "visit" : "visits"} logged, last ${fmt(visits.last)}` : "No visits logged yet"}{" · "}<a href={mapsLink(s.name, hood)} target="_blank" rel="noreferrer">Look up on a map</a></p>
        </div>
      </div>
      {panel === "plan" && <PlanSpot ctx={ctx} s={s} onDone={() => setPanel(null)} />}
      {panel === "share" && <ShareSpot ctx={ctx} s={s} onDone={() => setPanel(null)} />}
      <div className="label-foot">
        <div className="actions wrap">
          <button type="button" className="ghost sm" onClick={onLog}>Log a visit</button>
          <button type="button" className="ghost sm" aria-expanded={panel === "plan"} onClick={() => setPanel(panel === "plan" ? null : "plan")}>Plan it</button>
          <button type="button" className="ghost sm" aria-expanded={panel === "share"} onClick={() => setPanel(panel === "share" ? null : "share")}>Share</button>
          <button type="button" className="ghost sm" onClick={onEdit}>Edit</button>
          <button type="button" className="ghost sm" onClick={remove}>Remove</button>
        </div>
      </div>
    </article>
  );
}

function PlanSpot({ ctx, s, onDone }: { ctx: Ctx; s: Spot; onDone: () => void }) {
  const [day, setDay] = useState(isoDate(new Date()));
  const [meal, setMeal] = useState<Meal>("dinner");
  const [kind, setKind] = useState<PlanOutKind>(s.kind === "takeout" ? "takeout" : "dine_out");
  async function add() {
    const { error } = await supabase.from("meal_plan").insert({ household_id: ctx.householdId, day, meal_type: meal, out_kind: kind, spot_id: s.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${s.name} is on your meal plan`); ctx.refresh(); onDone();
  }
  return (
    <div className="spot-panel filter-grid">
      <label>Day<input type="date" value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label>Meal<select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>{MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select></label>
      <label>How<select value={kind} onChange={(e) => setKind(e.target.value as PlanOutKind)}>{(["dine_out", "takeout", "delivery"] as const).map((k) => <option key={k} value={k}>{PLAN_OUT_LABEL[k]}</option>)}</select></label>
      <button type="button" className="primary sm" onClick={add}>Add to meal plan</button>
    </div>
  );
}

function ShareSpot({ ctx, s, onDone }: { ctx: Ctx; s: Spot; onDone: () => void }) {
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<"followers" | "public">("followers");
  const [busy, setBusy] = useState(false);
  async function share() {
    setBusy(true);
    const tags = [s.cuisine, "eating-out"].filter(Boolean).map((t) => tagify(t!)).filter(Boolean);
    const { error } = await supabase.rpc("publish_spot", { p_spot: s.id, p_body: body.trim() || null, p_tags: tags, p_audience: audience });
    setBusy(false);
    if (error) return ctx.toast(/profile/i.test(error.message) ? "Set up your Community profile first, then share" : errMsg(error));
    ctx.toast(`Shared ${s.name} to Community`); onDone();
  }
  return (
    <div className="spot-panel col gap">
      <p className="hint">Shares the name, neighborhood, cuisine, price, dishes and what it's good for. Your notes, rating and visits stay private.</p>
      <textarea rows={2} maxLength={2000} aria-label="Say something about it" placeholder="Why you love it" value={body} onChange={(e) => setBody(e.target.value)} />
      <div className="row gap wrap">
        <div className="seg" role="group" aria-label="Who can see it">
          {([["followers", "Followers"], ["public", "Everyone"]] as const).map(([id, l]) => <button type="button" key={id} className={audience === id ? "on" : ""} aria-pressed={audience === id} onClick={() => setAudience(id)}>{l}</button>)}
        </div>
        <button type="button" className="primary sm" disabled={busy} onClick={share}>{busy ? "Sharing…" : "Share to Community"}</button>
      </div>
    </div>
  );
}

function SpotForm({ ctx, spot, onDone }: { ctx: Ctx; spot: Spot | null; onDone: () => void }) {
  const hoods = useNeighborhoods();
  const cuisines = useCuisines();
  const [name, setName] = useState(spot?.name ?? "");
  const [hood, setHood] = useState(spot?.neighborhood ?? "");
  const [cuisine, setCuisine] = useState(spot?.cuisine ?? "");
  const [kind, setKind] = useState<SpotKind>(spot?.kind ?? "restaurant");
  const [price, setPrice] = useState<number | null>(spot?.price ?? null);
  const [status, setStatus] = useState<Spot["status"]>(spot?.status ?? "been");
  const [favorite, setFavorite] = useState(spot?.favorite ?? false);
  const [rating, setRating] = useState<number | null>(spot?.rating ?? null);
  const [dishes, setDishes] = useState((spot?.dishes ?? []).join(", "));
  const [goodFor, setGoodFor] = useState<GoodFor[]>(spot?.good_for ?? []);
  const [notes, setNotes] = useState(spot?.notes ?? "");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return ctx.toast("Give the spot a name");
    const dishList = [...new Set(dishes.split(/[,\n]/).map((d) => d.trim().slice(0, 60)).filter(Boolean))].slice(0, 12);
    const row = {
      name: name.trim(), neighborhood: hood || null, cuisine: cuisine.trim().slice(0, 40) || null, kind, price, status,
      favorite, rating: status === "been" ? rating : null, dishes: dishList, good_for: goodFor, notes: notes.trim() || null,
    };
    setBusy(true);
    const { error } = spot
      ? await supabase.from("spots").update(row).eq("id", spot.id)
      : await supabase.from("spots").insert({ ...row, household_id: ctx.householdId });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(spot ? "Saved" : `Added ${row.name} to your spots`); ctx.refresh(); onDone();
  }

  return (
    <form className="tray composer" onSubmit={save}>
      <div className="row gap wrap"><h2 className="grow">{spot ? `Edit ${spot.name}` : "Add a spot"}</h2><button type="button" className="ghost sm" onClick={onDone}>Cancel</button></div>
      <div className="seg" role="group" aria-label="Been there?">
        {([["been", "Been there"], ["want_to_try", "Want to try"]] as const).map(([id, l]) => <button type="button" key={id} className={status === id ? "on" : ""} aria-pressed={status === id} onClick={() => setStatus(id)}>{l}</button>)}
      </div>
      <label className="field">Name<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Corner dumpling house" required /></label>
      <div className="filter-grid">
        <label>Neighborhood
          <select value={hood} onChange={(e) => setHood(e.target.value)}>
            <option value="">Not set</option>
            {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>)}
          </select>
        </label>
        <label>Cuisine<input list="cuisine-names" value={cuisine} maxLength={40} onChange={(e) => setCuisine(e.target.value)} placeholder="Thai" /></label>
        <label>Kind of place<select value={kind} onChange={(e) => setKind(e.target.value as SpotKind)}>{(Object.keys(SPOT_KIND_LABEL) as SpotKind[]).map((k) => <option key={k} value={k}>{SPOT_KIND_LABEL[k]}</option>)}</select></label>
      </div>
      <datalist id="cuisine-names">{cuisines.map((c) => <option key={c.slug} value={c.label} />)}</datalist>
      <div className="row gap wrap">
        <span className="field-label">Price</span>
        <div className="chips" role="group" aria-label="Price">
          {[1, 2, 3, 4].map((p) => <button type="button" key={p} className={price === p ? "chip on" : "chip"} aria-pressed={price === p} onClick={() => setPrice(price === p ? null : p)}>{priceLabel(p)}</button>)}
        </div>
        {status === "been" && <>
          <span className="field-label">Rating</span>
          <div className="chips" role="group" aria-label="Rating out of 5">
            {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={rating === n ? "chip on" : "chip"} aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)}>{n}</button>)}
          </div>
        </>}
      </div>
      <label className="check-row toggles"><input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} /> One of our favorites</label>
      <label className="field">Dishes worth ordering<input value={dishes} onChange={(e) => setDishes(e.target.value)} placeholder="Soup dumplings, scallion pancake" /><small className="muted">Separate with commas</small></label>
      <div className="field-label">Good for</div>
      <div className="chips" role="group" aria-label="Good for">
        {(Object.keys(GOOD_FOR_LABEL) as GoodFor[]).map((g) => {
          const on = goodFor.includes(g);
          return <button type="button" key={g} className={on ? "chip on" : "chip"} aria-pressed={on} onClick={() => setGoodFor(on ? goodFor.filter((x) => x !== g) : [...goodFor, g])}>{GOOD_FOR_LABEL[g]}</button>;
        })}
      </div>
      <label className="field">Notes<textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cash only. Go before 7 or wait. Ask for extra chili oil." /></label>
      <p className="hint">No address needed: the neighborhood and a map link are enough to find it again.</p>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : spot ? "Save changes" : "Add spot"}</button>
    </form>
  );
}
