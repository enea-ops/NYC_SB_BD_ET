import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { PageHead } from "./Figure";
import { supabase, errMsg, MEALS, AUDIENCES, MEAL_LABEL, AUDIENCE_LABEL, type Meal, type Audience } from "../supabase";

interface Idea {
  title: string; description: string; meal_type: Meal; audiences: Audience[]; minutes: number; servings: number;
  emoji: string; ingredients: { name: string; quantity: string }[]; steps: string[]; uses_expiring: string[]; why: string;
}

export default function AIChef({ ctx }: { ctx: Ctx }) {
  return (
    <section>
      <PageHead title="AI chef" lede="Looks at your pantry, fresh food first, and your market list, then invents meals that waste nothing" figure="pot" tint="sat">
        <p className="small muted">Runs in a Supabase Edge Function.</p>
      </PageHead>
      <ChefPanel ctx={ctx} focus="any" />
    </section>
  );
}

// The chef on its own page, or inline on the pantry ("cook from what I have") and the market list
// ("plan meals around this shop"). Inline, each idea can add what's missing to the market list.
export type ChefFocus = "any" | "pantry" | "list";
const FOCUS_NOTE: Record<ChefFocus, (people: number) => string> = {
  any: () => "",
  pantry: (n) => `Cook only from what's already in my pantry if you can (at most 2 extra items). Cooking for ${n}.`,
  list: (n) => `Plan meals around what's on my market list plus my pantry, for ${n} people, so this shop covers them. Point out anything still missing.`,
};

export function ChefPanel({ ctx, focus, people }: { ctx: Ctx; focus: ChefFocus; people?: number }) {
  const [meal, setMeal] = useState<Meal>("dinner");
  const [aud, setAud] = useState<Audience>("adults");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [saved, setSaved] = useState<Set<number>>(new Set());
  const [listed, setListed] = useState<Set<number>>(new Set());
  const [have, setHave] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const inline = focus !== "any";
  const n = people ?? ctx.cooking.servings;

  useEffect(() => {
    if (!inline) return;
    Promise.all([
      supabase.from("pantry_items").select("ingredients(name)").eq("household_id", ctx.householdId),
      supabase.from("shopping_items").select("ingredients(name)").eq("household_id", ctx.householdId),
    ]).then(([p, l]) => setHave(new Set([...(p.data ?? []), ...(l.data ?? [])].map((r) => (r.ingredients as unknown as { name: string }).name))));
  }, [ctx.householdId, ctx.version, inline]);

  async function ask() {
    setBusy(true); setIdeas([]); setSaved(new Set()); setListed(new Set()); setError(null);
    try {
      const extra = [FOCUS_NOTE[focus](n), notes].filter(Boolean).join(" ");
      const { data, error } = await supabase.functions.invoke("ai-chef", {
        body: { action: "suggest", household_id: ctx.householdId, meal_type: meal, audience: aud, notes: extra },
      });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      setIdeas(data.recipes);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  async function save(i: number) {
    const { error } = await supabase.rpc("save_recipe", { p_household: ctx.householdId, p_recipe: ideas[i] });
    if (error) return ctx.toast(errMsg(error));
    setSaved(new Set([...saved, i])); ctx.toast("Saved to your cookbook. Find it in Recipes."); ctx.refresh();
  }

  const missing = (r: Idea) => r.ingredients.filter((x) => !have.has(x.name.toLowerCase()) && !/^(water|salt|black pepper|pepper)$/.test(x.name.toLowerCase()));

  async function addMissing(i: number) {
    const r = ideas[i];
    for (const x of missing(r)) {
      const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: x.name, p_quantity: x.quantity || null, p_for_recipe: r.title, p_aisle: null });
      if (error) { ctx.toast(errMsg(error)); return; }
    }
    setListed(new Set([...listed, i])); ctx.toast(`Added what ${r.title} needs to your market list`); ctx.refresh();
  }

  return (
    <div className={inline ? "chef-inline" : ""}>
      <div className={inline ? "col gap" : "tray chef"}>
        <h2>{focus === "pantry" ? "Cook from what you have" : focus === "list" ? "Meals for this shop" : "What are you cooking?"}</h2>
        {inline && <p className="hint">{focus === "pantry" ? "The AI chef looks at your pantry, fresh food first, and suggests meals that need little or nothing extra." : `The AI chef plans meals for ${n} around your list and pantry, and can add anything missing.`}</p>}
        <div className="chips" role="group" aria-label="Meal">{MEALS.map((m) => <button type="button" key={m} className={meal === m ? "chip on" : "chip"} aria-pressed={meal === m} onClick={() => setMeal(m)}>{MEAL_LABEL[m]}</button>)}</div>
        <div className="chips" role="group" aria-label="Who it is for">{AUDIENCES.map((a) => <button type="button" key={a} className={aud === a ? "chip on" : "chip"} aria-pressed={aud === a} onClick={() => setAud(a)}>{AUDIENCE_LABEL[a]}</button>)}</div>
        <input aria-label="Anything else?" placeholder="Anything else? e.g. vegetarian, under 20 minutes, no dairy" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <button type="button" className="primary" onClick={ask} disabled={busy}>{busy ? "Cooking up ideas… (about 20 seconds)" : "Suggest meals"}</button>
        {error && <p className="note error" role="alert">{error}</p>}
      </div>
      <div className="recipes">
        {ideas.map((r, i) => {
          const need = inline ? missing(r) : [];
          return (
            <div key={i} className={`recipe meal-${r.meal_type}`}>
              <div className="recipe-head">
                <div className="grow">
                  <h3 className="name">{r.title}</h3>
                  <div className="meta"><span className="cap">{r.meal_type}</span><span className="mono">{r.minutes} min</span><span>serves {r.servings}</span></div>
                </div>
              </div>
              <p className="small">{r.description}</p>
              {r.uses_expiring.length > 0 && <div className="uses"><b>Uses up:</b> {r.uses_expiring.join(", ")}</div>}
              <p className="small muted">{r.why}</p>
              {inline && <p className="small">{need.length ? <><b>Still need:</b> {need.map((x) => x.name).join(", ")}</> : <b>You have everything for this.</b>}</p>}
              <div className="detail">
                <ul>{r.ingredients.map((x) => <li key={x.name}>{x.name} <small className="muted">{x.quantity}</small></li>)}</ul>
                <ol>{r.steps.map((s, j) => <li key={j}>{s}</li>)}</ol>
              </div>
              <div className="row gap">
                <button type="button" className="sm primary" disabled={saved.has(i)} onClick={() => save(i)}>{saved.has(i) ? "Saved" : "Save to cookbook"}</button>
                {inline && need.length > 0 && <button type="button" className="sm" disabled={listed.has(i)} onClick={() => addMissing(i)}>{listed.has(i) ? "On your list" : `Add ${need.length} missing to list`}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
