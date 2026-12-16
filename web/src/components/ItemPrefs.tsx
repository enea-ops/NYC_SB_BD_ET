import { useState } from "react";
import type { Ctx } from "../App";
import { errMsg, type Ingredient } from "../supabase";
import { STORE_CHOICES, prefText, qualitiesFor, savePref, storeKey, type ItemPref, type Prefs } from "../itemPrefs";

// One line under an item: "Kirkland, cage free · Costco". Nothing when no preference is saved.
export function PrefLine({ pref }: { pref: ItemPref | undefined }) {
  if (!pref) return null;
  const t = prefText(pref);
  return (
    <span className="pref-line">
      {t && <span>{t}</span>}
      {pref.store && <span className="pref-store">{pref.store}</span>}
    </span>
  );
}

// Brand, store and qualities for one item. Saved for the whole household, so it follows the item from
// the pantry to the market list and back.
export function PrefEditor({ ctx, ing, prefs, onDone }: {
  ctx: Ctx; ing: Ingredient; prefs: Prefs; onDone: (saved: boolean) => void;
}) {
  const cur = prefs.get(ing.id);
  const [brand, setBrand] = useState(cur?.brand ?? "");
  const [store, setStore] = useState(cur?.store ?? "");
  const [qual, setQual] = useState<string[]>(cur?.qualities ?? []);
  const [busy, setBusy] = useState(false);
  // Stores this household already uses come first, then the common ones.
  const used = [...new Set([...prefs.values()].map((p) => p.store).filter((s): s is string => !!s))];
  const stores = [...new Map([...used, ...STORE_CHOICES].map((s) => [storeKey(s), s])).values()].slice(0, 10);
  const flip = (q: string) => setQual(qual.includes(q) ? qual.filter((x) => x !== q) : [...qual, q]);

  async function save() {
    setBusy(true);
    const { error } = await savePref(ctx.householdId, ing.id, { brand, store, qualities: qual });
    setBusy(false);
    if (error) { ctx.toast(errMsg(error)); return; }
    ctx.toast(brand.trim() || store.trim() || qual.length ? `Saved how you buy ${ing.name}` : `Cleared ${ing.name}’s brand and store`);
    onDone(true);
  }

  return (
    <div className="pref-edit" role="group" aria-label={`How you buy ${ing.name}`}>
      <div className="pref-field">
        <span className="pref-label" id={`q-${ing.id}`}>Quality</span>
        <div className="chips" role="group" aria-labelledby={`q-${ing.id}`}>
          {qualitiesFor(ing, qual).map((q) => (
            <button type="button" key={q} className={`chip ${qual.includes(q) ? "on" : ""}`} aria-pressed={qual.includes(q)} onClick={() => flip(q)}>{q}</button>
          ))}
        </div>
      </div>
      <label className="pref-field">
        <span className="pref-label">Brand</span>
        <input value={brand} maxLength={60} onChange={(e) => setBrand(e.target.value)} placeholder="Any brand, e.g. Kirkland" />
      </label>
      <div className="pref-field">
        <span className="pref-label" id={`s-${ing.id}`}>Where you buy it</span>
        <div className="chips" role="group" aria-labelledby={`s-${ing.id}`}>
          {stores.map((s) => {
            const on = storeKey(s) === storeKey(store);
            return <button type="button" key={s} className={`chip ${on ? "on" : ""}`} aria-pressed={on} onClick={() => setStore(on ? "" : s)}>{s}</button>;
          })}
        </div>
        <input value={store} maxLength={60} aria-label="Store name" onChange={(e) => setStore(e.target.value)} placeholder="Or type a store, e.g. Key Food" />
      </div>
      <div className="row gap">
        <button type="button" className="primary sm" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="ghost sm" onClick={() => onDone(false)}>Cancel</button>
      </div>
      <small className="muted">Saved for your household. The market list can group items by store, so it goes on that store’s trip.</small>
    </div>
  );
}
