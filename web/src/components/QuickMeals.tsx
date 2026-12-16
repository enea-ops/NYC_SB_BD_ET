import { useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, type RecipeMatch } from "../supabase";
import { useTaxonomy } from "../library";
import { HACK_CATEGORY, OFFERINGS_NOTE, PRODUCTS_NOTE, PRODUCT_SECTIONS, useHackLookups, useMarketProducts,
  type RecipeHack, type Market, type MarketProduct } from "../hacks";
import RecipeCard from "./RecipeCard";
import RecipeEditor from "./RecipeEditor";
import { PageHead } from "./Figure";

// Prepped & quick meals: dinners built around store-bought shortcuts, filtered by store and by what they're built around.
export default function QuickMeals({ ctx }: { ctx: Ctx }) {
  const tax = useTaxonomy();
  const look = useHackLookups();
  const products = useMarketProducts();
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
    // Only meals whose store-bought items this store really carries (worked out per item in supabase/library/markets.mjs)
    if (market && !h.markets.includes(market)) return false;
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
          {look?.markets.map((m) => (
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
      {picked && (products ?? []).some((p) => p.market === picked.slug) && (
        <ProductFinder ctx={ctx} market={picked} products={(products ?? []).filter((p) => p.market === picked.slug)} />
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
              extra={<HackStrip h={h} recipeId={r.id} ctx={ctx} marketName={marketName} market={market} products={products ?? []}
                baseLabel={look?.bases.find((b) => b.slug === h.base)?.label ?? h.base} />} />
          );
        })}
      </div>
    </section>
  );
}

// What makes a recipe a shortcut: the store items, where to look, and a button for the list.
export function HackStrip({ h, recipeId, ctx, marketName, market, baseLabel, products = [] }: {
  h: RecipeHack; recipeId: number; ctx: Ctx; marketName: (s: string) => string; market: string | null; baseLabel: string;
  products?: MarketProduct[];
}) {
  const [tips, setTips] = useState(false);
  // Named products that fit this meal's store items, per store
  const fits = (m: string) => products.filter((p) => p.market === m && h.store_items.includes(p.item)).map((p) => p.product_name);
  const tipKeys = Object.keys(h.market_tips).filter((k) => !market || k === market);
  for (const m of h.markets) if (!tipKeys.includes(m) && (!market || m === market) && fits(m).length) tipKeys.push(m);
  const shelf = market ? fits(market) : [];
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
      {shelf.length > 0 && <p className="small"><b>At {marketName(market!)}:</b> {shelf.join(", ")}</p>}
      {h.shortcut_note && <p className="small muted">{h.shortcut_note}</p>}
      <div className="row gap wrap">
        <span className="small muted">{h.markets.map(marketName).join(" · ")}</span>
        <button type="button" className="sm" onClick={addItems}>Add store items to list</button>
        {tipKeys.length > 0 && <button type="button" className="sm ghost" aria-expanded={tips} onClick={() => setTips(!tips)}>{tips ? "Hide tips" : "Where to look"}</button>}
      </div>
      {tips && (
        <ul className="hack-tips small">
          {tipKeys.map((k) => (
            <li key={k}><b>{marketName(k)}:</b> {h.market_tips[k] ?? ""}
              {k !== market && fits(k).length > 0 && <> {h.market_tips[k] ? " " : ""}<span className="muted">Look for {fits(k).join(", ")}.</span></>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// A store's named products, grouped by section, each standing for a generic item you can add to the list.
function ProductFinder({ ctx, market, products }: { ctx: Ctx; market: Market; products: MarketProduct[] }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const f = find.trim().toLowerCase();
  const shown = products.filter((p) => (!section || p.section === section)
    && (!f || p.product_name.toLowerCase().includes(f) || p.item.includes(f) || (p.note ?? "").toLowerCase().includes(f)));
  const sections = Object.keys(PRODUCT_SECTIONS).filter((s) => products.some((p) => p.section === s));
  async function add(p: MarketProduct) {
    const { data, error } = await supabase.rpc("add_market_product_to_list", { p_household: ctx.householdId, p_product: p.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${p.item} to your market list` : `${p.item} is already on your list`);
    ctx.refresh();
  }
  return (
    <div className="finder">
      <div className="quick-head">
        <h2>{market.name} finds</h2>
        <button type="button" className="sm ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide products" : `Browse ${products.length} products`}
        </button>
      </div>
      {open && (
        <>
          <p className="hint">{PRODUCTS_NOTE}</p>
          <div className="row gap wrap">
            <input className="grow" type="search" aria-label={`Search ${market.name} products`} placeholder="Search products" value={find} onChange={(e) => setFind(e.target.value)} />
          </div>
          <div className="chips" role="group" aria-label="Section">
            <button type="button" className={!section ? "chip on" : "chip"} aria-pressed={!section} onClick={() => setSection(null)}>All</button>
            {sections.map((s) => (
              <button type="button" key={s} className={section === s ? "chip on" : "chip"} aria-pressed={section === s} onClick={() => setSection(s)}>{PRODUCT_SECTIONS[s]}</button>
            ))}
          </div>
          <ul className="finder-list">
            {shown.map((p) => (
              <li key={p.id}>
                <div>
                  <b>{p.product_name}</b>{p.seasonal && <span className="pill">Seasonal</span>}
                  <small>{p.note}</small>
                  <small className="muted">Listed as {p.item}</small>
                </div>
                <button type="button" className="sm" onClick={() => add(p)} aria-label={`Add ${p.product_name} to market list`}>Add</button>
              </li>
            ))}
            {shown.length === 0 && <li className="muted">No products match.</li>}
          </ul>
        </>
      )}
    </div>
  );
}
