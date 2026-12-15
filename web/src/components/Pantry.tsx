import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";

// Loaded only when the empty state shows, so the figures stay out of the main bundle.
const Drawer = lazy(() => import("@lucasmarkes/hairline/react").then((m) => ({ default: m.Drawer })));
import { supabase, freshness, errMsg, type PantryItem } from "../supabase";

interface Alert { id: number; message: string }
interface Scanned { name: string; quantity: string; category: string; shelf_life_days: number; keep: boolean }

export default function Pantry({ ctx }: { ctx: Ctx }) {
  const [items, setItems] = useState<PantryItem[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [exp, setExp] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<Scanned[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.from("pantry_items").select("id, quantity, expires_on, ingredients(id,name,emoji,category,shelf_life_days)")
      .eq("household_id", ctx.householdId).order("expires_on", { nullsFirst: false })
      .then(({ data }) => setItems((data ?? []) as unknown as PantryItem[]));
    supabase.from("expiry_alerts").select("id, message").eq("household_id", ctx.householdId).order("created_at", { ascending: false })
      .then(({ data }) => setAlerts((data ?? []) as Alert[]));
  }, [ctx.householdId, ctx.version]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.rpc("add_to_pantry", {
      p_household: ctx.householdId, p_name: name, p_quantity: qty || null, p_expires_on: exp || null,
    });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Added ${name} to the pantry`);
    setName(""); setQty(""); setExp(""); ctx.refresh();
  }

  async function remove(id: string, label: string, how: string) {
    await supabase.from("pantry_items").delete().eq("id", id);
    ctx.toast(`${label} ${how}`); ctx.refresh();
  }

  async function setExpiry(id: string, date: string) {
    await supabase.from("pantry_items").update({ expires_on: date || null }).eq("id", id);
    ctx.refresh();
  }

  async function sweep() {
    const { data, error } = await supabase.rpc("refresh_alerts", { p_household: ctx.householdId });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `${data} new expiry alert(s)` : "Nothing new is about to expire"); ctx.refresh();
  }

  async function dismiss(id: number) {
    await supabase.from("expiry_alerts").delete().eq("id", id); ctx.refresh();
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

  const soon = items.filter((i) => ["expired", "urgent", "soon"].includes(freshness(i.expires_on).cls));

  return (
    <section>
      <div className="summary">
        <div className="figure"><b>{items.length}</b><span>items in pantry</span></div>
        <div className="figure signal"><b>{soon.length}</b><span>use in the next 3 days</span></div>
        <span className="spacer" />
        <button type="button" onClick={() => ctx.go("recipes")}>What can I cook?</button>
      </div>

      {alerts.length > 0 && (
        <div className="panel alerts">
          <div className="panel-head"><h2>Expiry alerts</h2><small>Checked nightly by Supabase Cron</small></div>
          {alerts.map((a) => (
            <div key={a.id} className="alert-row"><span>{a.message}</span><button type="button" className="ghost sm" onClick={() => dismiss(a.id)}>Dismiss</button></div>
          ))}
        </div>
      )}

      <div className="col gap">
        <form className="addrow" onSubmit={add}>
          <input list="ingredient-names" aria-label="Item" placeholder="Add an item, e.g. strawberries" value={name} onChange={(e) => setName(e.target.value)} />
          <input aria-label="Quantity" placeholder="Qty (optional)" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
          <input type="date" aria-label="Use by" value={exp} onChange={(e) => setExp(e.target.value)} title="Expiry (auto-filled if blank)" />
          <button type="submit" className="primary">Add</button>
        </form>
        <div className="actions">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={scanning}>{scanning ? "Reading photo…" : "Scan receipt or fridge photo"}</button>
          <button type="button" className="ghost" onClick={sweep}>Run expiry check now</button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && scan(e.target.files[0])} />
        </div>
      </div>

      {scanned && (
        <div className="panel">
          <div className="panel-head"><h2>Found {scanned.length} items. Add them to the pantry?</h2></div>
          {scanned.map((s, i) => (
            <label key={i} className="check-row">
              <input type="checkbox" checked={s.keep} onChange={() => setScanned(scanned.map((x, j) => j === i ? { ...x, keep: !x.keep } : x))} />
              <span>{s.name}</span> <small className="mono">{s.quantity}</small> <small className="muted mono">~{s.shelf_life_days} days</small>
            </label>
          ))}
          <div className="row gap"><button type="button" className="primary" onClick={addScanned}>Add selected</button><button type="button" className="ghost" onClick={() => setScanned(null)}>Cancel</button></div>
        </div>
      )}

      <div className="shelf">
        {items.length === 0 && <div className="empty"><Suspense fallback={<div className="empty-figure" />}><Drawer className="empty-figure" aria-label="An empty drawer" intensity={0.6} /></Suspense><p>Your pantry is empty. Add what you have, or tick items off your market list and they land here automatically.</p></div>}
        {items.map((i) => {
          const f = freshness(i.expires_on);
          return (
            <div key={i.id} className={`label is-${f.cls}`}>
              <div className="label-main">
                <div className="tile" aria-hidden="true">{i.ingredients.emoji}</div>
                <div className="grow">
                  <div className="name">{i.ingredients.name} {i.quantity && <small>{i.quantity}</small>}</div>
                  <span className={`use is-${f.cls}`}>{f.label}</span>
                </div>
              </div>
              <div className="label-foot">
                <input type="date" className="mini-date" aria-label={`Use by date for ${i.ingredients.name}`} value={i.expires_on ?? ""} onChange={(e) => setExpiry(i.id, e.target.value)} />
                <div className="actions">
                  <button type="button" className="ghost sm" title="Used it" onClick={() => remove(i.id, i.ingredients.name, "used up")}>Used</button>
                  <button type="button" className="ghost sm" title="Tossed it" onClick={() => remove(i.id, i.ingredients.name, "tossed")}>Tossed</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
