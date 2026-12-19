import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase } from "../supabase";
import { useAlcoholFree, pickPairings, NIBBLES, type Pairing, type FoodMatch } from "../drinks";

// "Drinks to go with it" in an open recipe: a few with alcohol (unless alcohol-free only is on) and a few without.
export function DrinkPairings({ recipeId, ctx }: { recipeId: number; ctx: Ctx }) {
  const [rows, setRows] = useState<Pairing[] | null>(null);
  const [alcoholFree, setAlcoholFree] = useAlcoholFree();
  useEffect(() => {
    let stale = false;
    supabase.rpc("drink_pairings_for", { p_recipe: recipeId, p_limit: 20 })
      .then(({ data }) => { if (!stale) setRows((data ?? []) as Pairing[]); });
    return () => { stale = true; };
  }, [recipeId]);
  if (!rows || rows.length === 0) return null;
  const { boozy, free } = pickPairings(rows, alcoholFree);
  const item = (p: Pairing) => (
    <li key={p.drink_style ?? `r${p.drink_recipe_id}`}>
      <b>{p.label}</b> <span className="muted">{p.note}</span>
      {p.examples && <div className="small muted">Ask for: {p.examples}</div>}
      {p.drink_recipe_id && <button type="button" className="sm link" onClick={() => ctx.openDrink(p.label)}>Make it</button>}
    </li>
  );
  return (
    <div className="pairings" aria-label="Drinks to go with it">
      <div className="row gap wrap pairings-head">
        <b className="grow">Drinks to go with it</b>
        <label className="check-row small"><input type="checkbox" checked={alcoholFree} onChange={(e) => setAlcoholFree(e.target.checked)} /> Alcohol-free only</label>
      </div>
      {boozy.length > 0 && <><div className="filter-label">With alcohol (21+)</div><ul className="pair-list">{boozy.map(item)}</ul></>}
      {free.length > 0 && <><div className="filter-label">Alcohol-free</div><ul className="pair-list">{free.map(item)}</ul></>}
    </div>
  );
}

// "Goes with": dishes for a drink recipe or a drink style, plus something to nibble. Loads when opened.
export function GoesWith({ style, drink }: { style?: string; drink?: number }) {
  const [open, setOpen] = useState(false);
  const [meals, setMeals] = useState<FoodMatch[] | null>(null);
  const [nibbles, setNibbles] = useState<FoodMatch[]>([]);
  async function toggle() {
    setOpen(!open);
    if (meals) return;
    const args = { p_style: style ?? null, p_drink: drink ?? null };
    const [m, n] = await Promise.all([
      supabase.rpc("foods_for_drink", { ...args, p_limit: 5 }),
      supabase.rpc("foods_for_drink", { ...args, p_categories: NIBBLES, p_limit: 8 }),
    ]);
    const main = (m.data ?? []) as FoodMatch[];
    setMeals(main);
    setNibbles(((n.data ?? []) as FoodMatch[]).filter((x) => !main.some((y) => y.recipe_id === x.recipe_id)).slice(0, 4));
  }
  const names = (l: FoodMatch[]) => l.map((f) => f.title).join(", ");
  return (
    <div className="goes-with">
      <button type="button" className="sm ghost" aria-expanded={open} onClick={toggle}>{open ? "Hide pairings" : "Goes with"}</button>
      {open && meals && (
        meals.length === 0 && nibbles.length === 0 ? <p className="muted small">No pairings yet.</p> : (
          <div className="small">
            {meals.length > 0 && <p><b>Dishes:</b> {names(meals)}. <span className="muted">{meals[0].note}</span></p>}
            {nibbles.length > 0 && <p><b>To nibble:</b> {names(nibbles)}.</p>}
          </div>
        )
      )}
    </div>
  );
}
