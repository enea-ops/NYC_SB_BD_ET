import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { PageHead } from "./Figure";
import { supabase, errMsg, isoDate, MEALS, MEAL_LABEL, AUDIENCE_LABEL, type Audience, type Meal } from "../supabase";

interface Entry { id: string; day: string; meal_type: Meal; audience: Audience; recipe_id: number; recipes: { title: string; emoji: string } }

export default function MealPlan({ ctx }: { ctx: Ctx }) {
  const [start, setStart] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [entries, setEntries] = useState<Entry[]>([]);
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(start); d.setDate(d.getDate() + i); return d; });
  const from = isoDate(days[0]), to = isoDate(days[6]);

  useEffect(() => {
    supabase.from("meal_plan").select("id, day, meal_type, audience, recipe_id, recipes(title, emoji)")
      .eq("household_id", ctx.householdId).gte("day", from).lte("day", to)
      .then(({ data }) => setEntries((data ?? []) as unknown as Entry[]));
  }, [ctx.householdId, ctx.version, from, to]);

  async function remove(id: string) { await supabase.from("meal_plan").delete().eq("id", id); ctx.refresh(); }

  async function shopForWeek() {
    let n = 0;
    for (const id of new Set(entries.map((e) => e.recipe_id))) {
      const { data, error } = await supabase.rpc("add_missing_to_list", { p_household: ctx.householdId, p_recipe: id });
      if (error) return ctx.toast(errMsg(error));
      n += (data as number) ?? 0;
    }
    ctx.toast(`Added ${n} item(s) to your market list for this week`); ctx.refresh();
  }

  const shift = (n: number) => { const d = new Date(start); d.setDate(d.getDate() + n); setStart(d); };

  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const todayKey = isoDate(new Date());

  return (
    <section>
      <PageHead title="Meal plan" lede="A week of meals for everyone at the table, adults to infants." figure="Lockers" label="A bank of lockers; the one under the pointer opens" tint="fri">
        <div className="summary">
          <div className="figure"><b>{entries.length}</b><span>meals planned this week</span></div>
          <div className="figure signal"><b>{7 - new Set(entries.map((e) => e.day)).size}</b><span>days still open</span></div>
        </div>
      </PageHead>
      <div className="toolbar">
        <button type="button" className="ghost" onClick={() => shift(-7)}>Previous week</button>
        <b className="range">{fmt(days[0])} to {fmt(days[6])}</b>
        <button type="button" className="ghost" onClick={() => shift(7)}>Next week</button>
        <span className="grow" />
        <button type="button" className="primary" onClick={shopForWeek} disabled={!entries.length}>Shop for this week</button>
      </div>
      <p className="hint">Add meals from the Recipes tab or the AI chef with “Plan”. Each meal can be for adults, kids, toddlers or infants.</p>
      <div className="week">
        {days.map((d) => {
          const key = isoDate(d);
          return (
            <div key={key} className={`day d${d.getDay()}${key === todayKey ? " today" : ""}`}>
              <h2>{d.toLocaleDateString(undefined, { weekday: "short" })}<small>{fmt(d)}</small></h2>
              {MEALS.map((m) => {
                const list = entries.filter((e) => e.day === key && e.meal_type === m);
                return (
                  <div key={m} className="slot">
                    <div className="slot-label">{MEAL_LABEL[m]}</div>
                    {list.length === 0 && <div className="slot-empty">Nothing planned</div>}
                    {list.map((e) => (
                      <div key={e.id} className="planned">
                        <span>{e.recipes.emoji} {e.recipes.title}</span>
                        <div className="planned-foot">
                          <small>{AUDIENCE_LABEL[e.audience]}</small>
                          <button type="button" className="ghost sm" onClick={() => remove(e.id)} aria-label={`Remove ${e.recipes.title}`}>Remove</button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      {!entries.length && <p className="empty">Nothing planned yet. <button type="button" className="link" onClick={() => ctx.go("recipes")}>Browse recipes</button></p>}
    </section>
  );
}
