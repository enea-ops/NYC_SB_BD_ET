import { lazy, Suspense, useEffect, useState } from "react";
import type { Ctx } from "../App";

// Loaded only when the empty state shows, so the figures stay out of the main bundle.
const Basket = lazy(() => import("@lucasmarkes/hairline/react").then((m) => ({ default: m.Basket })));
import { supabase, errMsg, type ShoppingItem } from "../supabase";

const ORDER = ["produce", "fruit", "bakery", "dairy", "meat", "seafood", "protein", "deli", "frozen", "grains", "pantry", "spices", "other"];

export default function MarketList({ ctx }: { ctx: Ctx }) {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unlock, setUnlock] = useState<{ now: number; after: number }>({ now: 0, after: 0 });

  useEffect(() => {
    supabase.from("shopping_items").select("id, quantity, for_recipe, ingredients(id,name,emoji,category,shelf_life_days)")
      .eq("household_id", ctx.householdId).order("created_at")
      .then(({ data }) => setItems((data ?? []) as unknown as ShoppingItem[]));
    supabase.rpc("recipe_matches", { p_household: ctx.householdId }).then(({ data }) => {
      const rows = (data ?? []) as { ready_now: boolean; coverage: number }[];
      setUnlock({ now: rows.filter((r) => r.ready_now).length, after: rows.filter((r) => r.coverage >= 1).length });
    });
  }, [ctx.householdId, ctx.version]);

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

  const groups = new Map<string, ShoppingItem[]>();
  for (const i of items) {
    const c = i.ingredients.category; groups.set(c, [...(groups.get(c) ?? []), i]);
  }
  const cats = [...groups.keys()].sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);

  return (
    <section>
      <div className="summary">
        <div className="figure"><b>{items.length}</b><span>on the list</span></div>
        <div className="figure signal"><b>{unlock.now}</b><span>recipes you can cook now</span></div>
        <button type="button" className="figure" onClick={() => ctx.go("recipes")}><b>{unlock.after}</b><span>cookable once you shop</span></button>
      </div>
      <div className="col gap">
        <form className="addrow" onSubmit={add}>
          <input list="ingredient-names" aria-label="Item" placeholder="Add to list, e.g. spinach" value={name} onChange={(e) => setName(e.target.value)} />
          <input aria-label="Quantity" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
          <button type="submit" className="primary">Add</button>
        </form>
        <p className="hint">Shared live with your household. Tick an item when it’s in your basket and it moves to the pantry with an expiry date.</p>
      </div>
      {items.length === 0 && <div className="empty"><Suspense fallback={<div className="empty-figure" />}><Basket className="empty-figure" aria-label="An empty basket" intensity={0.6} /></Suspense><p>Your list is empty. Add items here, or use “Add missing to list” on any recipe.</p></div>}
      {items.length > 0 && (
        <div className="panel list">
          {cats.map((c) => (
            <div key={c} className="list-group">
              <h2>{c}</h2>
              {groups.get(c)!.map((i) => (
                <div key={i.id} className="list-row">
                  <button type="button" className="tick" onClick={() => bought(i)} title="Bought it" aria-label={`Bought ${i.ingredients.name}`} />
                  <span className="tile" aria-hidden="true">{i.ingredients.emoji}</span>
                  <span className="grow">{i.ingredients.name}{i.quantity && <small>{i.quantity}</small>}
                    {i.for_recipe && <small className="for">for {i.for_recipe}</small>}</span>
                  <button type="button" className="ghost sm" onClick={() => remove(i.id)} aria-label={`Remove ${i.ingredients.name}`}>Remove</button>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
