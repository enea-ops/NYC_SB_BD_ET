import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { useSeasonal, seasonState, monthNow, monthName, seasonOf, SEASON_LABEL, REGION_NOTE, STATE_HINT, type InSeason, type SeasonState } from "../seasonal";

// "In season in <month>": the produce at its best around New York City right now, grouped by where it comes from.
// Tapping an item adds it to the market list; the button shows recipes for the season.
const GROUPS: [string, SeasonState[]][] = [
  ["At its best now", ["peak"]],
  ["Also local now", ["local"]],
  ["Local, from storage", ["stored"]],
  ["Shipped in, at its best", ["shipped"]],
];

export default function InSeasonNow({ ctx, onSeason, seasonOn }: { ctx: Ctx; onSeason: () => void; seasonOn: boolean }) {
  const seasonal = useSeasonal();
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const month = monthNow();
  if (!seasonal.size) return null;

  const now = [...seasonal.values()].filter((p) => !p.basic && seasonState(p, month));
  const byState = (states: SeasonState[]) =>
    now.filter((p) => states.includes(seasonState(p, month)!)).sort((a, b) => a.name.localeCompare(b.name));
  const peak = byState(["peak"]);
  const preview = [...peak, ...byState(["local"]), ...byState(["shipped"]), ...byState(["stored"])].slice(0, 5).map((p) => p.name).join(", ");

  async function add(p: InSeason) {
    const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: p.name, p_quantity: null, p_for_recipe: null, p_aisle: null });
    if (error) return ctx.toast(errMsg(error));
    setAdded((a) => [...a, p.name]);
    ctx.toast(`Added ${p.name} to your market list`); ctx.refresh();
  }

  return (
    <div className="panel in-season">
      <div className="row gap wrap in-season-head">
        <div className="grow">
          <h2>In season in {monthName(month)}</h2>
          <small className="muted">{preview}{now.length > 5 ? ` and ${now.length - 5} more` : ""}</small>
        </div>
        <button type="button" className={seasonOn ? "chip on" : "chip"} aria-pressed={seasonOn} onClick={onSeason}>{SEASON_LABEL[seasonOf(month)]} recipes</button>
        <button type="button" className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide list" : "What's in season"}</button>
      </div>
      {open && (
        <>
          {GROUPS.map(([title, states]) => {
            const items = byState(states);
            if (!items.length) return null;
            return (
              <div key={title} className="in-season-group">
                <div className="filter-label" title={STATE_HINT[states[0]]}>{title}</div>
                <div className="chips">
                  {items.map((p) => {
                    const done = added.includes(p.name);
                    return (
                      <button type="button" key={p.name} className={done ? "chip on" : "chip"} disabled={done}
                        title={p.note ?? `Add ${p.name} to your market list`} onClick={() => add(p)}>
                        {p.name}{done ? " (on list)" : ""}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          <p className="note">Tap an item to add it to your market list. {REGION_NOTE}</p>
        </>
      )}
    </div>
  );
}
