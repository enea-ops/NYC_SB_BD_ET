import { useMemo, useState } from "react";
import type { Ctx } from "../App";
import type { Ingredient } from "../supabase";
import { SECTION_LABEL, guessAisle, type Section } from "../shopping";
import ItemSearch from "./ItemSearch";
import { KITCHEN, UNITS, formatAmount, formatQty, parseAmount, profileFor } from "../storeUnits";

// Simple singular / plural forms, mirroring public.ensure_ingredient in the database.
export function nameForms(raw: string): string[] {
  const n = raw.trim().toLowerCase().replace(/\s+/g, " ");
  const out = [n];
  if (n.endsWith("ies")) out.push(n.slice(0, -3) + "y");
  if (n.endsWith("es")) out.push(n.slice(0, -2));
  if (n.endsWith("s")) out.push(n.slice(0, -1));
  else out.push(n + "s", n + "es");
  if (n.endsWith("y")) out.push(n.slice(0, -1) + "ies");
  return out;
}

const AISLE_CHOICES = (Object.keys(SECTION_LABEL) as Section[]).filter((s) => s !== "bulk");

// The add bar for the pantry and the market list.
// - Anything can be added. When the name isn't one the app knows, a store section picker appears
//   (pre-filled with a guess) so the item still lands in the right aisle.
// - Quantity is an amount plus a US unit that fits the item (eggs by the dozen, milk by the gallon,
//   flour by the pound, herbs by the bunch). Left blank, the usual store size is used.
// - compact: just the name box and Add, for adding mid-trip. Tapping a suggestion adds it straight away,
//   at the usual store size; a name the app doesn't know still asks for its aisle.
export default function AddItem({ ctx, placeholder, kitchenUnits = false, compact = false, onAdd }: {
  ctx: Ctx; placeholder: string; kitchenUnits?: boolean; compact?: boolean;
  onAdd: (name: string, qty: string | null, aisle: Section | null) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<string | null>(null);
  const [aisle, setAisle] = useState<Section | null>(null);
  const [busy, setBusy] = useState(false);

  const byName = useMemo(() => {
    const m = new Map<string, Ingredient>();
    const byId = new Map<number, Ingredient>();
    for (const i of ctx.catalog) { m.set(i.name, i); byId.set(i.id, i); }
    for (const [a, id] of Object.entries(ctx.aliases)) { const i = byId.get(id); if (i && !m.has(a)) m.set(a, i); }
    return m;
  }, [ctx.catalog, ctx.aliases]);

  const trimmed = name.trim();
  const match = trimmed ? nameForms(trimmed).map((f) => byName.get(f)).find(Boolean) ?? null : null;
  const isNew = trimmed.length >= 2 && !match;
  const picked = aisle ?? guessAisle(trimmed);
  const profile = profileFor(match);
  const units = kitchenUnits ? [...new Set([...profile.units, ...KITCHEN])] : profile.units;
  const u = unit && units.includes(unit) ? unit : units[0];
  const typed = parseAmount(amount);
  const badAmount = amount.trim() !== "" && typed === null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || busy || badAmount) return;
    setBusy(true);
    const qty = formatQty(typed ?? profile.amount, u);
    const ok = await onAdd(trimmed, qty, isNew ? picked : null);
    setBusy(false);
    if (ok) { setName(""); setAmount(""); setUnit(null); setAisle(null); }
  }

  // Compact bar: a tapped suggestion is a known item, so add it now at its usual store size.
  async function addPicked(n: string) {
    if (busy) return;
    const ing = nameForms(n).map((f) => byName.get(f)).find(Boolean) ?? null;
    const p = profileFor(ing);
    setBusy(true);
    const ok = await onAdd(n, formatQty(p.amount, p.units[0]), null);
    setBusy(false);
    if (ok) { setName(""); setAisle(null); }
  }

  const unitLabel = (id: string) => {
    const x = UNITS[id];
    return id === "count" ? "count" : (typed ?? profile.amount) > 1 ? x?.many ?? id : x?.one ?? id;
  };

  return (
    <form className={`addrow ${compact ? "addrow-compact" : ""}`} onSubmit={submit}>
      <ItemSearch items={ctx} label="Item" placeholder={placeholder} value={name}
        onChange={(v) => { setName(v); setAisle(null); setUnit(null); }} onPick={compact ? addPicked : undefined} />
      {!compact && <div className="qty-pick">
        <input aria-label="Amount" inputMode="decimal" placeholder={formatAmount(profile.amount)} value={amount}
          onChange={(e) => setAmount(e.target.value)} className="amount" aria-invalid={badAmount}
          title="A number, a fraction like 1/2, or a mix like 1 1/2" />
        <select aria-label="Unit" value={u} onChange={(e) => setUnit(e.target.value)}>
          {units.map((id) => <option key={id} value={id}>{unitLabel(id)}</option>)}
        </select>
      </div>}
      {isNew && (
        <label className="aisle-pick">
          <span>New item. Aisle</span>
          <select value={picked} onChange={(e) => setAisle(e.target.value as Section)} aria-label="Store aisle for this new item">
            {AISLE_CHOICES.map((s) => <option key={s} value={s}>{SECTION_LABEL[s]}</option>)}
          </select>
        </label>
      )}
      <button type="submit" className="primary" disabled={busy || badAmount}>Add</button>
    </form>
  );
}

// Split a saved quantity ("1 1/2 lb", "2 cans", "3") into an amount and a store unit id.
export function splitQty(q: string | null | undefined): { amount: number | null; unit: string | null } {
  const t = (q ?? "").trim().toLowerCase();
  const m = t.match(/^(\d+\s+\d+\/\d+|\d+\/\d+|\d*\.\d+|\d+)\s*(.*)$/);
  if (!m) return { amount: null, unit: null };
  const amount = parseAmount(m[1]);
  const word = m[2].trim();
  if (!word) return { amount, unit: "count" };
  const hit = Object.values(UNITS).find((u) => u.id === word || u.one === word || u.many === word);
  return { amount, unit: hit?.id ?? null };
}

// Amount + unit picker for an item, using the units that fit it (eggs by the dozen, milk by the gallon...).
export function QtyPick({ ing, amount, unit, onAmount, onUnit, kitchen = true }: {
  ing: Ingredient | null; amount: string; unit: string | null; onAmount: (v: string) => void; onUnit: (v: string) => void; kitchen?: boolean;
}) {
  const profile = profileFor(ing);
  const units = [...new Set([...(unit ? [unit] : []), ...profile.units, ...(kitchen ? KITCHEN : [])])];
  const typed = parseAmount(amount);
  const label = (id: string) => {
    const x = UNITS[id];
    return id === "count" ? "count" : (typed ?? profile.amount) > 1 ? x?.many ?? id : x?.one ?? id;
  };
  return (
    <div className="qty-pick">
      <input aria-label="Amount" inputMode="decimal" placeholder={formatAmount(profile.amount)} value={amount}
        onChange={(e) => onAmount(e.target.value)} className="amount" aria-invalid={amount.trim() !== "" && typed === null} />
      <select aria-label="Unit" value={unit && units.includes(unit) ? unit : units[0]} onChange={(e) => onUnit(e.target.value)}>
        {units.map((id) => <option key={id} value={id}>{label(id)}</option>)}
      </select>
    </div>
  );
}

// Look an item up by name or alias (with simple plural forms).
export function findItem(ctx: { catalog: Ingredient[]; aliases: Record<string, number> }, name: string): Ingredient | null {
  const forms = nameForms(name);
  for (const f of forms) {
    const hit = ctx.catalog.find((i) => i.name === f);
    if (hit) return hit;
  }
  for (const f of forms) {
    const id = ctx.aliases[f];
    if (id) return ctx.catalog.find((i) => i.id === id) ?? null;
  }
  return null;
}
