import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, type RecipeMatch } from "../supabase";
import { useTaxonomy } from "../library";
import { useDrinkLookups, useAlcoholFree, FAMILY_LABEL, AGE_NOTE, type DrinkStyle } from "../drinks";
import RecipeCard from "./RecipeCard";
import { GoesWith } from "./DrinkPairings";
import { PageHead } from "./Figure";

type Show = "recipes" | "pour";

// Drinks: drink recipes by kind (cocktails, mocktails, smoothies...) and a guide to what to pour with food.
export default function Drinks({ ctx, focus }: { ctx: Ctx; focus?: { title: string; at: number } | null }) {
  const tax = useTaxonomy();
  const look = useDrinkLookups();
  const [alcoholFree, setAlcoholFree] = useAlcoholFree();
  const [rows, setRows] = useState<RecipeMatch[] | null>(null);
  const [kindOf, setKindOf] = useState<Map<number, string>>(new Map());
  const [kind, setKind] = useState<string | null>(null);
  const [show, setShow] = useState<Show>("recipes");
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");

  // "Make it" from a recipe's pairings opens this view searched to that drink
  useEffect(() => { if (focus) { setShow("recipes"); setKind(null); setQuery(focus.title); setQ(focus.title); } }, [focus]);
  useEffect(() => { const t = setTimeout(() => setQ(query.trim()), 300); return () => clearTimeout(t); }, [query]);

  useEffect(() => {
    let stale = false;
    supabase.rpc("recipe_matches", { p_household: ctx.householdId, p_category: "drink", p_query: q || null })
      .then(({ data, error }) => {
        if (stale) return;
        if (error) ctx.toast(errMsg(error));
        setRows((data ?? []) as RecipeMatch[]);
      });
    return () => { stale = true; };
  }, [ctx.householdId, ctx.version, q]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    supabase.from("recipes").select("id,drink_kind").not("drink_kind", "is", null)
      .then(({ data }) => setKindOf(new Map((data ?? []).map((x) => [x.id as number, x.drink_kind as string]))));
  }, [ctx.version]);

  const kinds = look?.kinds ?? [];
  const boozyKinds = new Set(kinds.filter((k) => k.alcoholic).map((k) => k.slug));
  const shownKinds = kinds.filter((k) => !(alcoholFree && k.alcoholic));
  useEffect(() => { if (alcoholFree && kind && boozyKinds.has(kind)) setKind(null); }, [alcoholFree, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (rows ?? []).filter((r) => {
    const k = kindOf.get(r.id);
    if (alcoholFree && k && boozyKinds.has(k)) return false;
    return !kind || k === kind;
  }).sort((a, b) => Number(b.ready_now) - Number(a.ready_now) || b.coverage - a.coverage || a.title.localeCompare(b.title)),
  [rows, kindOf, kind, alcoholFree, look]); // eslint-disable-line react-hooks/exhaustive-deps

  const picked = kinds.find((k) => k.slug === kind);
  const showsAlcohol = !alcoholFree && (!kind || boozyKinds.has(kind));
  const styles = (look?.styles ?? []).filter((s) => !(alcoholFree && s.alcoholic));
  const families = (["wine", "beer_cider", "alcohol_free"] as DrinkStyle["family"][]).filter((f) => styles.some((s) => s.family === f));

  return (
    <section className="drinks">
      <PageHead title="Drinks" lede="Cocktails, mocktails, smoothies, coffee and more, plus what to pour with dinner" figure="drinks" tint="sat">
        <div className="summary">
          <div className="figure signal"><b>{list.filter((r) => r.ready_now).length}</b><span>ready to make</span></div>
          <div className="figure"><b>{list.length}</b><span>drinks</span></div>
        </div>
      </PageHead>

      <div className="row gap search-row">
        <input className="grow" type="search" aria-label="Search drinks" placeholder="Search drinks" value={query}
          onChange={(e) => { setQuery(e.target.value); setShow("recipes"); }} />
        <label className="check-row"><input type="checkbox" checked={alcoholFree} onChange={(e) => setAlcoholFree(e.target.checked)} /> Alcohol-free only</label>
      </div>

      <div className="filters">
        <div className="chips" role="group" aria-label="Show">
          <button type="button" className={show === "recipes" ? "chip on" : "chip"} aria-pressed={show === "recipes"} onClick={() => setShow("recipes")}>Drink recipes</button>
          <button type="button" className={show === "pour" ? "chip on" : "chip"} aria-pressed={show === "pour"} onClick={() => setShow("pour")}>What to pour with food</button>
        </div>
        {show === "recipes" && (
          <div className="chips" role="group" aria-label="Kind of drink">
            <button type="button" className={!kind ? "chip on" : "chip"} aria-pressed={!kind} onClick={() => setKind(null)}>All drinks</button>
            {shownKinds.map((k) => (
              <button type="button" key={k.slug} className={kind === k.slug ? "chip on" : "chip"} aria-pressed={kind === k.slug} onClick={() => setKind(k.slug)}>{k.label}</button>
            ))}
          </div>
        )}
      </div>

      {showsAlcohol && <p className="note">{AGE_NOTE}</p>}

      {show === "recipes" && (
        <>
          {picked && <p className="hint">{picked.blurb}</p>}
          <p className="hint legend"><span className="mono">{rows === null ? "Loading" : `${list.length} drink${list.length === 1 ? "" : "s"}.`}</span> Drinks you can make from your pantry come first.</p>
          {rows !== null && list.length === 0 && <div className="empty"><p>No drinks match. Try another kind or clear the search.</p></div>}
          <div className="recipes">
            {list.map((r) => {
              const k = kindOf.get(r.id);
              return (
                <RecipeCard key={r.id} r={r} ctx={ctx} tax={tax} serves={r.servings}
                  extra={<div className="drink-extra">
                    {k && <span className={boozyKinds.has(k) ? "pill adults" : "pill"}>{kinds.find((x) => x.slug === k)?.label ?? k}{boozyKinds.has(k) ? " · 21+" : ""}</span>}
                    <GoesWith drink={r.id} />
                  </div>} />
              );
            })}
          </div>
        </>
      )}

      {show === "pour" && (
        <>
          <p className="hint">No recipe needed: what to ask for at the wine or beer shop, and alcohol-free options that work just as well. Open any recipe to see drinks picked for it.</p>
          {families.map((f) => (
            <div key={f}>
              <div className="section"><h2>{FAMILY_LABEL[f]}</h2></div>
              <div className="pour-grid">
                {styles.filter((s) => s.family === f).map((s) => (
                  <article key={s.slug} className="panel pour">
                    <h3>{s.label}</h3>
                    <p>{s.taste}</p>
                    <p className="small"><b>Ask for:</b> {s.examples}</p>
                    <p className="small muted"><b>Serve:</b> {s.serve}</p>
                    {s.tip && <p className="small muted">{s.tip}</p>}
                    <GoesWith style={s.slug} />
                  </article>
                ))}
              </div>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
