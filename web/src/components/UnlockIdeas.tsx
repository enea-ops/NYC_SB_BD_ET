import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { baseQty } from "../carts";
import { fmtMinutes } from "../library";
import { supabase, errMsg } from "../supabase";

interface Match { id: number; title: string; description: string | null; minutes: number | null; missing: string[]; audiences: string[] | null }
interface Idea { name: string; unlocks: Match[]; closer: number }

const FIRST = 6;     // suggestions shown before "Show more"
const PEEK = 3;      // recipe titles on each card before its preview is opened

// "Add one thing, cook more": the single items that would finish the most library recipes,
// given what's in the pantry and already on the list. Built on recipe_matches, whose `missing`
// leaves out both, so a recipe missing exactly one item is one purchase away.
export default function UnlockIdeas({ ctx, people, kids }: { ctx: Ctx; people: number; kids: number }) {
  const [rows, setRows] = useState<Match[] | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [shut, setShut] = useState(() => { try { return localStorage.getItem("tote-unlock-shut") === "1"; } catch { return false; } });

  const allergens = ctx.cooking.avoid_allergens;
  const diets = ctx.cooking.diets;
  useEffect(() => {
    let stale = false;
    // Your own allergies and diets, the same way the Recipes tab treats them.
    supabase.rpc("recipe_matches", {
      p_household: ctx.householdId,
      p_free_from: allergens.length ? allergens : null,
      p_diets: diets.length ? diets : null,
    }).then(({ data }) => {
      if (stale) return;
      setRows(((data ?? []) as Match[]).map((m) => ({ id: m.id, title: m.title, description: m.description, minutes: m.minutes, missing: m.missing ?? [], audiences: m.audiences })));
    });
    // Recipes cooked this week or hidden shouldn't be the reason to buy something.
    supabase.from("recipe_hides").select("recipe_id, hidden_until").eq("household_id", ctx.householdId)
      .then(({ data }) => {
        if (stale) return;
        const now = Date.now();
        setHidden(new Set(((data ?? []) as { recipe_id: number; hidden_until: string | null }[])
          .filter((h) => h.hidden_until === null || new Date(h.hidden_until).getTime() > now).map((h) => h.recipe_id)));
      });
    return () => { stale = true; };
  }, [ctx.householdId, ctx.version, allergens.join(), diets.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  const ideas: Idea[] = useMemo(() => {
    if (!rows) return [];
    // Baby-only recipes (purees) count only when kids are on the trip, as in Grocery packs.
    const forTable = (m: Match) => !m.audiences || kids > 0 || m.audiences.some((a) => a === "adults" || a === "kids");
    const by = new Map<string, Idea>();
    const get = (n: string) => by.get(n) ?? by.set(n, { name: n, unlocks: [], closer: 0 }).get(n)!;
    for (const m of rows) {
      if (hidden.has(m.id) || !forTable(m)) continue;
      if (m.missing.length === 1) get(m.missing[0]).unlocks.push(m);
      else if (m.missing.length === 2) for (const n of m.missing) get(n).closer++;
    }
    return [...by.values()].filter((i) => i.unlocks.length > 0)
      .map((i) => ({ ...i, unlocks: [...i.unlocks].sort((a, b) => (a.minutes ?? 999) - (b.minutes ?? 999)) }))
      .sort((a, b) => b.unlocks.length - a.unlocks.length || b.closer - a.closer || a.name.localeCompare(b.name));
  }, [rows, hidden, kids]);

  const byName = useMemo(() => new Map(ctx.catalog.map((i) => [i.name, i])), [ctx.catalog]);

  async function add(idea: Idea) {
    setBusy(idea.name);
    const { error } = await supabase.rpc("add_to_list", {
      p_household: ctx.householdId, p_name: idea.name, p_quantity: baseQty(byName.get(idea.name), people),
      p_for_recipe: idea.unlocks.length === 1 ? idea.unlocks[0].title : null, p_aisle: null,
    });
    setBusy(null);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${idea.name} added. ${idea.unlocks.length} more recipe${idea.unlocks.length === 1 ? " is" : "s are"} ready once you shop.`);
    setOpen(null);
    ctx.refresh();
  }

  function toggleShut() {
    const next = !shut;
    setShut(next);
    try { localStorage.setItem("tote-unlock-shut", next ? "1" : "0"); } catch { /* private mode */ }
  }

  if (!rows || ideas.length === 0) return null;
  const shown = more ? ideas.slice(0, FIRST * 2) : ideas.slice(0, FIRST);
  const total = new Set(ideas.flatMap((i) => i.unlocks.map((m) => m.id))).size;

  return (
    <div className="panel unlock-ideas">
      <div className="panel-head">
        <h2>Add one thing, cook more</h2>
        <button type="button" className="ghost sm" aria-expanded={!shut} onClick={toggleShut}>{shut ? "Show ideas" : "Hide"}</button>
      </div>
      {!shut && (
        <>
          <p className="hint">With your pantry and this list, each of these finishes recipes in your library. {total} recipe{total === 1 ? " is" : "s are"} one item away.</p>
          <div className="pack-grid">
            {shown.map((idea) => {
              const isOpen = open === idea.name;
              const list = isOpen ? idea.unlocks.slice(0, 8) : idea.unlocks.slice(0, PEEK);
              const rest = idea.unlocks.length - list.length;
              return (
                <div key={idea.name} className="pack-card unlock-card">
                  <span className="pack-unlock">Unlocks {idea.unlocks.length} recipe{idea.unlocks.length === 1 ? "" : "s"}</span>
                  <b>{idea.name}</b>
                  <ul className={`unlock-recipes ${isOpen ? "open" : ""}`}>
                    {list.map((m) => (
                      <li key={m.id}>
                        <span>{m.title}</span>{m.minutes ? <small className="mono"> {fmtMinutes(m.minutes)}</small> : null}
                        {isOpen && m.description && <p>{m.description}</p>}
                      </li>
                    ))}
                  </ul>
                  {(rest > 0 || idea.unlocks.some((m) => m.description) || isOpen) && (
                    <button type="button" className="link small" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : idea.name)}>
                      {isOpen ? "Close preview" : rest > 0 ? `Preview, plus ${rest} more` : "Preview"}
                    </button>
                  )}
                  <span className="pack-foot">
                    {idea.closer > 0 && <span>and {idea.closer} more within one item</span>}
                  </span>
                  <button type="button" className="sm" disabled={busy === idea.name} onClick={() => add(idea)}>
                    {busy === idea.name ? "Adding…" : "Add to list"}
                  </button>
                </div>
              );
            })}
          </div>
          {ideas.length > FIRST && (
            <div className="row"><button type="button" className="ghost sm" onClick={() => setMore(!more)}>{more ? "Show fewer" : `Show more ideas (${Math.min(ideas.length, FIRST * 2) - FIRST})`}</button></div>
          )}
        </>
      )}
    </div>
  );
}
