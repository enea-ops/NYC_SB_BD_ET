import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, type RecipeMatch } from "../supabase";
import { useTaxonomy } from "../library";
import { HACK_CATEGORY, OFFERINGS_NOTE, useHackLookups, type RecipeHack, type Market } from "../hacks";
import RecipeCard from "./RecipeCard";
import RecipeEditor from "./RecipeEditor";
import { PageHead } from "./Figure";

// Prepped & quick meals: dinners built around store-bought shortcuts, filtered by store and by what they're built around.
export default function QuickMeals({ ctx }: { ctx: Ctx }) {
  const tax = useTaxonomy();
  const look = useHackLookups();
  const [rows, setRows] = useState<RecipeMatch[] | null>(null);
  const [hacks, setHacks] = useState<Map<number, RecipeHack>>(new Map());
  const [market, setMarket] = useState<string | null>(null);
  const [base, setBase] = useState<string | null>(null);
  const [fast, setFast] = useState(false);
  const [mine, setMine] = useState(true);
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  const [writing, setWriting] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQ(query.trim()), 300); return () => clearTimeout(t); }, [query]);

  const needs = ctx.cooking;
  useEffect(() => {
    let stale = false;
    supabase.rpc("recipe_matches", {
      p_household: ctx.householdId, p_category: HACK_CATEGORY, p_query: q || null, p_max_total: fast ? 20 : null,
      p_free_from: mine && needs.avoid_allergens.length ? needs.avoid_allergens : null,
      p_diets: mine && needs.diets.length ? needs.diets : null,
    }).then(({ data, error }) => {
      if (stale) return;
      if (error) ctx.toast(errMsg(error));
      setRows((data ?? []) as RecipeMatch[]);
    });
    supabase.from("recipe_hacks").select("recipe_id,base,markets,store_items,market_tips,shortcut_note").then(({ data }) => {
      if (!stale) setHacks(new Map(((data ?? []) as RecipeHack[]).map((h) => [h.recipe_id, h])));
    });
    return () => { stale = true; };
  }, [ctx.householdId, ctx.version, q, fast, mine, needs.avoid_allergens, needs.diets]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (rows ?? []).filter((r) => {
    const h = hacks.get(r.id);
    if (!h) return false;
    if (base && h.base !== base) return false;
    if (market && !h.markets.includes(market) && !h.markets.includes("any_supermarket")) return false;
    return true;
  }).sort((a, b) => Number(b.ready_now) - Number(a.ready_now) || b.coverage - a.coverage || a.minutes - b.minutes), [rows, hacks, base, market]);

  if (writing) return <RecipeEditor ctx={ctx} recipeId={null} startAsHack onDone={() => { setWriting(false); ctx.refresh(); }} />;

  const marketName = (slug: string) => look?.markets.find((m) => m.slug === slug)?.name ?? slug;
  const picked: Market | undefined = look?.markets.find((m) => m.slug === market);
  const baseInfo = look?.bases.find((b) => b.slug === base);
  const hasNeeds = needs.avoid_allergens.length > 0 || needs.diets.length > 0;

  return (
    <section className="quick-meals">
      <PageHead title="Prepped & quick meals" lede="Dinners built around store-bought shortcuts: a rotisserie chicken, the frozen aisle, oven-ready pans and the deli counter" figure="tote" tint="fri">
        <div className="summary">
          <div className="figure signal"><b>{list.filter((r) => r.minutes <= 20).length}</b><span>in 20 min or less</span></div>
          <div className="figure"><b>{list.length}</b><span>shortcut meals</span></div>
        </div>
      </PageHead>

      <div className="row gap search-row">
        <input className="grow" type="search" aria-label="Search shortcut meals" placeholder="Search shortcut meals" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className="primary" onClick={() => setWriting(true)}>Make your own</button>
      </div>

      <div className="filters">
        <div className="chips" role="group" aria-label="Store">
          <button type="button" className={!market ? "chip on" : "chip"} aria-pressed={!market} onClick={() => setMarket(null)}>Any store</button>
          {look?.markets.filter((m) => m.slug !== "any_supermarket").map((m) => (
            <button type="button" key={m.slug} className={market === m.slug ? "chip on" : "chip"} aria-pressed={market === m.slug} onClick={() => setMarket(m.slug)}>{m.name}</button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Built around">
          <button type="button" className={!base ? "chip on" : "chip"} aria-pressed={!base} onClick={() => setBase(null)}>Everything</button>
          {look?.bases.map((b) => (
            <button type="button" key={b.slug} className={base === b.slug ? "chip on" : "chip"} aria-pressed={base === b.slug} onClick={() => setBase(b.slug)}>{b.label}</button>
          ))}
        </div>
        <div className="row gap wrap toggles">
          <label className="check-row"><input type="checkbox" checked={fast} onChange={(e) => setFast(e.target.checked)} /> 20 minutes or less</label>
          {hasNeeds && <label className="check-row"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Fit my allergies and diets</label>}
        </div>
      </div>

      {(baseInfo || picked) && (
        <p className="hint">{baseInfo?.blurb}{baseInfo && picked?.note ? " " : ""}{picked?.note}</p>
      )}
      <p className="hint legend"><span className="mono">{rows === null ? "Loading" : `${list.length} meal${list.length === 1 ? "" : "s"}.`}</span> {OFFERINGS_NOTE}</p>

      {rows !== null && list.length === 0 && (
        <div className="empty"><p>No shortcut meals match. Try another store, or make your own from what your store sells.</p></div>
      )}
      <div className="recipes">
        {list.map((r) => {
          const h = hacks.get(r.id)!;
          return (
            <RecipeCard key={r.id} r={r} ctx={ctx} tax={tax} serves={ctx.cooking.servings}
              extra={<HackStrip h={h} recipeId={r.id} ctx={ctx} marketName={marketName} market={market}
                baseLabel={look?.bases.find((b) => b.slug === h.base)?.label ?? h.base} />} />
          );
        })}
      </div>
    </section>
  );
}

// What makes a recipe a shortcut: the store items, where to look, and a button for the list.
export function HackStrip({ h, recipeId, ctx, marketName, market, baseLabel }: {
  h: RecipeHack; recipeId: number; ctx: Ctx; marketName: (s: string) => string; market: string | null; baseLabel: string;
}) {
  const [tips, setTips] = useState(false);
  const tipKeys = Object.keys(h.market_tips).filter((k) => !market || k === market);
  async function addItems() {
    const { data, error } = await supabase.rpc("add_hack_items_to_list", { p_household: ctx.householdId, p_recipe: recipeId });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${data} store item${data === 1 ? "" : "s"} to your market list` : "Already in your pantry or on your list");
    ctx.refresh();
  }
  return (
    <div className="hack-strip">
      <div className="hack-line">
        <span className="pill hack">{baseLabel}</span>
        <span className="small"><b>Store-bought:</b> {h.store_items.join(", ")}</span>
      </div>
      {h.shortcut_note && <p className="small muted">{h.shortcut_note}</p>}
      <div className="row gap wrap">
        <span className="small muted">{h.markets.map(marketName).join(" · ")}</span>
        <button type="button" className="sm" onClick={addItems}>Add store items to list</button>
        {tipKeys.length > 0 && <button type="button" className="sm ghost" aria-expanded={tips} onClick={() => setTips(!tips)}>{tips ? "Hide tips" : "Where to look"}</button>}
      </div>
      {tips && (
        <ul className="hack-tips small">
          {tipKeys.map((k) => <li key={k}><b>{marketName(k)}:</b> {h.market_tips[k]}</li>)}
        </ul>
      )}
    </div>
  );
}
