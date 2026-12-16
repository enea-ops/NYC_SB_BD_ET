import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { BASES, CART_STYLES, PACKS, baseQty, buildCart, packLines, type CartLine, type CartStyle, type Pack } from "../carts";
import { SECTION_LABEL, sectionOf, STORES, type Section } from "../shopping";
import { supabase, errMsg, type Ingredient } from "../supabase";
import { Stepper } from "./Onboarding";

type Tab = "packs" | "bases" | "carts" | "staples";
interface Match { id: number; title: string; missing: string[]; ready_now: boolean; audiences?: string[] }
const ORDER = STORES.find((s) => s.id === "any")!.order;

// Start a market list fast: ready-made bases, a whole example cart sized to your household, or your staples.
export default function QuickStart({ ctx, people, kids = 0, onList, onDone }: {
  ctx: Ctx; people: number; kids?: number; onList: Set<string>; onDone: () => void;
}) {
  const [tab, setTab] = useState<Tab>("packs");
  const [packId, setPackId] = useState<string | null>(null);
  const [packFilter, setPackFilter] = useState<"all" | "week" | "addon">("all");
  const [weeks, setWeeks] = useState(1);
  const [matches, setMatches] = useState<Match[]>([]);
  // Children eat about half an adult portion.
  const eaters = Math.max(0.5, people - kids + kids * 0.5);
  const [have, setHave] = useState<Set<string>>(new Set());
  const [staples, setStaples] = useState<string[]>([]);
  const [baseId, setBaseId] = useState(BASES[0].id);
  const [dinners, setDinners] = useState(5);
  const [breakfasts, setBreakfasts] = useState(0);
  const [lunches, setLunches] = useState(0);
  const [style, setStyle] = useState<CartStyle>("everyday");
  const [off, setOff] = useState<Set<string>>(new Set());   // lines the person unticked
  const [busy, setBusy] = useState(false);

  const byName = useMemo(() => new Map(ctx.catalog.filter((i) => !i.household_id).map((i) => [i.name, i])), [ctx.catalog]);
  const known = useMemo(() => new Set(byName.keys()), [byName]);

  useEffect(() => {
    supabase.from("pantry_items").select("ingredients(name)").eq("household_id", ctx.householdId)
      .then(({ data }) => setHave(new Set((data ?? []).map((r) => (r.ingredients as unknown as { name: string }).name))));
    supabase.rpc("recipe_matches", { p_household: ctx.householdId })
      .then(({ data }) => setMatches(((data ?? []) as Match[]).map((m) => ({ id: m.id, title: m.title, missing: m.missing ?? [], ready_now: m.ready_now, audiences: m.audiences }))));
    supabase.from("household_staples").select("ingredients(name)").eq("household_id", ctx.householdId)
      .then(({ data }) => setStaples((data ?? []).map((r) => (r.ingredients as unknown as { name: string }).name).sort()));
  }, [ctx.householdId, ctx.version]);

  // Reset ticks when the selection changes; things already in the pantry start unticked.
  const pack = PACKS.find((p) => p.id === packId) ?? null;
  const lines: CartLine[] = useMemo(() => {
    if (tab === "packs") return pack ? packLines(pack, eaters, known, have, weeks).map((l) => ({ ...l, why: "" })) : [];
    if (tab === "carts") return buildCart({ people: eaters, dinners, breakfasts, lunches, style }, known, have);
    if (tab === "bases") {
      const b = BASES.find((x) => x.id === baseId)!;
      return b.items.filter((n) => known.has(n)).map((n) => ({ name: n, qty: baseQty(byName.get(n), people) ?? "", why: "", have: have.has(n) }));
    }
    return staples.map((n) => ({ name: n, qty: "", why: "staple", have: have.has(n) }));
  }, [tab, people, eaters, weeks, pack, dinners, breakfasts, lunches, style, baseId, known, have, byName, staples]);

  // Recipes a pack unlocks: everything still missing for the recipe is in the pack.
  const unlocks = (p: Pack) => {
    const names = new Set(p.items.map(([n]) => n));
    // Baby-only recipes (purees) would crowd the list, so they count only when kids are on the trip.
    const forTable = (m: Match) => !m.audiences || kids > 0 || m.audiences.some((a) => a === "adults" || a === "kids");
    return matches.filter((m) => m.missing.length > 0 && forTable(m) && m.missing.every((n) => names.has(n)))
      .sort((a, b) => b.missing.length - a.missing.length);
  };
  useEffect(() => { setOff(new Set(lines.filter((l) => l.have || onList.has(l.name)).map((l) => l.name))); }, [lines]); // eslint-disable-line react-hooks/exhaustive-deps

  const picked = lines.filter((l) => !off.has(l.name));

  async function addAll() {
    setBusy(true);
    let n = 0, failed = 0;
    // A few at a time keeps it quick without flooding the database.
    for (let i = 0; i < picked.length; i += 6) {
      const res = await Promise.all(picked.slice(i, i + 6).map((l) =>
        supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: l.name, p_quantity: l.qty || null, p_for_recipe: null, p_aisle: null })));
      for (const r of res) { if (r.error) failed++; else n++; }
    }
    setBusy(false);
    ctx.toast(failed ? `Added ${n}; ${failed} could not be added. Please try again.` : `Added ${n} item${n === 1 ? "" : "s"} to your list`);
    ctx.refresh();
    if (!failed) onDone();
  }

  async function restock() {
    setBusy(true);
    const { data, error } = await supabase.rpc("restock_staples", { p_household: ctx.householdId });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${data} staple${data === 1 ? "" : "s"} you’re out of` : "You’re stocked up on every staple");
    ctx.refresh();
  }

  // Group the preview by store section
  const groups = new Map<Section, CartLine[]>();
  for (const l of lines) {
    const ing = byName.get(l.name) as Ingredient | undefined;
    let s = ing ? sectionOf(ing) : "other";
    if (s === "bulk") s = "snacks";
    groups.set(s, [...(groups.get(s) ?? []), l]);
  }
  const sections = ORDER.filter((s) => groups.has(s));
  const flip = (n: string) => setOff((o) => { const s = new Set(o); if (s.has(n)) s.delete(n); else s.add(n); return s; });

  return (
    <div className="panel quick">
      <div className="quick-head">
        <h2>Quick start</h2>
        <div className="seg" role="tablist" aria-label="Quick start">
          {([["packs", "Grocery packs"], ["carts", "Build a week"], ["bases", "Bases"], ["staples", "My staples"]] as const).map(([id, label]) => (
            <button type="button" role="tab" key={id} aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
      </div>

      {tab === "packs" && !pack && (
        <>
          <p className="hint">Ready-made lists for {eaters === people ? `${people} ${people === 1 ? "person" : "people"}` : `${people} people (${kids} ${kids === 1 ? "kid" : "kids"} count as half portions)`}. Pick a week, then stack add-ons like pizza night or a snack drawer.</p>
          <div className="chips" role="group" aria-label="Pack type">
            {([["all", "All packs"], ["week", "Whole weeks"], ["addon", "Add-ons"]] as const).map(([id, label]) => (
              <button type="button" key={id} className={packFilter === id ? "chip on" : "chip"} aria-pressed={packFilter === id} onClick={() => setPackFilter(id)}>{label}</button>
            ))}
          </div>
          <div className="pack-grid">
            {PACKS.filter((p) => packFilter === "all" || (packFilter === "addon") === !!p.addOn).map((p) => {
              const u = unlocks(p).length;
              const count = p.items.filter(([n]) => known.has(n)).length;
              return (
                <button type="button" key={p.id} className={`pack-card ${p.addOn ? "is-addon" : ""}`} onClick={() => setPackId(p.id)}>
                  <span className="pack-good">{p.addOn ? "Add-on · " : ""}{p.good}</span>
                  <b>{p.title}</b>
                  <span className="pack-blurb">{p.blurb}</span>
                  <span className="pack-foot"><span>{count} items</span>{u > 0 && <span className="pack-unlock">Unlocks {u} recipe{u === 1 ? "" : "s"}</span>}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {tab === "packs" && pack && (() => {
        const u = unlocks(pack);
        const early = lines.filter((l) => { const i = byName.get(l.name); return i && i.shelf_life_days <= 5; }).map((l) => l.name);
        return (
          <div className="col gap">
            <div className="row gap"><button type="button" className="ghost sm" onClick={() => setPackId(null)}>All packs</button></div>
            <div>
              <h3 className="pack-title">{pack.title}</h3>
              <p className="hint">{pack.blurb} Sized for {formatPeople(people, kids)}{weeks === 2 ? ", two weeks" : ""}.</p>
            </div>
            <div className="pack-meals">
              <div><h4>Meals it covers</h4><ul>{pack.ideas.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div>
                <h4>{u.length ? `Unlocks ${u.length} recipe${u.length === 1 ? "" : "s"} in your library` : "Recipes"}</h4>
                {u.length ? <ul>{u.slice(0, 6).map((m) => <li key={m.id}>{m.title}</li>)}{u.length > 6 && <li className="muted">and {u.length - 6} more</li>}</ul>
                  : <p className="small muted">With your pantry, this pack doesn’t complete a library recipe on its own yet. The meal ideas still work, and the AI chef can plan around it.</p>}
              </div>
            </div>
            {!pack.addOn && (
              <label className="check-row plain small"><input type="checkbox" checked={weeks === 2} onChange={(e) => setWeeks(e.target.checked ? 2 : 1)} /> Make it two weeks (freeze half the meat, and eat the fresh produce first)</label>
            )}
            {early.length > 0 && <p className="small"><b>Cook or freeze these first:</b> {early.join(", ")}.</p>}
          </div>
        );
      })()}

      {tab === "carts" && (
        <>
          <p className="hint">A full list for the week, sized for {formatPeople(people, kids)}. Change who you’re shopping for above.</p>
          <div className="cart-pick">
            <label>Dinners <Stepper value={dinners} min={0} max={14} onChange={setDinners} label="dinners" /></label>
            <label>Breakfasts <Stepper value={breakfasts} min={0} max={7} onChange={setBreakfasts} label="breakfasts" /></label>
            <label>Lunches <Stepper value={lunches} min={0} max={7} onChange={setLunches} label="lunches" /></label>
          </div>
          <div className="chips" role="group" aria-label="Cart style">
            {CART_STYLES.map((c) => <button type="button" key={c.id} className={style === c.id ? "chip on" : "chip"} aria-pressed={style === c.id} onClick={() => setStyle(c.id)} title={c.note}>{c.label}</button>)}
          </div>
          <p className="hint">{CART_STYLES.find((c) => c.id === style)!.note}. Proteins and vegetables rotate across the dinners.</p>
        </>
      )}

      {tab === "bases" && (
        <>
          <div className="chips" role="group" aria-label="Base">
            {BASES.map((b) => <button type="button" key={b.id} className={baseId === b.id ? "chip on" : "chip"} aria-pressed={baseId === b.id} onClick={() => setBaseId(b.id)}>{b.label}</button>)}
          </div>
          <p className="hint">{BASES.find((b) => b.id === baseId)!.note}. Untick what you don’t need.</p>
        </>
      )}

      {tab === "staples" && (
        <>
          <p className="hint">{staples.length
            ? "Things you always keep. When one runs out in the pantry it comes back on the list by itself. Restock adds any you’re out of right now."
            : "You haven’t picked staples yet. In the pantry, tap Build your pantry and tick what you always keep."}</p>
          {staples.length > 0 && <div className="row gap"><button type="button" className="primary" disabled={busy} onClick={restock}>Restock staples I’m out of</button></div>}
        </>
      )}

      {tab !== "staples" && (tab !== "packs" || pack) && (
        <>
          <div className="preview">
            {sections.map((s) => (
              <div key={s}>
                <h3>{SECTION_LABEL[s]}</h3>
                {groups.get(s)!.map((l) => (
                  <label key={l.name} className="check-row">
                    <input type="checkbox" checked={!off.has(l.name)} onChange={() => flip(l.name)} />
                    <span>{l.name}{l.have && <small className="muted"> in your pantry</small>}{!l.have && onList.has(l.name) && <small className="muted"> already on the list</small>}</span>
                    <small>{l.qty}</small>
                  </label>
                ))}
              </div>
            ))}
            {lines.length === 0 && <p className="muted">Pick at least one meal.</p>}
          </div>
          <div className="row gap">
            <button type="button" className="primary" disabled={busy || picked.length === 0} onClick={addAll}>{busy ? "Adding…" : `Add ${picked.length} to list`}</button>
            <button type="button" className="ghost" onClick={onDone}>Close</button>
          </div>
        </>
      )}
    </div>
  );
}

function formatPeople(people: number, kids: number) {
  const p = `${people} ${people === 1 ? "person" : "people"}`;
  return kids ? `${p}, ${kids} of them ${kids === 1 ? "a kid" : "kids"}` : p;
}
