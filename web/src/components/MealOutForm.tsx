import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, MEALS, MEAL_LABEL, type Meal } from "../supabase";
import { OUT_KIND_LABEL, money, parseMoney, type LineItem, type OutDraft, type OutKind, type Spot } from "../eatingOut";

interface Row { name: string; quantity: string; price: string }
const toRow = (i: LineItem): Row => ({ name: i.name, quantity: String(i.quantity || 1), price: i.price === null ? "" : i.price.toFixed(2) });
const moneyStr = (n: number | null | undefined) => (n === null || n === undefined ? "" : n.toFixed(2));

// Log or edit a meal out. When it comes from a receipt, everything the reader found is
// shown here to check and change before anything is saved.
export default function MealOutForm({ ctx, draft, spots, onDone }: {
  ctx: Ctx; draft: OutDraft; spots: Spot[]; onDone: (saved: boolean) => void;
}) {
  const track = ctx.cooking.track_spending;
  const [place, setPlace] = useState(draft.place ?? spots.find((s) => s.id === draft.spot_id)?.name ?? "");
  const [day, setDay] = useState(draft.day ?? isoDate(new Date()));
  const [meal, setMeal] = useState<Meal>(draft.meal_type ?? (new Date().getHours() < 11 ? "breakfast" : new Date().getHours() < 16 ? "lunch" : "dinner"));
  const [kind, setKind] = useState<OutKind>(draft.kind ?? "dine_in");
  const [people, setPeople] = useState(String(draft.people ?? Math.max(1, ctx.cooking.servings || 1)));
  const [rows, setRows] = useState<Row[]>((draft.items ?? []).map(toRow));
  const [subtotal, setSubtotal] = useState(moneyStr(draft.subtotal));
  const [tax, setTax] = useState(moneyStr(draft.tax));
  const [tip, setTip] = useState(moneyStr(draft.tip));
  const [total, setTotal] = useState(moneyStr(draft.total));
  const [rating, setRating] = useState<number | null>(draft.rating ?? null);
  const [notes, setNotes] = useState(draft.notes ?? "");
  const [saveSpot, setSaveSpot] = useState(false);
  const [busy, setBusy] = useState(false);

  const match = spots.find((s) => s.name.toLowerCase() === place.trim().toLowerCase()) ?? null;
  const itemSum = rows.reduce((n, r) => n + (parseMoney(r.price) ?? 0), 0);
  const nPeople = Math.round(Number(people));
  const badPeople = !Number.isFinite(nPeople) || nPeople < 1 || nPeople > 50;
  const badMoney = track && [subtotal, tax, tip, total].some((s) => s.trim() !== "" && parseMoney(s) === null);
  const badRow = rows.some((r) => r.name.trim() && r.price.trim() !== "" && parseMoney(r.price) === null);

  const setRow = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!place.trim()) return ctx.toast("Where did you eat? Please add the place");
    if (badPeople) return ctx.toast("Number of people should be 1 to 50");
    if (badMoney || badRow) return ctx.toast("Please check the amounts: numbers only, like 12.50");
    setBusy(true);
    let spotId = match?.id ?? null;
    if (!spotId && saveSpot) {
      const { data, error } = await supabase.from("spots")
        .insert({ household_id: ctx.householdId, name: place.trim(), kind: kind === "dine_in" ? "restaurant" : "takeout" })
        .select("id").single();
      if (error) { setBusy(false); return ctx.toast(errMsg(error)); }
      spotId = data.id;
    }
    const items = rows.filter((r) => r.name.trim()).map((r) => ({
      name: r.name.trim().slice(0, 80), quantity: Math.max(1, Math.round(Number(r.quantity) || 1)),
      price: parseMoney(r.price),
    }));
    // With tracking off the amounts aren't shown, so they're left as they were.
    const amounts: Record<string, number | null> = track ? {
      subtotal: parseMoney(subtotal), tax: parseMoney(tax), tip: parseMoney(tip),
      total: parseMoney(total) ?? (itemSum > 0 && !subtotal && !tax && !tip ? Math.round(itemSum * 100) / 100 : null),
    } : {};
    const row = {
      household_id: ctx.householdId, spot_id: spotId, place: place.trim(), day, meal_type: meal, kind, people: nPeople, items,
      ...amounts, rating, notes: notes.trim() || null, receipt_path: draft.receipt_path ?? null, plan_id: draft.plan_id ?? null,
    };
    const { household_id: _h, ...patch } = row;
    const { error } = draft.id
      ? await supabase.from("meals_out").update(patch).eq("id", draft.id)
      : await supabase.from("meals_out").insert(row);
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(draft.id ? "Saved your changes" : `Logged ${place.trim()}`); ctx.refresh(); onDone(true);
  }

  return (
    <form className="tray composer out-form" onSubmit={save}>
      <div className="row gap wrap"><h2 className="grow">{draft.id ? "Edit meal out" : draft.fromReceipt ? "Check what we read" : "Log a meal out"}</h2>
        <button type="button" className="ghost sm" onClick={() => onDone(false)}>Cancel</button></div>
      {draft.fromReceipt && <p className="note">Read from your receipt. Check the place, date, items{track ? " and amounts" : ""}, fix anything that's off, then save. Nothing is logged until you do.</p>}
      <div className="filter-grid">
        <label>Place<input list="spot-names" value={place} maxLength={80} onChange={(e) => setPlace(e.target.value)} placeholder="Joe's Pizza" required /></label>
        <label>Date<input type="date" value={day} onChange={(e) => setDay(e.target.value)} required /></label>
        <label>Meal<select value={meal} onChange={(e) => setMeal(e.target.value as Meal)}>{MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}</select></label>
        <label>People<input inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value)} aria-invalid={badPeople} /></label>
      </div>
      <datalist id="spot-names">{spots.map((s) => <option key={s.id} value={s.name} />)}</datalist>
      {place.trim() && !match && <label className="check-row toggles"><input type="checkbox" checked={saveSpot} onChange={(e) => setSaveSpot(e.target.checked)} /> Also save {place.trim()} to my spots</label>}
      <div className="seg" role="group" aria-label="How">
        {(Object.keys(OUT_KIND_LABEL) as OutKind[]).map((k) => <button type="button" key={k} className={kind === k ? "on" : ""} aria-pressed={kind === k} onClick={() => setKind(k)}>{OUT_KIND_LABEL[k]}</button>)}
      </div>

      <div className="field-label">What you had <small className="muted">(optional)</small></div>
      <div className="line-items">
        {rows.map((r, i) => (
          <div key={i} className="line-item">
            <input aria-label="Item" value={r.name} maxLength={80} onChange={(e) => setRow(i, { name: e.target.value })} placeholder="Pad see ew" />
            <input aria-label="Quantity" className="qty" inputMode="numeric" value={r.quantity} onChange={(e) => setRow(i, { quantity: e.target.value })} />
            {track && <input aria-label="Price" className="price" inputMode="decimal" value={r.price} placeholder="0.00" onChange={(e) => setRow(i, { price: e.target.value })} aria-invalid={r.price.trim() !== "" && parseMoney(r.price) === null} />}
            <button type="button" className="ghost sm" aria-label={`Remove ${r.name || "item"}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        <button type="button" className="ghost sm" onClick={() => setRows([...rows, { name: "", quantity: "1", price: "" }])}>Add an item</button>
      </div>

      {track ? (
        <div className="filter-grid money-grid">
          <label>Subtotal<input inputMode="decimal" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} placeholder={itemSum ? itemSum.toFixed(2) : "0.00"} /></label>
          <label>Tax<input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} placeholder="0.00" /></label>
          <label>Tip<input inputMode="decimal" value={tip} onChange={(e) => setTip(e.target.value)} placeholder="0.00" /></label>
          <label>Total paid<input inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder={itemSum ? itemSum.toFixed(2) : "0.00"} /></label>
        </div>
      ) : <p className="hint">Amounts aren't kept. Switch on spending tracking under Spending if you'd like totals.</p>}
      {track && total === "" && itemSum > 0 && <p className="hint">Left blank, the total is the items added up: {money(itemSum)}.</p>}

      <div className="row gap wrap">
        <span className="field-label">How was it?</span>
        <div className="chips" role="group" aria-label="Rating">
          {[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={rating === n ? "chip on" : "chip"} aria-pressed={rating === n} onClick={() => setRating(rating === n ? null : n)}>{n}</button>)}
        </div>
        <small className="muted">out of 5</small>
      </div>
      <label className="field">Notes<textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Get the spicy version next time" /></label>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : draft.id ? "Save changes" : "Save to my log"}</button>
    </form>
  );
}
