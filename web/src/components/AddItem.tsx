import { useMemo, useState } from "react";
import type { Ctx } from "../App";
import { SECTION_LABEL, guessAisle, type Section } from "../shopping";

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

// The add bar for the pantry and the market list. Anything can be added: when the name isn't one the app
// knows, a store section picker appears (pre-filled with a guess) so the item still lands in the right aisle.
export default function AddItem({ ctx, placeholder, qtyPlaceholder = "Qty", onAdd }: {
  ctx: Ctx; placeholder: string; qtyPlaceholder?: string;
  onAdd: (name: string, qty: string | null, aisle: Section | null) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [aisle, setAisle] = useState<Section | null>(null);
  const [busy, setBusy] = useState(false);

  const known = useMemo(() => new Set([...ctx.catalog.map((i) => i.name), ...ctx.aliases]), [ctx.catalog, ctx.aliases]);
  const trimmed = name.trim();
  const isNew = trimmed.length >= 2 && !nameForms(trimmed).some((f) => known.has(f));
  const picked = aisle ?? guessAisle(trimmed);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    const ok = await onAdd(trimmed, qty.trim() || null, isNew ? picked : null);
    setBusy(false);
    if (ok) { setName(""); setQty(""); setAisle(null); }
  }

  return (
    <form className="addrow" onSubmit={submit}>
      <input list="ingredient-names" aria-label="Item" placeholder={placeholder} value={name}
        onChange={(e) => { setName(e.target.value); setAisle(null); }} />
      <input aria-label="Quantity" placeholder={qtyPlaceholder} value={qty} onChange={(e) => setQty(e.target.value)} className="qty" />
      {isNew && (
        <label className="aisle-pick">
          <span>New item. Aisle</span>
          <select value={picked} onChange={(e) => setAisle(e.target.value as Section)} aria-label="Store aisle for this new item">
            {AISLE_CHOICES.map((s) => <option key={s} value={s}>{SECTION_LABEL[s]}</option>)}
          </select>
        </label>
      )}
      <button type="submit" className="primary" disabled={busy}>Add</button>
    </form>
  );
}
