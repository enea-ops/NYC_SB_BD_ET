import { useEffect, useMemo, useState } from "react";
import type { Ctx, CookFor } from "../App";
import { supabase, errMsg, AUDIENCES, AUDIENCE_LABEL, type Audience, type RecipeMatch } from "../supabase";
import { useTaxonomy, SKILLS, SKILL_LABEL, TIME_BUCKETS, COST_LABEL } from "../library";
import RecipeCard, { type CardRecipe } from "./RecipeCard";
import { needsText, type GroupNeeds } from "./Needs";
import { PageHead } from "./Figure";
import InSeasonNow from "./InSeasonNow";
import PickyEaters from "./PickyEaters";
import { SEASONS, SEASON_LABEL, seasonOf, monthNow, recipesInSeason, type Season } from "../seasonal";

interface Filters {
  category: string | null; query: string; max_prep: number | null; time_bucket: string | null; skill: string | null;
  life_stage: string | null; diets: string[]; free_from: string[]; cuisine: string | null; method: string | null;
  max_cost: string | null; max_calories: number | null; min_protein: number | null; max_ingredients: number | null;
  freezer: boolean; basic_equipment: boolean;
}
const EMPTY: Filters = {
  category: null, query: "", max_prep: null, time_bucket: null, skill: null, life_stage: null, diets: [], free_from: [],
  cuisine: null, method: null, max_cost: null, max_calories: null, min_protein: null, max_ingredients: null,
  freezer: false, basic_equipment: false,
};

interface Hide { recipe_id: number; cooked_at: string | null; hidden_until: string | null; recipes: { title: string } | null }
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const hiddenNote = (h: Hide) =>
  h.hidden_until === null ? (h.cooked_at ? `Cooked ${day(h.cooked_at)}, hidden` : "Hidden")
    : `Cooked ${day(h.cooked_at ?? h.hidden_until)}, back ${day(h.hidden_until)}`;

const num = (v: string) => (v === "" ? null : Number(v));
const str = (v: string) => (v === "" ? null : v);

export default function Recipes({ ctx }: { ctx: Ctx }) {
  const tax = useTaxonomy();
  const [aud, setAud] = useState<Audience | null>(null);
  const [f, setF] = useState<Filters>(EMPTY);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<RecipeMatch[] | null>(null);
  const [sugar, setSugar] = useState<Map<number, number | null>>(new Map());
  const [needs, setNeeds] = useState<GroupNeeds | null>(null);
  const [diners, setDiners] = useState<{ id: string; name: string }[]>([]);
  const [pickedDiners, setPickedDiners] = useState<string[]>([]);
  const [events, setEvents] = useState<{ id: string; title: string; starts_at: string }[]>([]);
  const [hides, setHides] = useState<Hide[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [season, setSeason] = useState<Season | null>(null);
  const [seasonal, setSeasonal] = useState<Map<number, string[]> | null>(null);
  const nowSeason = seasonOf(monthNow());
  const cf = ctx.cookFor;
  const cfKey = cf.kind === "event" ? `event:${cf.event}` : cf.kind;
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (k: "diets" | "free_from", slug: string) =>
    setF((p) => ({ ...p, [k]: p[k].includes(slug) ? p[k].filter((x) => x !== slug) : [...p[k], slug] }));

  useEffect(() => { const t = setTimeout(() => set("query", query.trim()), 300); return () => clearTimeout(t); }, [query]);

  // Sugar isn't part of recipe_matches; read it once from the library view.
  useEffect(() => {
    supabase.from("recipe_library").select("id,sugar_g").then(({ data }) =>
      setSugar(new Map((data ?? []).map((x) => [x.id as number, x.sugar_g as number | null]))));
  }, [ctx.householdId]);

  // Recipes cooked this week or hidden: off the ranked list until they come back or are shown again
  useEffect(() => {
    supabase.from("recipe_hides").select("recipe_id, cooked_at, hidden_until, recipes(title)").eq("household_id", ctx.householdId)
      .then(({ data }) => setHides(((data ?? []) as unknown as Hide[])
        .filter((h) => h.hidden_until === null || new Date(h.hidden_until).getTime() > Date.now())));
  }, [ctx.householdId, ctx.version]);

  async function showAgain(h: Hide) {
    // Keep when it was cooked; a recipe that was only hidden has nothing to keep
    const q = h.cooked_at
      ? supabase.from("recipe_hides").update({ hidden_until: new Date().toISOString() })
      : supabase.from("recipe_hides").delete();
    const { error } = await q.eq("household_id", ctx.householdId).eq("recipe_id", h.recipe_id);
    if (error) return ctx.toast(errMsg(error));
    ctx.refresh();
  }

  // Who's eating: people without an account in this household, and upcoming events
  useEffect(() => {
    supabase.from("household_diners").select("id,name").eq("household_id", ctx.householdId).order("created_at")
      .then(({ data }) => setDiners((data ?? []) as { id: string; name: string }[]));
    supabase.rpc("my_events").then(({ data }) => setEvents(((data ?? []) as { id: string; title: string; starts_at: string; my_rsvp: string | null }[])
      .filter((e) => new Date(e.starts_at).getTime() > Date.now() - 86400000 && e.my_rsvp !== "declined")));
  }, [ctx.householdId, ctx.version]);

  // Combined needs of everyone at the table (never per person)
  useEffect(() => {
    if (cf.kind === "anyone") { setNeeds(null); return; }
    let stale = false;
    supabase.rpc("group_needs", {
      p_household: ctx.householdId, p_members: cf.kind === "household",
      p_diners: cf.kind === "household" ? pickedDiners : [], p_event: cf.kind === "event" ? cf.event : null,
    }).then(({ data, error }) => {
      if (stale) return;
      // If the table can't be read, still respect your own needs
      if (error) { setNeeds({ people: ctx.cooking.servings, unknown: 0, allergens: ctx.cooking.avoid_allergens, diets: ctx.cooking.diets }); return; }
      setNeeds(((data ?? []) as GroupNeeds[])[0] ?? null);
    });
    return () => { stale = true; };
  }, [ctx.householdId, cfKey, pickedDiners, ctx.cooking.avoid_allergens, ctx.cooking.diets]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cf.kind !== "anyone" && !needs) return;   // wait for the table's needs before filtering
    let stale = false;
    const freeFrom = [...new Set([...f.free_from, ...(needs?.allergens ?? [])])];
    const diets = [...new Set([...f.diets, ...(needs?.diets ?? [])])];
    supabase.rpc("recipe_matches", {
      p_household: ctx.householdId, p_audience: aud, p_category: f.category, p_query: f.query || null,
      p_max_prep: f.max_prep, p_time_bucket: f.time_bucket, p_skill: f.skill, p_life_stage: f.life_stage,
      p_diets: diets.length ? diets : null, p_free_from: freeFrom.length ? freeFrom : null,
      p_cuisine: f.cuisine, p_method: f.method, p_max_cost: f.max_cost, p_max_calories: f.max_calories,
      p_min_protein: f.min_protein, p_max_ingredients: f.max_ingredients,
      p_freezer: f.freezer || null, p_basic_equipment: f.basic_equipment || null,
    }).then(({ data }) => { if (!stale) setRows((data ?? []) as RecipeMatch[]); });
    return () => { stale = true; };
  }, [ctx.householdId, ctx.version, aud, f, needs, cf.kind]);

  // Season filter: recipes tagged for it or built on produce that peaks then
  useEffect(() => {
    if (!season) { setSeasonal(null); return; }
    let stale = false;
    recipesInSeason(season).then((m) => { if (!stale) setSeasonal(m); });
    return () => { stale = true; };
  }, [season, ctx.version]);

  const active = useMemo(() => Object.entries(f).filter(([k, v]) =>
    k !== "category" && k !== "query" && (Array.isArray(v) ? v.length > 0 : v !== null && v !== false)).length, [f]);

  const hiddenIds = new Set(hides.map((h) => h.recipe_id));
  const list: CardRecipe[] = (rows ?? []).filter((r) => !hiddenIds.has(r.id) && (!season || !seasonal || seasonal.has(r.id)))
    .map((r) => ({ ...r, sugar_g: sugar.get(r.id) ?? null }));
  const serves = cf.kind === "anyone" || cf.kind === "me" ? ctx.cooking.servings : Math.max(1, needs?.people ?? ctx.cooking.servings);
  const needLine = needs ? needsText(needs, tax) : "";
  const pickCookFor = (v: string) => {
    if (v.startsWith("event:")) {
      const e = events.find((x) => x.id === v.slice(6));
      ctx.setCookFor({ kind: "event", event: v.slice(6), title: e?.title ?? "Event" });
    } else ctx.setCookFor({ kind: v as Exclude<CookFor["kind"], "event"> });
  };
  // Recipes you can (nearly) make that use pantry items due in the next few days come first.
  const useUp = list.filter((r) => r.uses_expiring?.length > 0 && (r.coverage >= 1 || r.missing.length <= 2))
    .sort((a, b) => b.uses_expiring.length - a.uses_expiring.length || b.coverage - a.coverage).slice(0, 6);
  const ready = list.filter((r) => r.ready_now && !useUp.includes(r));
  const unlocked = list.filter((r) => !r.ready_now && r.coverage >= 1 && !useUp.includes(r));
  const close = list.filter((r) => r.coverage < 1 && r.missing.length <= 2 && r.coverage > 0 && !useUp.includes(r));
  const rest = list.filter((r) => !useUp.includes(r) && !ready.includes(r) && !unlocked.includes(r) && !close.includes(r));

  // A plain function, not a component, so cards keep their state (an open "Cooked it" form) when the list re-renders
  const section = (title: string, hint: string, items: CardRecipe[]) =>
    items.length ? (
      <>
        <div className="section"><h2>{title}</h2>{hint && <small>{hint}</small>}</div>
        <div className="recipes">{items.map((r) => <RecipeCard key={r.id} r={r} ctx={ctx} tax={tax} serves={serves} hideable inSeason={season ? seasonal?.get(r.id) : undefined} />)}</div>
      </>
    ) : null;

  const primary = tax?.categories.filter((c) => c.is_primary) ?? [];
  const secondary = tax?.categories.filter((c) => !c.is_primary) ?? [];
  const stageNote = tax?.audiences.find((a) => a.slug === f.life_stage)?.note;
  const babies = aud === "infants" || !!f.life_stage?.startsWith("infant_");
  const picky = f.life_stage === "picky_eaters";
  const togglePicky = () => set("life_stage", picky ? null : "picky_eaters");
  const kidsShown = aud === "kids" || aud === "toddlers" || picky ||
    ["toddler_12_24", "preschool_2_5", "child_6_12"].includes(f.life_stage ?? "");

  return (
    <section>
      <PageHead title="Recipes" lede="Ranked by what you already have and what’s on your list" figure="recipes" tint="wed">
        <div className="summary">
          <div className="figure signal"><b>{list.filter((r) => r.ready_now).length}</b><span>ready to cook</span></div>
          <div className="figure"><b>{unlocked.length}</b><span>once you shop</span></div>
          <div className="figure"><b>{close.length}</b><span>almost there</span></div>
        </div>
      </PageHead>
      <div className="panel cook-for">
        <div className="row gap wrap">
          <label className="cook-for-pick">Cooking for
            <select value={cfKey} onChange={(e) => pickCookFor(e.target.value)}>
              <option value="anyone">Anyone (no needs applied)</option>
              <option value="me">Me ({ctx.cooking.servings} {ctx.cooking.servings === 1 ? "serving" : "servings"})</option>
              <option value="household">My household</option>
              {cf.kind === "event" && !events.some((e) => e.id === cf.event) && <option value={cfKey}>{cf.title}</option>}
              {events.length > 0 && <optgroup label="Events">{events.map((e) => <option key={e.id} value={`event:${e.id}`}>{e.title}</option>)}</optgroup>}
            </select>
          </label>
          {cf.kind === "household" && diners.length > 0 && (
            <div className="chips" role="group" aria-label="Also eating">
              {diners.map((d) => {
                const on = pickedDiners.includes(d.id);
                return <button type="button" key={d.id} className={on ? "chip on" : "chip"} aria-pressed={on}
                  onClick={() => setPickedDiners(on ? pickedDiners.filter((x) => x !== d.id) : [...pickedDiners, d.id])}>{d.name}</button>;
              })}
            </div>
          )}
        </div>
        {cf.kind !== "anyone" && needs && (
          <p className="small">
            {cf.kind === "me" ? "Your needs" : `${needs.people} ${needs.people === 1 ? "person" : "people"}`}
            {needLine ? `: only recipes with ${needLine}.` : ": no allergies or diets to work around."}
            {cf.kind !== "me" && " Amounts scale to everyone."}
            {needs.unknown > 0 && <span className="muted"> {needs.unknown} {needs.unknown === 1 ? "person hasn't" : "people haven't"} shared their needs, so check with them.</span>}
          </p>
        )}
        {cf.kind !== "anyone" && <p className="muted small">Needs are combined, so nobody sees whose they are. Ready-to-cook recipes from your pantry come first.</p>}
      </div>
      <div className="row gap search-row">
        <input className="grow" type="search" aria-label="Search recipes" placeholder="Search recipes by name" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button type="button" className={open ? "on" : ""} aria-expanded={open} onClick={() => setOpen(!open)}>Filters{active ? ` (${active})` : ""}</button>
        {(active > 0 || f.category || query || aud || season) && <button type="button" className="ghost" onClick={() => { setF(EMPTY); setQuery(""); setAud(null); setSeason(null); }}>Clear</button>}
      </div>
      <div className="filters">
        <div className="chips" role="group" aria-label="Meal">
          <button type="button" className={!f.category ? "chip on" : "chip"} aria-pressed={!f.category} onClick={() => set("category", null)}>All meals</button>
          {primary.map((c) => (
            <button type="button" key={c.slug} className={f.category === c.slug ? "chip on" : "chip"} aria-pressed={f.category === c.slug} onClick={() => set("category", c.slug)}>{c.label}</button>
          ))}
          <select className="chip-select" aria-label="More categories" value={secondary.some((c) => c.slug === f.category) ? f.category! : ""} onChange={(e) => set("category", str(e.target.value))}>
            <option value="">More categories</option>
            {secondary.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}
          </select>
        </div>
        <div className="chips" role="group" aria-label="Who it is for">
          <button type="button" className={!aud ? "chip on" : "chip"} aria-pressed={!aud} onClick={() => setAud(null)}>Everyone</button>
          {AUDIENCES.map((a) => <button type="button" key={a} className={aud === a ? "chip on" : "chip"} aria-pressed={aud === a} onClick={() => setAud(a)}>{AUDIENCE_LABEL[a]}</button>)}
          <button type="button" className={picky ? "chip on" : "chip"} aria-pressed={picky} onClick={togglePicky}>Picky eaters</button>
        </div>
        <div className="chips" role="group" aria-label="Season">
          <button type="button" className={!season ? "chip on" : "chip"} aria-pressed={!season} onClick={() => setSeason(null)}>Any season</button>
          {[nowSeason, ...SEASONS.filter((s) => s !== nowSeason)].map((s) => (
            <button type="button" key={s} className={season === s ? "chip on" : "chip"} aria-pressed={season === s} onClick={() => setSeason(s)}>
              {SEASON_LABEL[s]}{s === nowSeason ? " (now)" : ""}
            </button>
          ))}
        </div>
      </div>

      {open && tax && (
        <div className="panel filter-panel">
          <div className="filter-grid">
            <label>Prep time<select value={f.max_prep ?? ""} onChange={(e) => set("max_prep", num(e.target.value))}>
              <option value="">Any</option>{[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} min or less</option>)}
            </select></label>
            <label>Total time<select value={f.time_bucket ?? ""} onChange={(e) => set("time_bucket", str(e.target.value))}>
              <option value="">Any</option>{TIME_BUCKETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></label>
            <label>Skill level<select value={f.skill ?? ""} onChange={(e) => set("skill", str(e.target.value))}>
              <option value="">Any</option>{SKILLS.map((s) => <option key={s} value={s}>{SKILL_LABEL[s]} and easier</option>)}
            </select></label>
            <label>Cooking for<select value={f.life_stage ?? ""} onChange={(e) => set("life_stage", str(e.target.value))}>
              <option value="">Anyone</option>
              <optgroup label="Age or life stage">{tax.audiences.filter((a) => a.kind === "life_stage").map((a) => <option key={a.slug} value={a.slug}>{a.label}</option>)}</optgroup>
              <optgroup label="Groups">{tax.audiences.filter((a) => a.kind === "group").map((a) => <option key={a.slug} value={a.slug}>{a.label}</option>)}</optgroup>
            </select></label>
            <label>Cuisine<select value={f.cuisine ?? ""} onChange={(e) => set("cuisine", str(e.target.value))}>
              <option value="">Any</option>{tax.cuisines.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}
            </select></label>
            <label>Cooking method<select value={f.method ?? ""} onChange={(e) => set("method", str(e.target.value))}>
              <option value="">Any</option>{tax.methods.map((m) => <option key={m.slug} value={m.slug}>{m.label}</option>)}
            </select></label>
            <label>Cost per serving<select value={f.max_cost ?? ""} onChange={(e) => set("max_cost", str(e.target.value))}>
              <option value="">Any</option>
              <option value="budget">{COST_LABEL.budget} (up to $2)</option>
              <option value="moderate">{COST_LABEL.moderate} or less (up to $5)</option>
            </select></label>
            <label>Calories per serving<select value={f.max_calories ?? ""} onChange={(e) => set("max_calories", num(e.target.value))}>
              <option value="">Any</option>{[200, 300, 400, 500, 600].map((c) => <option key={c} value={c}>{c} kcal or less</option>)}
            </select></label>
            <label>Protein per serving<select value={f.min_protein ?? ""} onChange={(e) => set("min_protein", num(e.target.value))}>
              <option value="">Any</option>{[10, 15, 20, 30].map((p) => <option key={p} value={p}>{p} g or more</option>)}
            </select></label>
            <label>Ingredients<select value={f.max_ingredients ?? ""} onChange={(e) => set("max_ingredients", num(e.target.value))}>
              <option value="">Any number</option><option value={5}>5 or fewer</option><option value={10}>10 or fewer</option>
            </select></label>
          </div>
          <div className="row gap wrap toggles">
            <label className="check-row"><input type="checkbox" checked={f.freezer} onChange={(e) => set("freezer", e.target.checked)} /> Freezer-friendly</label>
            <label className="check-row"><input type="checkbox" checked={f.basic_equipment} onChange={(e) => set("basic_equipment", e.target.checked)} /> Basic kitchen only</label>
          </div>
          <div className="filter-label">Dietary needs</div>
          <div className="chips" role="group" aria-label="Dietary needs">
            {tax.diets.map((d) => <button type="button" key={d.slug} className={f.diets.includes(d.slug) ? "chip on" : "chip"} aria-pressed={f.diets.includes(d.slug)} onClick={() => toggle("diets", d.slug)}>{d.label}</button>)}
          </div>
          <div className="filter-label">Free from</div>
          <div className="chips" role="group" aria-label="Free from">
            {tax.allergens.map((a) => <button type="button" key={a.slug} className={f.free_from.includes(a.slug) ? "chip on" : "chip"} aria-pressed={f.free_from.includes(a.slug)} onClick={() => toggle("free_from", a.slug)}>No {a.label.toLowerCase()}</button>)}
          </div>
          <p className="note">"Free from" hides recipes whose ingredients contain or may contain that allergen. It is not a safety guarantee: brands differ, and cross-contact can happen in any kitchen. Always check labels. Diet tags, nutrition and costs are estimates.</p>
        </div>
      )}

      {kidsShown && <PickyEaters on={picky} onToggle={togglePicky} />}
      <InSeasonNow ctx={ctx} onSeason={() => setSeason(nowSeason)} seasonOn={season === nowSeason} />
      {season && <p className="hint">{SEASON_LABEL[season]} recipes: made for the season or built on Northeast produce at its best then.</p>}
      {stageNote && <p className="note">{stageNote}</p>}
      {babies && (
        <p className="hint">Infant recipes are a separate, reviewed category. Each one has a minimum age, texture and choking notes, and no honey, added salt or added sugar. Check with your pediatrician, especially about allergens.</p>
      )}
      <p className="hint legend">
        <span className="mono">{rows === null ? "Loading" : `${list.length} recipe${list.length === 1 ? "" : "s"}.`}</span>
        <span className="sw pantry" /> In pantry <span className="sw sw-list" /> On your list. Recipes you can make with the most of what you have rank first.
      </p>
      {rows !== null && list.length === 0 && (
        <div className="empty"><p>{needs && needLine ? `No recipes fit everyone (${needLine}) with these filters. Try clearing filters, or cook two dishes.` : "No recipes match these filters."}</p></div>
      )}
      {section("Use it up", "Uses pantry food that’s due in the next few days", useUp)}
      {section("Ready to cook", "Everything is in your pantry", ready)}
      {section("Unlocked by your list", "Cookable once you shop", unlocked)}
      {section("Almost there", "1 or 2 items away", close)}
      {section("More ideas", "", rest)}
      {hides.length > 0 && (
        <div className="panel hidden-recipes">
          <button type="button" className="ghost" aria-expanded={showHidden} onClick={() => setShowHidden(!showHidden)}>
            Cooked and hidden ({hides.length})
          </button>
          {hides.some((h) => h.cooked_at) && <button type="button" className="sm" onClick={() => ctx.share("cooked")}>Share what I cooked</button>}
          {showHidden && (
            <ul className="hidden-list">
              {hides.map((h) => (
                <li key={h.recipe_id} className="row gap">
                  <span className="grow">{h.recipes?.title ?? "Recipe"}<br /><small className="muted">{hiddenNote(h)}</small></span>
                  <button type="button" className="sm" onClick={() => showAgain(h)}>Show again</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
