import { useEffect, useState } from "react";
import type { Ctx } from "../App";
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
      <div className="stats">
        <div className="stat"><b>{items.length}</b><span>on the list</span></div>
        <div className="stat good"><b>{unlock.now}</b><span>recipes you can cook now</span></div>
        <button className="stat action" onClick={() => ctx.go("recipes")}><b>{unlock.after}</b><span>unlocked once you shop →</span></button>
      </div>
      <form className="card addrow" onSubmit={add}>
        <input list="ingredient-names" placeholder="Add to list, e.g. spinach" value={name} onChange={(e) => setName(e.target.value)} />
        <input placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
        <button className="primary">Add</button>
      </form>
      <p className="hint">Shared live with your household. Tick an item when it's in your basket and it moves to the pantry with an expiry date.</p>
      {items.length === 0 && <p className="empty">Your list is empty. Add items here, or use "Add missing to list" on any recipe.</p>}
      {cats.map((c) => (
        <div key={c} className="card list-group">
          <h4>{c}</h4>
          {groups.get(c)!.map((i) => (
            <div key={i.id} className="list-row">
              <button className="tick" onClick={() => bought(i)} title="Bought it">◯</button>
              <span className="emoji-sm">{i.ingredients.emoji}</span>
              <span className="grow">{i.ingredients.name} {i.quantity && <small>· {i.quantity}</small>}
                {i.for_recipe && <small className="muted"> for {i.for_recipe}</small>}</span>
              <button className="ghost sm" onClick={() => remove(i.id)}>✕</button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}
