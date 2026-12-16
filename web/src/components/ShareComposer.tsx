import { useCallback, useEffect, useMemo, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, isoDate, MEAL_LABEL, MEALS, type Meal } from "../supabase";
import { BOROUGHS, MARKET_SUGGESTIONS, tagify, useMyGroups, useNeighborhoods, type Profile } from "../social";
import { fmtMinutes, useTaxonomy } from "../library";
import { PLAN_OUT_LABEL, type PlanOutKind } from "../eatingOut";
import RecipeEditor, { type RecipePayload } from "./RecipeEditor";
import RecipePreview from "./RecipePreview";

export type ShareKind = "recipe" | "cooked" | "haul" | "plan" | "list" | "note";

export const SHARE_KINDS: { id: ShareKind; label: string; hint: string }[] = [
  { id: "recipe", label: "A recipe", hint: "One of yours, or write a new one" },
  { id: "cooked", label: "What I cooked", hint: "Today's dishes" },
  { id: "haul", label: "What I bought", hint: "Today's market run" },
  { id: "plan", label: "My meal plan", hint: "The whole week or a few days" },
  { id: "list", label: "Market list", hint: "What you still need" },
  { id: "note", label: "Note", hint: "A tip, a swap, a find" },
];

interface Mine {
  id: number; title: string; meal_type: Meal; total_minutes: number; overnight: boolean; source: string;
  imported: boolean; source_name: string | null; source_url: string | null; source_author: string | null;
}
interface Bought { id: string; quantity: string | null; created_at: string; ingredients: { name: string; category: string } | null }
interface Dish { id: number; title: string; minutes: number | null; household_id: string | null; source_id: string | null; attribution: string | null }
interface Cooked { recipe_id: number; cooked_at: string; recipes: Dish | null }
interface PlanRow {
  id: string; day: string; meal_type: Meal; recipe_id: number | null; out_kind: PlanOutKind | null;
  recipes: { title: string; source_id: string | null; attribution: string | null } | null;
}

const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dayLabel = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
const when = (iso: string) => {
  const d = new Date(iso);
  const today = startOfDay();
  if (d >= today) return `today, ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  return d >= y ? "yesterday" : d.toLocaleDateString(undefined, { weekday: "long" });
};
const toggleIn = <T,>(set: Set<T>, v: T) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n; };

export default function ShareComposer({ ctx, me, initial, onDone, group }: {
  ctx: Ctx; me: Profile; initial: ShareKind | null; onDone: (posted: boolean) => void;
  // Opened from inside a group: posts there by default
  group?: { id: string; name: string } | null;
}) {
  const hoods = useNeighborhoods();
  const groups = useMyGroups();
  const [kind, setKind] = useState<ShareKind | null>(initial);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tags, setTags] = useState("");
  const [hood, setHood] = useState(me.neighborhood ?? "");
  const [market, setMarket] = useState("");
  // "followers", "public", or "group:<id>"
  const [audience, setAudience] = useState<string>(group ? `group:${group.id}` : me.is_public ? "public" : "followers");
  const groupId = audience.startsWith("group:") ? audience.slice(6) : null;
  const groupName = groupId ? (groups.find((g) => g.id === groupId)?.name ?? group?.name ?? "the group") : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // What each kind shares. Kept here so switching kinds and back doesn't lose a pick.
  const [recipeId, setRecipeId] = useState<number | null>(null);
  const [writing, setWriting] = useState<number | "new" | null>(null);
  const [mineVersion, setMineVersion] = useState(0);
  const [cooked, setCooked] = useState<Set<number>>(new Set());
  const [bought, setBought] = useState<Set<string>>(new Set());
  const [meals, setMeals] = useState<Set<string>>(new Set());
  const [cookedNames, setCookedNames] = useState<string[]>([]);
  const [planRange, setPlanRange] = useState<[Date, Date] | null>(null);
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [listCount, setListCount] = useState(0);

  useEffect(() => {
    supabase.rpc("my_recipes", { p_household: ctx.householdId }).then(({ data }) => setMine((data ?? []) as Mine[]));
  }, [ctx.householdId, mineVersion]);
  useEffect(() => {
    supabase.from("shopping_items").select("id", { count: "exact", head: true }).eq("household_id", ctx.householdId)
      .then(({ count }) => setListCount(count ?? 0));
  }, [ctx.householdId]);
  useEffect(() => { setError(null); }, [kind]);

  const picked = mine?.find((r) => r.id === recipeId) ?? null;

  const placeholder = useMemo(() => {
    switch (kind) {
      case "recipe": return picked?.title ?? "Grandma's lentil soup";
      case "cooked": return cookedNames.length ? `Cooked today: ${cookedNames.slice(0, 2).join(" and ")}${cookedNames.length > 2 ? " and more" : ""}` : "What I cooked today";
      case "haul": return market.trim() ? `Today's haul from ${market.trim()}` : "What I picked up today";
      case "plan": return planRange ? `My meal plan, ${shortDate(planRange[0])} to ${shortDate(planRange[1])}` : "My meal plan this week";
      case "list": return "This week's market list";
      default: return "What's on your mind?";
    }
  }, [kind, picked, cookedNames, market, planRange]);

  if (writing !== null) {
    return (
      <RecipeEditor ctx={ctx} recipeId={writing === "new" ? null : writing} onDone={(id) => {
        setWriting(null);
        if (id) { setRecipeId(id); setMineVersion((v) => v + 1); ctx.refresh(); }
      }} />
    );
  }

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!kind) return;
    setBusy(true); setError(null);
    try {
      const t = title.trim() || (kind === "note" ? "" : placeholder);
      if (!t) throw new Error("Add a title");
      let rid: number | null = null;
      let pick: Record<string, unknown> | null = null;
      if (kind === "recipe") {
        if (!picked) throw new Error("Pick a recipe, or write a new one");
        if (picked.imported) throw new Error("Imported recipes stay in your household. Mark it as your own first if you wrote it");
        rid = picked.id;
      }
      if (kind === "cooked") { if (!cooked.size) throw new Error("Pick at least one dish"); pick = { recipes: [...cooked] }; }
      if (kind === "haul") { if (!bought.size) throw new Error("Pick at least one thing"); pick = { pantry: [...bought] }; }
      if (kind === "plan") { if (!meals.size) throw new Error("Pick at least one meal"); pick = { meals: [...meals] }; }
      const { error } = await supabase.rpc("publish_post", {
        p_kind: kind, p_title: t, p_body: body.trim() || null,
        p_tags: tags.split(/[,\s]+/).map(tagify).filter(Boolean).slice(0, 8),
        p_neighborhood: hood || null, p_market: market.trim() || null, p_audience: groupId ? "group" : audience,
        p_household: ctx.householdId, p_recipe: rid, p_pick: pick, p_group: groupId,
      });
      if (error) throw error;
      ctx.toast(groupId ? `Shared in ${groupName}` : audience === "public" && me.is_public ? "Shared in the Community feed" : "Shared with your followers");
      onDone(true);
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  }

  return (
    <form className="tray composer" onSubmit={publish}>
      <div className="row gap wrap">
        <h2 className="grow">Share</h2>
        <button type="button" className="ghost sm" onClick={() => onDone(false)}>Cancel</button>
      </div>
      <div className="share-kinds" role="group" aria-label="What to share">
        {SHARE_KINDS.map((k) => (
          <button type="button" key={k.id} className={`share-kind ${kind === k.id ? "on" : ""}`} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            <b>{k.label}</b><span>{k.hint}</span>
          </button>
        ))}
      </div>

      {kind === "recipe" && (
        <RecipePick ctx={ctx} mine={mine} picked={picked} onPick={setRecipeId}
          onWrite={() => setWriting("new")} onEdit={(id) => setWriting(id)} onOwned={() => setMineVersion((v) => v + 1)} />
      )}
      {kind === "cooked" && <CookedPick ctx={ctx} picked={cooked} setPicked={setCooked} onNames={setCookedNames} />}
      {kind === "haul" && <BoughtPick ctx={ctx} picked={bought} setPicked={setBought} />}
      {kind === "plan" && <PlanPick ctx={ctx} picked={meals} setPicked={setMeals} onRange={setPlanRange} />}
      {kind === "list" && <p className="hint">Shares a copy of your household's market list as it is now ({listCount} {listCount === 1 ? "item" : "items"}): names and amounts only, never who added what.</p>}

      {kind && (
        <>
          <label className="field">Title<input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} /></label>
          <label className="field">{kind === "note" ? "Note" : "Say something about it (optional)"}
            <textarea rows={kind === "note" ? 4 : 2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)}
              placeholder={kind === "haul" ? "The leeks were great this week" : kind === "plan" ? "Cooking once, eating twice" : kind === "cooked" ? "How it turned out" : "Tips, swaps, where you found the good leeks"} />
          </label>
          <details className="share-more">
            <summary>Tags, neighborhood and market</summary>
            <div className="filter-grid">
              <label>Tags<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="weeknight, budget" /></label>
              <label>Neighborhood
                <select value={hood} onChange={(e) => setHood(e.target.value)}>
                  <option value="">Don't say</option>
                  {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>)}
                </select>
              </label>
              <label>Market<input list="market-names" value={market} maxLength={60} onChange={(e) => setMarket(e.target.value)} placeholder="Optional" /></label>
            </div>
            <p className="hint">Neighborhood only, never an address. Leave it blank if you'd rather not say.</p>
            <datalist id="market-names">{MARKET_SUGGESTIONS.map((m) => <option key={m} value={m} />)}</datalist>
          </details>
          <div className="row gap wrap share-send">
            <label className="field">Who sees it
              <select value={audience} onChange={(e) => setAudience(e.target.value)}>
                <option value="followers">Followers</option>
                <option value="public">Everyone</option>
                {(groups.length > 0 || group) && (
                  <optgroup label="A group">
                    {group && !groups.some((g) => g.id === group.id) && <option value={`group:${group.id}`}>{group.name}</option>}
                    {groups.map((g) => <option key={g.id} value={`group:${g.id}`}>{g.name}</option>)}
                  </optgroup>
                )}
              </select>
            </label>
            <span className="grow" />
            <button type="submit" className="primary" disabled={busy}>{busy ? "Sharing…" : "Share"}</button>
          </div>
          {groupId && <p className="hint">Only members of {groupName} will see this. It won't show in the main feed or on your profile.</p>}
          {!me.is_public && audience === "public" && <p className="hint">Your profile is private, so only followers you approved will see this until you make your profile public.</p>}
          {kind !== "recipe" && kind !== "note" && kind !== "list" && <p className="hint">Posts a copy as it is now. Imported recipes show by name with their source, never the full recipe.</p>}
          {error && <p className="note error" role="alert">{error}</p>}
        </>
      )}
    </form>
  );
}

/* ---------------------------------------------------------------- a recipe of mine */

function RecipePick({ ctx, mine, picked, onPick, onWrite, onEdit, onOwned }: {
  ctx: Ctx; mine: Mine[] | null; picked: Mine | null; onPick: (id: number | null) => void;
  onWrite: () => void; onEdit: (id: number) => void; onOwned: () => void;
}) {
  const tax = useTaxonomy();
  const [q, setQ] = useState("");
  const [preview, setPreview] = useState<RecipePayload | null>(null);
  const [own, setOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPreview(null); setOwn(false);
    if (picked) supabase.rpc("get_recipe_for_edit", { p_id: picked.id }).then(({ data }) => setPreview(data as RecipePayload));
  }, [picked?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = (mine ?? []).filter((r) => !q.trim() || r.title.toLowerCase().includes(q.trim().toLowerCase()));
  async function markOwn() {
    if (!picked) return;
    setBusy(true);
    const { error } = await supabase.rpc("set_my_recipe_source", {
      p_recipe: picked.id, p_own: true, p_source: { url: picked.source_url, name: picked.source_name, author: picked.source_author },
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Marked as your own recipe"); onOwned();
  }

  return (
    <div className="share-pick">
      <div className="row gap wrap">
        <input type="search" className="grow" aria-label="Find one of your recipes" placeholder={`Find one of your ${mine?.length ?? ""} recipes`} value={q} onChange={(e) => setQ(e.target.value)} />
        <button type="button" onClick={onWrite}>Write a new recipe</button>
      </div>
      {mine && mine.length === 0 && <p className="hint">You haven't added any recipes yet. Write one here, or import one in Recipes, then My recipes.</p>}
      <ul className="pick-list" role="listbox" aria-label="Your recipes">
        {rows.map((r) => (
          <li key={r.id}>
            <button type="button" role="option" aria-selected={picked?.id === r.id} className={`pick-row ${picked?.id === r.id ? "on" : ""}`} onClick={() => onPick(picked?.id === r.id ? null : r.id)}>
              <span className="grow"><b>{r.title}</b>
                <small className="muted">{MEAL_LABEL[r.meal_type]} · {r.overnight ? "overnight" : fmtMinutes(r.total_minutes)}{r.imported ? ` · imported from ${r.source_name || "another source"}` : r.source === "ai" ? " · from the AI chef" : ""}</small>
              </span>
              {r.imported && <span className="pill">Stays private</span>}
            </button>
          </li>
        ))}
      </ul>
      {picked?.imported && (
        <div className="detail">
          <p>Imported recipes stay in your household because they're usually someone else's work. You can still share it under <b>What I cooked</b> or <b>My meal plan</b>, where it shows by name with credit to {picked.source_name || "its source"}.</p>
          <label className="check-row toggles"><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} /> I wrote this recipe myself, or it's my family's. It isn't copied from someone else's website, book or magazine.</label>
          <button type="button" className="sm" disabled={!own || busy} onClick={markOwn}>{busy ? "Saving…" : "Mark as my own and share it"}</button>
        </div>
      )}
      {picked && !picked.imported && (
        <details className="share-more">
          <summary>Preview what people will see</summary>
          {preview ? <RecipePreview p={preview} tax={tax} /> : <p className="hint">Loading…</p>}
          <button type="button" className="sm" onClick={() => onEdit(picked.id)}>Edit the recipe first</button>
        </details>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- what I cooked */

function CookedPick({ ctx, picked, setPicked, onNames }: {
  ctx: Ctx; picked: Set<number>; setPicked: (s: Set<number>) => void; onNames: (n: string[]) => void;
}) {
  const [days, setDays] = useState(1);
  const [rows, setRows] = useState<{ dish: Dish; why: string }[] | null>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Dish[]>([]);
  const COLS = "id, title, minutes, household_id, source_id, attribution";

  const load = useCallback(async () => {
    const since = startOfDay(); since.setDate(since.getDate() - (days - 1));
    const [c, p] = await Promise.all([
      supabase.from("recipe_hides").select(`recipe_id, cooked_at, recipes(${COLS})`).eq("household_id", ctx.householdId)
        .gte("cooked_at", since.toISOString()).order("cooked_at", { ascending: false }),
      supabase.from("meal_plan").select(`recipe_id, meal_type, recipes(${COLS})`).eq("household_id", ctx.householdId)
        .eq("day", isoDate(new Date())).not("recipe_id", "is", null),
    ]);
    const out = new Map<number, { dish: Dish; why: string }>();
    for (const r of (c.data ?? []) as unknown as Cooked[]) if (r.recipes) out.set(r.recipe_id, { dish: r.recipes, why: `Cooked ${when(r.cooked_at)}` });
    for (const r of (p.data ?? []) as unknown as { recipe_id: number; meal_type: Meal; recipes: Dish | null }[]) {
      if (r.recipes && !out.has(r.recipe_id)) out.set(r.recipe_id, { dish: r.recipes, why: `On today's plan for ${MEAL_LABEL[r.meal_type].toLowerCase()}` });
    }
    const list = [...out.values()];
    setRows(list);
    if (picked.size === 0) setPicked(new Set(list.filter((x) => x.why.startsWith("Cooked")).map((x) => x.dish.id)));
  }, [ctx.householdId, days]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setFound([]); return; }
    const id = window.setTimeout(() => {
      supabase.from("recipes").select(COLS).ilike("title", `%${t}%`).or(`household_id.is.null,household_id.eq.${ctx.householdId}`).limit(8)
        .then(({ data }) => setFound((data ?? []) as Dish[]));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q, ctx.householdId]);

  const all = [...(rows ?? []), ...found.filter((f) => !(rows ?? []).some((r) => r.dish.id === f.id)).map((dish) => ({ dish, why: "Found by name" }))];
  const extra = [...picked].filter((id) => !all.some((r) => r.dish.id === id));
  useEffect(() => { onNames(all.filter((r) => picked.has(r.dish.id)).map((r) => r.dish.title)); }, [picked, rows, found]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="share-pick">
      <div className="row gap wrap">
        <div className="chips" role="group" aria-label="How far back">
          {([[1, "Today"], [3, "Last 3 days"]] as const).map(([d, l]) => (
            <button type="button" key={d} className={days === d ? "chip on" : "chip"} aria-pressed={days === d} onClick={() => setDays(d)}>{l}</button>
          ))}
        </div>
        <input type="search" className="grow" aria-label="Find another dish" placeholder="Add another dish by name" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {rows && rows.length === 0 && found.length === 0 && (
        <p className="hint">Nothing marked as cooked {days === 1 ? "today" : "lately"}. Tap <b>Cooked it</b> on a recipe, plan one for today, or find it by name above.</p>
      )}
      <ul className="pick-list">
        {all.map(({ dish, why }) => (
          <li key={dish.id}>
            <label className={`pick-row ${picked.has(dish.id) ? "on" : ""}`}>
              <input type="checkbox" checked={picked.has(dish.id)} onChange={() => setPicked(toggleIn(picked, dish.id))} />
              <span className="grow"><b>{dish.title}</b>
                <small className="muted">{why}{dish.minutes ? ` · ${fmtMinutes(dish.minutes)}` : ""}{dish.source_id === "imported" ? ` · shown by name, credited to ${dish.attribution || "its source"}` : ""}</small>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {extra.length > 0 && <p className="hint">Plus {extra.length} more you picked earlier.</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- what I bought */

function BoughtPick({ ctx, picked, setPicked }: { ctx: Ctx; picked: Set<string>; setPicked: (s: Set<string>) => void }) {
  const [days, setDays] = useState(1);
  const [rows, setRows] = useState<Bought[] | null>(null);
  useEffect(() => {
    const since = startOfDay(); since.setDate(since.getDate() - (days - 1));
    supabase.from("pantry_items").select("id, quantity, created_at, ingredients(name, category)").eq("household_id", ctx.householdId)
      .gte("created_at", since.toISOString()).order("created_at", { ascending: false })
      .then(({ data }) => {
        const list = (data ?? []) as unknown as Bought[];
        setRows(list);
        setPicked(new Set(list.map((r) => r.id)));
      });
  }, [ctx.householdId, days]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = rows ?? [];
  return (
    <div className="share-pick">
      <div className="row gap wrap">
        <div className="chips" role="group" aria-label="How far back">
          {([[1, "Today"], [3, "Last 3 days"], [7, "This week"]] as const).map(([d, l]) => (
            <button type="button" key={d} className={days === d ? "chip on" : "chip"} aria-pressed={days === d} onClick={() => setDays(d)}>{l}</button>
          ))}
        </div>
        <span className="grow" />
        {all.length > 0 && (
          <button type="button" className="link" onClick={() => setPicked(picked.size === all.length ? new Set() : new Set(all.map((r) => r.id)))}>
            {picked.size === all.length ? "Select none" : "Select all"}
          </button>
        )}
      </div>
      {rows && rows.length === 0 && <p className="hint">Nothing new in your pantry {days === 1 ? "today" : "lately"}. Tick things off your market list, or add them in Pantry, and they'll show up here.</p>}
      <ul className="pick-list cols">
        {all.map((r) => (
          <li key={r.id}>
            <label className={`pick-row ${picked.has(r.id) ? "on" : ""}`}>
              <input type="checkbox" checked={picked.has(r.id)} onChange={() => setPicked(toggleIn(picked, r.id))} />
              <span className="grow cap">{r.ingredients?.name ?? "item"} {r.quantity && <small className="muted">{r.quantity}</small>}</span>
            </label>
          </li>
        ))}
      </ul>
      {all.length > 0 && <p className="hint">{picked.size} of {all.length} picked. Shares names and amounts only, never who added them or when things expire.</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- my meal plan */

function PlanPick({ ctx, picked, setPicked, onRange }: {
  ctx: Ctx; picked: Set<string>; setPicked: (s: Set<string>) => void; onRange: (r: [Date, Date]) => void;
}) {
  const [start, setStart] = useState(() => startOfDay());
  const [rows, setRows] = useState<PlanRow[] | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return isoDate(d); });

  useEffect(() => {
    const end = new Date(start); end.setDate(end.getDate() + 6);
    onRange([start, end]);
    supabase.from("meal_plan").select("id, day, meal_type, recipe_id, out_kind, recipes(title, source_id, attribution)")
      .eq("household_id", ctx.householdId).gte("day", isoDate(start)).lte("day", isoDate(end))
      .then(({ data }) => {
        const list = ((data ?? []) as unknown as PlanRow[])
          .sort((a, b) => a.day.localeCompare(b.day) || MEALS.indexOf(a.meal_type) - MEALS.indexOf(b.meal_type));
        setRows(list);
        setPicked(new Set(list.map((r) => r.id)));
      });
  }, [ctx.householdId, start.getTime()]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = rows ?? [];
  const shift = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); setStart(d); };
  const dayIds = (day: string) => all.filter((r) => r.day === day).map((r) => r.id);
  function toggleDay(day: string) {
    const ids = dayIds(day);
    const on = ids.every((id) => picked.has(id));
    const n = new Set(picked);
    ids.forEach((id) => (on ? n.delete(id) : n.add(id)));
    setPicked(n);
  }
  const pickedDays = days.filter((d) => dayIds(d).some((id) => picked.has(id))).length;

  return (
    <div className="share-pick">
      <div className="row gap wrap">
        <button type="button" className="sm ghost" onClick={() => shift(-7)} aria-label="Previous week">Earlier</button>
        <b className="grow center">{dayLabel(days[0])} to {dayLabel(days[6])}</b>
        <button type="button" className="sm ghost" onClick={() => shift(7)} aria-label="Next week">Later</button>
      </div>
      {all.length > 0 && (
        <div className="chips">
          <button type="button" className={picked.size === all.length ? "chip on" : "chip"} onClick={() => setPicked(new Set(all.map((r) => r.id)))}>Whole week</button>
          <button type="button" className={picked.size === 0 ? "chip on" : "chip"} onClick={() => setPicked(new Set())}>Pick days</button>
        </div>
      )}
      {rows && rows.length === 0 && <p className="hint">Nothing planned for these days. Add recipes to your Meal plan, then come back to share it.</p>}
      <div className="plan-pick">
        {days.map((day) => {
          const list = all.filter((r) => r.day === day);
          if (!list.length) return null;
          const ids = list.map((r) => r.id);
          const on = ids.every((id) => picked.has(id));
          const some = !on && ids.some((id) => picked.has(id));
          return (
            <div key={day} className={`plan-pick-day ${on || some ? "on" : ""}`}>
              <label className="check-row toggles">
                <input type="checkbox" checked={on} ref={(el) => { if (el) el.indeterminate = some; }} onChange={() => toggleDay(day)} />
                <b>{dayLabel(day)}</b>
              </label>
              <ul>
                {list.map((r) => (
                  <li key={r.id}>
                    <label className="check-row toggles">
                      <input type="checkbox" checked={picked.has(r.id)} onChange={() => setPicked(toggleIn(picked, r.id))} />
                      <span><small className="muted">{MEAL_LABEL[r.meal_type]}</small> {r.out_kind ? PLAN_OUT_LABEL[r.out_kind] : r.recipes?.title}
                        {r.recipes?.source_id === "imported" && <small className="muted"> (from {r.recipes.attribution || "another source"})</small>}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {all.length > 0 && <p className="hint">{picked.size} {picked.size === 1 ? "meal" : "meals"} on {pickedDays} {pickedDays === 1 ? "day" : "days"} picked. Only scheduled meals are shared, not your To schedule tray.</p>}
    </div>
  );
}
