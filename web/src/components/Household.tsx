import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { PageHead } from "./Figure";
import { Diners } from "./CookingSettings";
import { initials, tintOf } from "./Who";

// What everyone in a household sees and edits together. Each of these is stored per
// household (household_id), so it follows whichever household you've switched to.
const SHARED = [
  ["Pantry", "what's in the kitchen"],
  ["Market list", "including the in-store basket"],
  ["Meal plan", "and the To schedule tray"],
  ["My recipes", "ones you write, save from the AI chef, or import"],
  ["Staples and hidden recipes", ""],
  ["Eating out", "your spots and meals out"],
  ["Family diners", "below"],
] as const;

type Confirm = { kind: "remove"; user: string; name: string } | { kind: "leave" } | null;

export default function Household({ ctx, onAccount }: { ctx: Ctx; onAccount: () => void }) {
  const [house, setHouse] = useState<{ name: string; invite_code: string } | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [newName, setNewName] = useState("");
  const [me, setMe] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from("households").select("name, invite_code").eq("id", ctx.householdId).single()
      .then(({ data }) => { setHouse(data); setName(data?.name ?? ""); });
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.email ?? null));
    setConfirm(null);
  }, [ctx.householdId, ctx.version]);

  const people = ctx.people;
  const mine = people.find((p) => p.is_me);
  const owner = mine?.role === "owner";
  const owners = people.filter((p) => p.role === "owner").length;
  const others = people.length - 1;
  const onlyHouse = ctx.households.length < 2;

  async function run(fn: () => PromiseLike<{ error: unknown }>, ok: string) {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) { ctx.toast(errMsg(error)); return false; }
    ctx.toast(ok); setConfirm(null);
    await ctx.reloadHousehold(); ctx.refresh();
    return true;
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => supabase.rpc("join_household", { p_code: code }), "Joined. You're now looking at that household")) setCode("");
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => supabase.rpc("create_household", { p_name: newName || null }), "New household made. You're the owner")) setNewName("");
  }

  async function rename() {
    const { error } = await supabase.from("households").update({ name }).eq("id", ctx.householdId);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Saved"); await ctx.reloadHousehold(); ctx.refresh();
  }

  const leaveNote = others === 0
    ? "You're the only one here, so leaving deletes this household's pantry, market list, meal plan and recipes."
    : owner && owners === 1
      ? `You're the only owner, so ${people.filter((p) => !p.is_me)[0]?.name ?? "the next member"} becomes the owner. Everything here stays for the others.`
      : "Everything here stays for the others. You can come back with a new invite code.";

  return (
    <section>
      <PageHead title={house?.name || "Household"} lede="Everyone here shares the pantry, market list, meal plan and My recipes, updated live" figure="household" tint="sun">
        <div className="summary">
          <div className="figure"><b>{people.length}</b><span>{people.length === 1 ? "member" : "members"}</span></div>
          {ctx.households.length > 1 && <div className="figure"><b>{ctx.households.length}</b><span>households</span></div>}
        </div>
      </PageHead>
      <div className="two-col">
      <div className="panel">
        <h2>This household</h2>
        <div className="row gap"><input aria-label="Household name" className="grow" value={name} onChange={(e) => setName(e.target.value)} /><button type="button" onClick={rename}>Rename</button></div>

        <h3>Members</h3>
        <ul className="members house-people">
          {people.map((p) => (
            <li key={p.user_id}>
              <span className={`who lg t${tintOf(p.user_id)}`} aria-hidden="true">{initials(p.name)}</span>
              <span className="grow">{p.name}{p.is_me && <span className="muted"> (you)</span>}
                {p.role === "owner" && <span className="role-tag">Owner</span>}</span>
              {owner && !p.is_me && (
                <span className="row gap">
                  {p.role === "member"
                    ? <button type="button" className="ghost sm" disabled={busy} onClick={() => run(() => supabase.rpc("set_member_role", { p_household: ctx.householdId, p_user: p.user_id, p_role: "owner" }), `${p.name} is now an owner`)}>Make owner</button>
                    : <button type="button" className="ghost sm" disabled={busy} onClick={() => run(() => supabase.rpc("set_member_role", { p_household: ctx.householdId, p_user: p.user_id, p_role: "member" }), `${p.name} is now a member`)}>Make member</button>}
                  <button type="button" className="ghost sm danger" disabled={busy} onClick={() => setConfirm({ kind: "remove", user: p.user_id, name: p.name })}>Remove</button>
                </span>
              )}
            </li>
          ))}
        </ul>
        {confirm?.kind === "remove" && (
          <div className="confirm" role="alertdialog" aria-label={`Remove ${confirm.name}`}>
            <p><b>Remove {confirm.name}?</b> They stop seeing this household right away. Things they added stay. The invite code changes so the old one stops working.</p>
            <div className="row gap">
              <button type="button" className="danger" disabled={busy} onClick={() => run(() => supabase.rpc("remove_member", { p_household: ctx.householdId, p_user: confirm.user }), `${confirm.name} was removed`)}>Remove</button>
              <button type="button" className="ghost" onClick={() => setConfirm(null)}>Cancel</button>
            </div>
          </div>
        )}
        <p className="muted small">{owner
          ? "Owners can remove people and make others owners. A household always keeps at least one owner."
          : "Owners can remove people. You can leave whenever you like."}</p>

        <h3>Invite code</h3>
        <div className="row gap wrap">
          <div className="ticket"><span className="ticket-stub">Code</span><span className="code">{house?.invite_code}</span></div>
          {owner && <button type="button" className="ghost sm" disabled={busy} onClick={() => run(() => supabase.rpc("new_household_code", { p_household: ctx.householdId }), "New code made. The old one no longer works")}>New code</button>}
        </div>
        <p className="muted small">Share this code with your partner or roommates. Joining doesn't take anyone out of their own household: they can switch between them at the top.</p>

        <h3>What you share here</h3>
        <ul className="shared-list">
          {SHARED.map(([what, note]) => <li key={what}><b>{what}</b>{note && <span className="muted"> {note}</span>}</li>)}
        </ul>
        <p className="muted small">
          {people.length > 1
            ? "Each item shows a small round initial for who added it. Your profile, cooking needs, Community posts and events stay your own."
            : "Once someone joins, each item shows a small round initial for who added it. Your profile, cooking needs, Community posts and events stay your own."}
        </p>

        {!(onlyHouse && others === 0) && (
          confirm?.kind === "leave" ? (
            <div className="confirm" role="alertdialog" aria-label="Leave household">
              <p><b>Leave {house?.name}?</b> {leaveNote}{onlyHouse ? " You'll get a fresh kitchen of your own." : ""}</p>
              <div className="row gap">
                <button type="button" className="danger" disabled={busy} onClick={() => run(() => supabase.rpc("leave_household", { p_household: ctx.householdId }), "You left the household")}>Leave</button>
                <button type="button" className="ghost" onClick={() => setConfirm(null)}>Cancel</button>
              </div>
            </div>
          ) : <button type="button" className="ghost sm danger" onClick={() => setConfirm({ kind: "leave" })}>Leave this household</button>
        )}
      </div>
      <div className="panel">
        <h2>Your households</h2>
        <ul className="members houses">
          {ctx.households.map((h) => (
            <li key={h.id}>
              <span className="grow"><b>{h.name}</b>
                <span className="small muted"> {h.members === 1 ? "just you" : `${h.members} people`}{h.role === "owner" ? ", owner" : ""}</span></span>
              {h.is_current
                ? <span className="small muted">Looking at it</span>
                : <button type="button" className="sm" onClick={() => ctx.switchHousehold(h.id)}>Switch</button>}
            </li>
          ))}
        </ul>
        <h3>Join a household</h3>
        <form className="row gap" onSubmit={join}>
          <input aria-label="Invite code" className="grow mono" placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="primary" disabled={busy || !code.trim()}>Join</button>
        </form>
        <h3>Start another household</h3>
        <form className="row gap" onSubmit={create}>
          <input aria-label="New household name" className="grow" placeholder="Beach house, Mom's place…" maxLength={60} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button type="submit" disabled={busy}>Start</button>
        </form>
        <p className="muted small">Up to 8. Each one has its own pantry, list, plan and recipes. Switch with the household name at the top.</p>
        <hr />
        {me && <p className="muted small">Signed in as {me}</p>}
        <p className="muted small">Your own cooking level, allergies, public profile, email and password are on your profile, the round button next to the bell.</p>
        <div className="row gap wrap">
          <button type="button" className="sm" onClick={onAccount}>Edit your profile</button>
          <button type="button" className="sm ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </div>
      </div>
      <div className="two-col">
        <Diners ctx={ctx} />
      </div>
    </section>
  );
}
