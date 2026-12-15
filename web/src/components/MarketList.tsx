import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";

import Figure, { PageHead } from "./Figure";
import { supabase, errMsg, type ShoppingItem } from "../supabase";
import { RETAILERS, STORES, download, mailto, route, toCSV, toText } from "../shopping";

const ORDER = ["produce", "fruit", "bakery", "dairy", "meat", "seafood", "protein", "deli", "frozen", "grains", "pantry", "spices", "other"];

type Mode = "list" | "store" | "online";
const MODES: { id: Mode; label: string }[] = [
  { id: "list", label: "Plan" },
  { id: "store", label: "In the store" },
  { id: "online", label: "Shop online" },
];

// Small localStorage-backed state, so a trip survives a locked phone or a reload.
function useStored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : initial; } catch { return initial; }
  });
  return [v, (next: T) => { setV(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ } }];
}

export default function MarketList({ ctx }: { ctx: Ctx }) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unlock, setUnlock] = useState<{ now: number; after: number }>({ now: 0, after: 0 });
  const [mode, setMode] = useStored<Mode>("tote-list-mode", "list");
  const [storeId, setStoreId] = useStored<string>("tote-store", "wholefoods");
  const [retailerId, setRetailerId] = useStored<string>("tote-retailer", "wholefoods");
  const [basket, setBasket] = useStored<string[]>(`tote-basket-${ctx.householdId}`, []);
  const [opened, setOpened] = useState<string[]>([]);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    supabase.from("shopping_items").select("id, quantity, for_recipe, ingredients(id,name,emoji,category,shelf_life_days)")
      .eq("household_id", ctx.householdId).order("created_at")
      .then(({ data }) => setItems((data ?? []) as unknown as ShoppingItem[]));
    supabase.rpc("recipe_matches", { p_household: ctx.householdId }).then(({ data }) => {
      const rows = (data ?? []) as { ready_now: boolean; coverage: number }[];
      setUnlock({ now: rows.filter((r) => r.ready_now).length, after: rows.filter((r) => r.coverage >= 1).length });
    });
  }, [ctx.householdId, ctx.version]);

  // Keep the screen on while walking the store.
  useEffect(() => {
    if (mode !== "store" || !("wakeLock" in navigator)) return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const grab = () => { if (document.visibilityState === "visible") nav.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    grab();
    document.addEventListener("visibilitychange", grab);
    return () => { document.removeEventListener("visibilitychange", grab); lock?.release().catch(() => {}); };
  }, [mode]);

  const store = STORES.find((s) => s.id === storeId) ?? STORES[0];
  const retailer = RETAILERS.find((r) => r.id === retailerId) ?? RETAILERS[0];
  const stops = useMemo(() => route(items, store), [items, store]);
  const ids = new Set(items.map((i) => i.id));
  const inBasket = new Set(basket.filter((id) => ids.has(id)));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: name, p_quantity: qty || null });
    if (error) return ctx.toast(errMsg(error));
    setName(""); setQty(""); ctx.refresh();
  }

  async function bought(i: ShoppingItem) {
    const { error } = await supabase.rpc("mark_bought", { p_item: i.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${i.ingredients.name} moved to your pantry with an expiry date`); ctx.refresh();
  }

  async function remove(id: string) {
    await supabase.from("shopping_items").delete().eq("id", id); ctx.refresh();
  }

  function toggleBasket(id: string) {
    setBasket(inBasket.has(id) ? [...inBasket].filter((x) => x !== id) : [...inBasket, id]);
  }

  async function finishTrip() {
    const done = items.filter((i) => inBasket.has(i.id));
    if (!done.length) return;
    setFinishing(true);
    let failed = 0;
    for (const i of done) {
      const { error } = await supabase.rpc("mark_bought", { p_item: i.id });
      if (error) failed++;
    }
    setFinishing(false);
    setBasket([]);
    ctx.toast(failed ? `Could not move ${failed} of ${done.length} items. Please try again.` : `${done.length} items moved to your pantry with expiry dates`);
    ctx.refresh();
  }

  // ---------- exports ----------
  const title = `Market list for ${store.id === "any" ? "the store" : store.name}`;
  const plain = () => toText(stops, title);
  async function copy() {
    try { await navigator.clipboard.writeText(plain()); ctx.toast("List copied. Paste it into Notes, Reminders or a message."); }
    catch { ctx.toast("Could not copy. Try Share or Email instead."); }
  }
  async function share() {
    try { await navigator.share({ title, text: plain() }); } catch { /* the person closed the share sheet */ }
  }
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  const groups = new Map<string, ShoppingItem[]>();
  for (const i of items) {
    const c = i.ingredients.category; groups.set(c, [...(groups.get(c) ?? []), i]);
  }
  const cats = [...groups.keys()].sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);

  const storePicker = (
    <div className="chips" role="group" aria-label="Store layout">
      {STORES.map((s) => (
        <button type="button" key={s.id} className={`chip ${s.id === store.id ? "on" : ""}`} aria-pressed={s.id === store.id} onClick={() => setStoreId(s.id)}>{s.name}</button>
      ))}
    </div>
  );

  return (
    <section>
      <PageHead title="Market list" lede="One list for the whole household, updated live" figure="tote" tint="tue">
        <div className="summary">
          <div className="figure"><b>{items.length}</b><span>on the list</span></div>
          <div className="figure signal"><b>{unlock.now}</b><span>recipes you can cook now</span></div>
          <button type="button" className="figure" onClick={() => ctx.go("recipes")}><b>{unlock.after}</b><span>cookable once you shop</span></button>
        </div>
      </PageHead>

      <div className="seg no-print" role="tablist" aria-label="List view">
        {MODES.map((m) => (
          <button type="button" role="tab" key={m.id} aria-selected={mode === m.id} className={mode === m.id ? "on" : ""} onClick={() => setMode(m.id)}>{m.label}</button>
        ))}
      </div>

      {mode === "list" && (
        <div className="col gap no-print">
          <form className="addrow" onSubmit={add}>
            <input list="ingredient-names" aria-label="Item" placeholder="Add to list, e.g. spinach" value={name} onChange={(e) => setName(e.target.value)} />
            <input aria-label="Quantity" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
            <button type="submit" className="primary">Add</button>
          </form>
          <p className="hint">Shared live with your household. Tick an item when it’s in your basket and it moves to the pantry with an expiry date.</p>
        </div>
      )}

      {items.length === 0 && <div className="empty"><Figure name="emptyTote" className="empty-figure" /><p>Your list is empty. Add items here, or use “Add missing to list” on any recipe.</p></div>}

      {items.length > 0 && mode === "list" && (
        <>
          <div className="export no-print" aria-label="Send the list somewhere else">
            <span className="export-label">Send the list</span>
            <button type="button" className="sm" onClick={copy}>Copy</button>
            {canShare && <button type="button" className="sm" onClick={share}>Share</button>}
            <a className="button sm" href={mailto(title, plain())}>Email</a>
            <button type="button" className="sm" onClick={() => download("market-list.csv", toCSV(stops), "text/csv")}>CSV</button>
            <button type="button" className="sm" onClick={() => download("market-list.txt", toText(stops, title, true), "text/plain")}>Checklist file</button>
            <button type="button" className="sm" onClick={() => window.print()}>Print</button>
          </div>
          <div className="panel list">
            {cats.map((c) => (
              <div key={c} className="list-group">
                <h2>{c}</h2>
                {groups.get(c)!.map((i) => (
                  <div key={i.id} className="list-row">
                    <button type="button" className="tick" onClick={() => bought(i)} title="Bought it" aria-label={`Bought ${i.ingredients.name}`} />
                    <span className="grow">{i.ingredients.name}{i.quantity && <small>{i.quantity}</small>}
                      {i.for_recipe && <small className="for">for {i.for_recipe}</small>}</span>
                    <button type="button" className="ghost sm" onClick={() => remove(i.id)} aria-label={`Remove ${i.ingredients.name}`}>Remove</button>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}

      {items.length > 0 && mode === "store" && (
        <div className="col gap">
          <div className="no-print col gap">
            {storePicker}
            <p className="hint">{store.note} Your branch may differ.</p>
          </div>
          <div className="trip-bar no-print" role="status">
            <div className="trip-progress" aria-hidden="true"><span style={{ width: `${(inBasket.size / items.length) * 100}%` }} /></div>
            <span><b>{inBasket.size}</b> of {items.length} in your basket</span>
            <button type="button" className="primary sm" disabled={!inBasket.size || finishing} onClick={finishTrip}>
              {finishing ? "Moving…" : "Finish trip"}
            </button>
          </div>
          <ol className="panel list route">
            {stops.map((s, n) => {
              const left = s.items.filter((i) => !inBasket.has(i.id)).length;
              return (
                <li key={s.section} className={`list-group stop ${left ? "" : "done"}`}>
                  <h2><span className="stop-n">{n + 1}</span>{s.label}<small>{left ? `${left} to get` : "done"}</small></h2>
                  {s.items.map((i) => {
                    const got = inBasket.has(i.id);
                    return (
                      <button type="button" key={i.id} className={`list-row basket-row ${got ? "got" : ""}`} aria-pressed={got} onClick={() => toggleBasket(i.id)}>
                        <span className="tick-mark" aria-hidden="true" />
                        <span className="grow">{i.ingredients.name}{i.quantity && <small>{i.quantity}</small>}
                          {i.for_recipe && <small className="for">for {i.for_recipe}</small>}</span>
                      </button>
                    );
                  })}
                </li>
              );
            })}
          </ol>
          <p className="hint no-print">Tap an item when it’s in your basket. Nothing moves to the pantry until you press Finish trip, so a mis-tap is easy to undo. Your basket is saved on this phone if the screen locks.</p>
        </div>
      )}

      {items.length > 0 && mode === "online" && (
        <div className="col gap">
          <div className="chips" role="group" aria-label="Retailer">
            {RETAILERS.map((r) => (
              <button type="button" key={r.id} className={`chip ${r.id === retailer.id ? "on" : ""}`} aria-pressed={r.id === retailer.id} onClick={() => { setRetailerId(r.id); setOpened([]); }}>{r.name}</button>
            ))}
          </div>
          <p className="hint">{retailer.note}. Each item opens a search in a new tab, where you add it to your cart. These stores don’t offer a way to send a whole list to a cart yet.</p>
          <div className="panel list">
            {stops.map((s) => (
              <div key={s.section} className="list-group">
                <h2>{s.label}</h2>
                {s.items.map((i) => {
                  const seen = opened.includes(i.id);
                  return (
                    <div key={i.id} className={`list-row ${seen ? "seen" : ""}`}>
                      <span className="grow">{i.ingredients.name}{i.quantity && <small>{i.quantity}</small>}</span>
                      <a className="button sm" href={retailer.url(i.ingredients.name)} target="_blank" rel="noopener noreferrer"
                        onClick={() => setOpened([...opened, i.id])} aria-label={`Search ${retailer.name} for ${i.ingredients.name}`}>
                        {seen ? "Opened" : "Find"}
                      </a>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
