import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";

import Figure, { PageHead } from "./Figure";
import AddItem from "./AddItem";
import { StorageNote, STORE_ORDER, guideFor } from "./Storage";
import { shownQty } from "../storeUnits";
import { supabase, errMsg, ING_COLS, STORE_IN_LABEL, type PantryItem, type StoreIn } from "../supabase";

interface Scanned { name: string; quantity: string; category: string; shelf_life_days: number; keep: boolean }

// Expiry is paused: use-by dates are still stored (expires_on) but not shown, and the nightly alerts are off.
// The pantry is grouped by where each item lives instead, with tips on keeping it fresh.
const PLACE_NOTE: Record<StoreIn, string> = {
  fridge: "Keep at 40°F (4°C) or colder",
  freezer: "Keep at 0°F (-18°C)",
  counter: "Room temperature, out of direct sun",
  pantry: "Cool, dry and dark",
};

export default function Pantry({ ctx }: { ctx: Ctx }) {
  const [items, setItems] = useState<PantryItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<Scanned[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.from("pantry_items").select(`id, quantity, expires_on, created_at, ingredients(${ING_COLS})`)
      .eq("household_id", ctx.householdId).order("created_at", { ascending: false })
      .then(({ data }) => setItems((data ?? []) as unknown as PantryItem[]));
  }, [ctx.householdId, ctx.version]);

  async function add(name: string, qty: string | null, aisle: string | null) {
    const { error } = await supabase.rpc("add_to_pantry", {
      p_household: ctx.householdId, p_name: name, p_quantity: qty, p_aisle: aisle,
    });
    if (error) { ctx.toast(errMsg(error)); return false; }
    ctx.toast(`Added ${name} to the pantry`); ctx.refresh();
    return true;
  }

  async function remove(id: string, label: string, how: string) {
    await supabase.from("pantry_items").delete().eq("id", id);
    ctx.toast(`${label} ${how}`); ctx.refresh();
  }

  // Storage + Edge Function: upload a receipt/fridge photo, let the AI chef read it
  async function scan(file: File) {
    setScanning(true); setScanned(null);
    try {
      const path = `${ctx.householdId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
      const up = await supabase.storage.from("receipts").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const { data, error } = await supabase.functions.invoke("ai-chef", {
        body: { action: "scan", household_id: ctx.householdId, path },
      });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      setScanned((data.items as Scanned[]).map((i) => ({ ...i, keep: true })));
    } catch (e) { ctx.toast(errMsg(e)); } finally { setScanning(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function addScanned() {
    const keep = (scanned ?? []).filter((s) => s.keep);
    for (const s of keep) {
      await supabase.rpc("add_to_pantry", {
        p_household: ctx.householdId, p_name: s.name, p_quantity: s.quantity || null, p_shelf_life_days: s.shelf_life_days,
      });
    }
    ctx.toast(`Added ${keep.length} items from your photo`); setScanned(null); ctx.refresh();
  }

  // Group by where the item is kept; items without a storage guide go last.
  const places = new Map<StoreIn | "other", PantryItem[]>();
  for (const i of items) {
    const where = guideFor(i.ingredients, ctx.guides)?.store_in ?? "other";
    places.set(where, [...(places.get(where) ?? []), i]);
  }
  for (const list of places.values()) list.sort((a, b) => a.ingredients.name.localeCompare(b.ingredients.name));
  const order = [...STORE_ORDER, "other" as const].filter((p) => places.has(p));
  const cold = (places.get("fridge")?.length ?? 0) + (places.get("freezer")?.length ?? 0);

  return (
    <section>
      <PageHead title="Your pantry" lede="What’s in your kitchen, and how to keep each thing fresh" figure="pantry" tint="thu">
        <div className="summary">
          <div className="figure"><b>{items.length}</b><span>items in pantry</span></div>
          <div className="figure signal"><b>{cold}</b><span>in the fridge or freezer</span></div>
          <button type="button" onClick={() => ctx.go("recipes")}>What can I cook?</button>
        </div>
      </PageHead>

      <div className="col gap">
        <AddItem ctx={ctx} placeholder="Add anything, e.g. strawberries" kitchenUnits onAdd={add} />
        <div className="actions">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={scanning}>{scanning ? "Reading photo…" : "Scan receipt or fridge photo"}</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && scan(e.target.files[0])} />
        </div>
      </div>

      {scanned && (
        <div className="panel">
          <div className="panel-head"><h2>Found {scanned.length} items. Add them to the pantry?</h2></div>
          {scanned.map((s, i) => (
            <label key={i} className="check-row">
              <input type="checkbox" checked={s.keep} onChange={() => setScanned(scanned.map((x, j) => j === i ? { ...x, keep: !x.keep } : x))} />
              <span>{s.name}</span> <small className="mono">{s.quantity}</small>
            </label>
          ))}
          <div className="row gap"><button type="button" className="primary" onClick={addScanned}>Add selected</button><button type="button" className="ghost" onClick={() => setScanned(null)}>Cancel</button></div>
        </div>
      )}

      {items.length === 0 && <div className="empty"><Figure name="emptyShelf" className="empty-figure" /><p>Your pantry is empty. Add what you have, or tick items off your market list and they land here automatically.</p></div>}

      {order.map((p) => (
        <div key={p} className="place">
          <div className="place-head">
            <h2>{p === "other" ? "Everything else" : STORE_IN_LABEL[p]}</h2>
            <small>{p === "other" ? "No storage tip for these yet" : PLACE_NOTE[p]}</small>
          </div>
          <div className="shelf">
            {places.get(p)!.map((i) => (
              <div key={i.id} className="label">
                <div className="label-main">
                  <div className="grow">
                    <div className="name">{i.ingredients.name}<small>{shownQty(i.ingredients, i.quantity).main ? `${shownQty(i.ingredients, i.quantity).main}, ` : ""}{i.ingredients.category}</small></div>
                  </div>
                </div>
                <StorageNote ing={i.ingredients} guides={ctx.guides} />
                <div className="label-foot">
                  <div className="actions">
                    <button type="button" className="ghost sm" title="Used it" onClick={() => remove(i.id, i.ingredients.name, "used up")}>Used</button>
                    <button type="button" className="ghost sm" title="Tossed it" onClick={() => remove(i.id, i.ingredients.name, "tossed")}>Tossed</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}
