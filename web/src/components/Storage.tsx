import { STORE_IN_LABEL, type Ingredient, type StorageGuide, type StoreIn } from "../supabase";

export function guideFor(i: Ingredient, guides: Record<string, StorageGuide>): StorageGuide | null {
  return i.storage_guide ? guides[i.storage_guide] ?? null : null;
}

// Where to keep an item and for how long; the full tip opens on tap.
export function StorageNote({ ing, guides, compact = false }: { ing: Ingredient; guides: Record<string, StorageGuide>; compact?: boolean }) {
  const g = guideFor(ing, guides);
  if (!g) return null;
  const tip = ing.storage_tip ?? g.tip;
  return (
    <details className={`keep is-${g.store_in} ${compact ? "compact" : ""}`}>
      <summary aria-label={`How to store ${ing.name}`}>
        <span className="keep-where">{STORE_IN_LABEL[g.store_in]}</span>
        <span className="keep-time">{g.keeps}</span>
        <span className="keep-more" aria-hidden="true">Tips</span>
      </summary>
      <p>{tip}</p>
      {g.freezer_keeps && g.store_in !== "freezer" && !/^not needed/i.test(g.freezer_keeps) && (
        <p className="keep-freeze"><b>{/^don.t/i.test(g.freezer_keeps) ? g.freezer_keeps : `Freezer: ${g.freezer_keeps}.`}</b> {g.freezer_tip}</p>
      )}
      {g.store_in === "freezer" && g.freezer_tip && <p className="keep-freeze">{g.freezer_tip}</p>}
    </details>
  );
}

export const STORE_ORDER: StoreIn[] = ["fridge", "freezer", "counter", "pantry"];
