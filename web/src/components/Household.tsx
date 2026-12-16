import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { PageHead } from "./Figure";
import { Diners } from "./CookingSettings";

export default function Household({ ctx, onJoined, onAccount }: { ctx: Ctx; onJoined: () => void; onAccount: () => void }) {
  const [house, setHouse] = useState<{ name: string; invite_code: string } | null>(null);
  const [members, setMembers] = useState<{ display_name: string | null; user_id: string }[]>([]);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [me, setMe] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("households").select("name, invite_code").eq("id", ctx.householdId).single()
      .then(({ data }) => { setHouse(data); setName(data?.name ?? ""); });
    supabase.from("household_members").select("display_name, user_id").eq("household_id", ctx.householdId)
      .then(({ data }) => setMembers(data ?? []));
    supabase.auth.getUser().then(({ data }) => setMe(data.user?.email ?? null));
  }, [ctx.householdId, ctx.version]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("join_household", { p_code: code });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Joined. Your lists are now shared"); setCode(""); onJoined(); ctx.refresh();
  }

  async function rename() {
    await supabase.from("households").update({ name }).eq("id", ctx.householdId);
    ctx.toast("Saved"); ctx.refresh();
  }

  return (
    <section>
      <PageHead title={house?.name || "Household"} lede="Everyone here sees the same pantry, market list and meal plan, updated live" figure="household" tint="sun">
        <div className="summary">
          <div className="figure"><b>{members.length}</b><span>{members.length === 1 ? "member" : "members"}</span></div>
        </div>
      </PageHead>
      <div className="two-col">
      <div className="panel">
        <h2>Your household</h2>
        <div className="row gap"><input aria-label="Household name" className="grow" value={name} onChange={(e) => setName(e.target.value)} /><button type="button" onClick={rename}>Rename</button></div>
        <h3>Invite code</h3>
        <div className="ticket"><span className="ticket-stub">Code</span><span className="code">{house?.invite_code}</span></div>
        <p className="muted small">Share this code with your partner or roommates. Everyone sees the same pantry, market list and meal plan, updated live.</p>
        <h3>Members</h3>
        <ul className="members">{members.map((m) => <li key={m.user_id}>{m.display_name ?? "member"}</li>)}</ul>
      </div>
      <div className="panel">
        <h2>Join a household</h2>
        <form className="row gap" onSubmit={join}>
          <input aria-label="Invite code" className="grow mono" placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button type="submit" className="primary">Join</button>
        </form>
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
