import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { TIER_INFO, type Skill } from "../cooking";
import { useTaxonomy } from "../library";
import { NeedsPicker, needsText } from "./Needs";
import { SkillPicker, Stepper, StaplesPicker } from "./Onboarding";

interface Diner { id: string; name: string; avoid_allergens: string[]; diets: string[] }

/** Your cooking level, table size and needs. Lives on the profile page (the avatar next to the bell). */
export default function CookingSettings({ ctx, onSetup }: { ctx: Ctx; onSetup: () => void }) {
  const c = ctx.cooking;
  const tax = useTaxonomy();
  const [staples, setStaples] = useState(false);
  const save = async (p: Parameters<Ctx["saveCooking"]>[0]) => {
    const error = await ctx.saveCooking(p);
    if (error) ctx.toast(errMsg(error));
  };
  const info = TIER_INFO[c.skill_level];

  return (
    <>
      <div className="panel">
        <h2>Your cooking</h2>
        <p className="muted small">Only you can see this.</p>
        <h3>Level: {info.label}</h3>
        <SkillPicker value={c.skill_level} onChange={(s: Skill) => save({ skill_level: s })} />
        <ul className="small tier-skills">{info.skills.map((s) => <li key={s}>{s}</li>)}</ul>
        <label className="check-row plain"><input type="checkbox" checked={c.show_tips} onChange={(e) => save({ show_tips: e.target.checked })} /> Show tips from the next levels up while I cook</label>
        <h3>People you usually cook for</h3>
        <Stepper value={c.servings} min={1} max={24} label="people" onChange={(n) => save({ servings: n })} />
        <h3>Your allergies and diet</h3>
        <NeedsPicker allergens={c.avoid_allergens} diets={c.diets} onChange={(a, d) => save({ avoid_allergens: a, diets: d })} />
        <label className="check-row plain"><input type="checkbox" checked={c.share_needs} onChange={(e) => save({ share_needs: e.target.checked })} /> Let my household and events I join plan around my needs</label>
        <p className="muted small">They see one combined list for the whole table, never which need is yours.{c.avoid_allergens.length + c.diets.length > 0 ? ` Yours: ${needsText({ allergens: c.avoid_allergens, diets: c.diets }, tax)}.` : ""}</p>
        <hr />
        <div className="row gap wrap">
          <button type="button" className="sm" onClick={() => setStaples(!staples)} aria-expanded={staples}>Stock common staples</button>
          <button type="button" className="sm" onClick={ctx.startTour}>Take the tour</button>
          <button type="button" className="sm ghost" onClick={onSetup}>Run setup again</button>
        </div>
        {staples && <div className="inset"><StaplesPicker ctx={ctx} onDone={() => setStaples(false)} /></div>}
      </div>
    </>
  );
}

/** Household tab: people at your table who have no account. */
export function Diners({ ctx }: { ctx: Ctx }) {
  const tax = useTaxonomy();
  const [list, setList] = useState<Diner[]>([]);
  const [editing, setEditing] = useState<Diner | null>(null);

  const load = () => supabase.from("household_diners").select("id,name,avoid_allergens,diets").eq("household_id", ctx.householdId).order("created_at")
    .then(({ data }) => setList((data ?? []) as Diner[]));
  useEffect(() => { load(); }, [ctx.householdId, ctx.version]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveDiner(d: Diner) {
    if (!d.name.trim()) return ctx.toast("Please add a name");
    const row = { name: d.name.trim(), avoid_allergens: d.avoid_allergens, diets: d.diets };
    const { error } = d.id
      ? await supabase.from("household_diners").update(row).eq("id", d.id)
      : await supabase.from("household_diners").insert({ ...row, household_id: ctx.householdId });
    if (error) return ctx.toast(errMsg(error));
    setEditing(null); load();
  }
  async function remove(id: string) {
    const { error } = await supabase.from("household_diners").delete().eq("id", id);
    if (error) return ctx.toast(errMsg(error));
    setEditing(null); load();
  }

  return (
    <div className="panel">
      <h2>Others at your table</h2>
      <p className="muted small">Kids or anyone else who eats with you but has no account. Only your household can see them. Members with an account set their own needs.</p>
      {list.length === 0 && !editing && <p className="muted small">Nobody added yet.</p>}
      <ul className="members">
        {list.map((d) => (
          <li key={d.id} className="row gap">
            <span className="grow">{d.name}<small className="muted">{(d.avoid_allergens.length + d.diets.length) ? ` · ${needsText({ allergens: d.avoid_allergens, diets: d.diets }, tax)}` : " · no needs"}</small></span>
            <button type="button" className="sm ghost" onClick={() => setEditing(d)}>Edit</button>
          </li>
        ))}
      </ul>
      {editing ? (
        <div className="inset col gap">
          <input aria-label="Name" placeholder="Name" maxLength={40} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
          <NeedsPicker allergens={editing.avoid_allergens} diets={editing.diets} onChange={(a, d) => setEditing({ ...editing, avoid_allergens: a, diets: d })} />
          <div className="row gap">
            <button type="button" className="sm primary" onClick={() => saveDiner(editing)}>Save</button>
            <button type="button" className="sm ghost" onClick={() => setEditing(null)}>Cancel</button>
            {editing.id && <button type="button" className="sm ghost" onClick={() => remove(editing.id)}>Remove</button>}
          </div>
        </div>
      ) : (
        <button type="button" className="sm" onClick={() => setEditing({ id: "", name: "", avoid_allergens: [], diets: [] })}>Add someone</button>
      )}
    </div>
  );
}
