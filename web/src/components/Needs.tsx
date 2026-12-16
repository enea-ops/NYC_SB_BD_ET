import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { useTaxonomy, labelOf, type Taxonomy } from "../library";

// Diet tags that are needs (a restriction to respect), not goals like high-protein
export const NEED_GROUPS = ["lifestyle", "intolerance", "religious", "preference"];
export const needDiets = (tax: Taxonomy | null) =>
  (tax?.diets ?? []).filter((d) => NEED_GROUPS.includes(d.tag_group ?? "") && d.slug !== "flexitarian");

/** Allergen and diet chips for one person's needs. */
export function NeedsPicker({ allergens, diets, onChange }: {
  allergens: string[]; diets: string[]; onChange: (allergens: string[], diets: string[]) => void;
}) {
  const tax = useTaxonomy();
  const flip = (list: string[], s: string) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]);
  if (!tax) return <p className="muted small">Loading…</p>;
  return (
    <div className="col">
      <div className="filter-label">Allergies: keep these out</div>
      <div className="chips" role="group" aria-label="Allergies">
        {tax.allergens.map((a) => (
          <button type="button" key={a.slug} className={allergens.includes(a.slug) ? "chip on" : "chip"} aria-pressed={allergens.includes(a.slug)}
            onClick={() => onChange(flip(allergens, a.slug), diets)}>{a.label}</button>
        ))}
      </div>
      <div className="filter-label">Diet</div>
      <div className="chips" role="group" aria-label="Diet">
        {needDiets(tax).map((d) => (
          <button type="button" key={d.slug} className={diets.includes(d.slug) ? "chip on" : "chip"} aria-pressed={diets.includes(d.slug)}
            onClick={() => onChange(allergens, flip(diets, d.slug))}>{d.label}</button>
        ))}
      </div>
    </div>
  );
}

export interface GroupNeeds { people: number; unknown: number; allergens: string[]; diets: string[] }

/** "No peanut or milk · vegetarian" */
export function needsText(n: { allergens: string[]; diets: string[] }, tax: Taxonomy | null) {
  const parts: string[] = [];
  if (n.allergens.length) parts.push(`no ${n.allergens.map((a) => labelOf(tax?.allergens, a).toLowerCase()).join(", ")}`);
  if (n.diets.length) parts.push(n.diets.map((d) => labelOf(tax?.diets, d).toLowerCase()).join(", "));
  return parts.join(" · ");
}

/** Combined needs for everyone at an event, without saying whose they are. */
export function EventNeeds({ householdId, eventId, onFind }: { householdId: string; eventId: string; onFind?: () => void }) {
  const tax = useTaxonomy();
  const [n, setN] = useState<GroupNeeds | null>(null);
  useEffect(() => {
    supabase.rpc("group_needs", { p_household: householdId, p_members: false, p_diners: [], p_event: eventId })
      .then(({ data }) => setN(((data ?? []) as GroupNeeds[])[0] ?? null));
  }, [householdId, eventId]);
  if (!n) return null;
  const text = needsText(n, tax);
  return (
    <div className="needs-note">
      <div className="grow">
        <b>At this table:</b> {n.people} {n.people === 1 ? "person" : "people"}{text ? `, ${text}` : ", no shared allergies or diets"}.
        {n.unknown > 0 && <span className="muted"> {n.unknown} haven't shared their needs, so check with them.</span>}
        <div className="muted small">Needs are combined, so nobody can see whose they are.</div>
      </div>
      {onFind && <button type="button" className="sm" onClick={onFind}>Find dishes that fit everyone</button>}
    </div>
  );
}
