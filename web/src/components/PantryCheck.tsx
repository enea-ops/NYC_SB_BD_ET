import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";

// "You already have 7 of 10 ingredients": how a recipe that isn't saved yet (an import being
// checked) lines up with the household's pantry and market list. Counted the way recipe matches
// count saved recipes: staples (salt, oil, water...) and optional ingredients are left out.

// The same name forms the database tries when it saves an ingredient (ensure_ingredient):
// the name as typed, then simple singular and plural forms.
export function nameForms(raw: string): string[] {
  const n = raw.trim().toLowerCase().replace(/\s+/g, " ");
  if (!n) return [];
  const c = [n];
  if (/ies$/.test(n)) c.push(n.slice(0, -3) + "y");
  if (/oes$/.test(n)) c.push(n.slice(0, -2));
  if (/es$/.test(n)) c.push(n.slice(0, -2));
  if (/s$/.test(n)) c.push(n.slice(0, -1));
  else c.push(n + "s", n + "es");
  if (/y$/.test(n)) c.push(n.slice(0, -1) + "ies");
  return c;
}

export interface CheckRow { name: string; id: number | null; state: "have" | "list" | "missing" | "staple" }

export function pantryCheck(
  names: { name: string; optional: boolean }[],
  byName: Map<string, number>, aliases: Record<string, number>,
  pantry: Set<number>, list: Set<number>, staples: Set<number>,
): CheckRow[] {
  const seen = new Set<string>();
  const out: CheckRow[] = [];
  for (const { name, optional } of names) {
    const key = name.trim().toLowerCase();
    if (!key || optional || seen.has(key)) continue;
    seen.add(key);
    const forms = nameForms(key);
    let id: number | null = null;
    for (const f of forms) { if (byName.has(f)) { id = byName.get(f)!; break; } }
    if (id == null) for (const f of forms) { if (aliases[f] != null) { id = aliases[f]; break; } }
    const state = id != null && staples.has(id) ? "staple" : id != null && pantry.has(id) ? "have" : id != null && list.has(id) ? "list" : "missing";
    out.push({ name: key, id, state });
  }
  return out;
}

export default function PantryCheck({ ctx, ingredients }: { ctx: Ctx; ingredients: { name: string; optional: boolean }[] }) {
  const [sets, setSets] = useState<{ pantry: Set<number>; list: Set<number>; staples: Set<number> } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([
      supabase.from("pantry_items").select("ingredient_id").eq("household_id", ctx.householdId),
      supabase.from("shopping_items").select("ingredient_id").eq("household_id", ctx.householdId),
      supabase.from("ingredients").select("id").eq("staple", true).range(0, 4999),
    ]).then(([p, l, s]) => {
      if (!live) return;
      const ids = (r: { data: { ingredient_id?: number; id?: number }[] | null }, k: "ingredient_id" | "id") =>
        new Set((r.data ?? []).map((x) => Number(x[k])).filter(Number.isFinite));
      setSets({ pantry: ids(p, "ingredient_id"), list: ids(l, "ingredient_id"), staples: ids(s, "id") });
    });
    return () => { live = false; };
  }, [ctx.householdId, ctx.version]);

  // Shared catalog names win over the household's own items, as when the recipe is saved.
  const byName = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of ctx.catalog) if (!i.household_id) m.set(i.name, i.id);
    for (const i of ctx.catalog) if (i.household_id && !m.has(i.name)) m.set(i.name, i.id);
    return m;
  }, [ctx.catalog]);

  const rows = useMemo(() => sets ? pantryCheck(ingredients, byName, ctx.aliases, sets.pantry, sets.list, sets.staples) : null,
    [ingredients, byName, ctx.aliases, sets]);
  if (!rows) return null;
  const counted = rows.filter((r) => r.state !== "staple");
  if (!counted.length) return null;
  const have = counted.filter((r) => r.state === "have");
  const onList = counted.filter((r) => r.state === "list");
  const missing = counted.filter((r) => r.state === "missing");

  async function addMissing() {
    setBusy(true);
    let n = 0;
    for (const r of missing) {
      const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: r.name, p_quantity: null, p_aisle: null });
      if (error) { ctx.toast(errMsg(error)); break; }
      n++;
    }
    setBusy(false);
    if (n) ctx.toast(`Added ${n} item${n === 1 ? "" : "s"} to your market list`);
    ctx.refresh();
  }

  const all = have.length === counted.length;
  return (
    <section className={`pantry-check${all ? " all" : ""}`} aria-label="What you already have">
      <p className="pantry-check-head">
        <b>{all ? `You have all ${counted.length} ingredients` : `You already have ${have.length} of ${counted.length} ingredients`}</b>
        {!all && onList.length > 0 && <span className="hint"> · {onList.length} more on your list</span>}
      </p>
      <div className="bar" title={`${have.length} in pantry, ${onList.length} on list, of ${counted.length}`}>
        <span className="bar-pantry" style={{ width: `${(have.length / counted.length) * 100}%` }} />
        <span className="bar-list" style={{ width: `${(onList.length / counted.length) * 100}%` }} />
      </div>
      <ul className="pantry-check-items">
        {counted.map((r) => <li key={r.name} className={r.state}>{r.name}<span className="sr-only">{r.state === "have" ? ", in your pantry" : r.state === "list" ? ", on your list" : ", missing"}</span></li>)}
      </ul>
      {missing.length > 0 && (
        <div className="row gap wrap">
          <button type="button" className="sm" disabled={busy} onClick={addMissing}>
            {busy ? "Adding…" : `Add the ${missing.length === 1 ? "missing item" : `${missing.length} missing items`} to your market list`}
          </button>
        </div>
      )}
      <p className="hint">Salt, oil and other staples aren't counted. Fix an ingredient's name below and this updates.</p>
    </section>
  );
}
