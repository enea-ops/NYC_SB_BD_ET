import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { ago, emailInvites } from "../social";
import { track } from "../analytics";
import { LinkRow, usePublicLink } from "./ShareLink";

// Who can join an event from its public page, and the host's list of people who asked.
export type Access = "open" | "approval" | "invite";
export interface AccessSettings { access: Access; capacity: number | null; join_question: string | null; show_going: boolean }
export interface JoinRequest {
  id: string; status: "requested" | "waitlist" | "approved" | "declined"; handle: string | null; name: string;
  email: string | null; answer: string | null; invite_id: string | null; created_at: string;
}

export const ACCESS: { id: Access; label: string; short: string; text: string }[] = [
  { id: "open", label: "Fully open", short: "Fully open", text: "Anyone with the link can say they're coming and is on the guest list right away. They see your details too, so leave out a door code." },
  { id: "approval", label: "You approve people", short: "You approve people", text: "Anyone with the link can ask to join. They see your details only after you let them in." },
  { id: "invite", label: "Invite only", short: "Invite only", text: "Only people you invite can come. Nobody can join from a link." },
];

const clampLimit = (s: string) => (s.trim() === "" ? null : Math.min(500, Math.max(1, Math.round(Number(s)) || 1)));

// The form fields, shared by "Plan an event" and the event page.
export function AccessFields({ value, onChange }: { value: AccessSettings; onChange: (v: AccessSettings) => void }) {
  const set = (p: Partial<AccessSettings>) => onChange({ ...value, ...p });
  return (
    <div className="col gap access-fields">
      <fieldset className="access-choices">
        <legend className="field-label">Who can join?</legend>
        {ACCESS.map((a) => (
          <label key={a.id} className={`access-choice ${value.access === a.id ? "on" : ""}`}>
            <input type="radio" name="event-access" checked={value.access === a.id} onChange={() => set({ access: a.id })} />
            <span><b>{a.label}</b><small>{a.text}</small></span>
          </label>
        ))}
      </fieldset>
      {value.access !== "invite" && (
        <>
          <div className="access-extras">
            <label className="field">Guest limit (optional)
              <input type="number" inputMode="numeric" min={1} max={500} placeholder="No limit" value={value.capacity ?? ""} onChange={(e) => set({ capacity: clampLimit(e.target.value) })} />
            </label>
            <label className="field">Ask guests a question (optional)
              <input maxLength={140} placeholder="Any allergies?" value={value.join_question ?? ""} onChange={(e) => set({ join_question: e.target.value })} />
            </label>
          </div>
          <p className="hint">When the limit is reached, new people go on a waitlist and you decide who gets a spot. People you invite yourself always get in.</p>
          <label className="check-row plain"><input type="checkbox" checked={value.show_going} onChange={(e) => set({ show_going: e.target.checked })} /> <span>Show how many people are coming on the public page</span></label>
        </>
      )}
    </div>
  );
}

// Host only, on the event page: the public page, who can join from it, and its link.
export function EventAccess({ ctx, ev, going, reload }: {
  ctx: Ctx; ev: AccessSettings & { id: string; title: string }; going: number; reload: () => void;
}) {
  const { link, busy, check, make, stop, share } = usePublicLink(ctx, { kind: "event", eventId: ev.id, title: ev.title });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<AccessSettings>(ev);
  const [saving, setSaving] = useState(false);
  useEffect(() => { check(); }, [ev.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // An event that never had a page starts on "You approve people": the safe way to open it up.
  function edit() {
    setDraft({ access: !link && ev.access === "invite" ? "approval" : ev.access, capacity: ev.capacity, join_question: ev.join_question, show_going: ev.show_going });
    setEditing(true);
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { error } = await supabase.rpc("set_event_access", {
      p_event: ev.id, p_access: draft.access, p_capacity: draft.capacity, p_question: draft.join_question, p_show_going: draft.show_going,
    });
    setSaving(false);
    if (error) return ctx.toast(errMsg(error));
    track("event_access_set", { access: draft.access, limit: draft.capacity != null, question: !!draft.join_question?.trim() });
    setEditing(false); reload();
    if (!link) await make(); else ctx.toast("Saved");
  }

  const now = ACCESS.find((a) => a.id === ev.access)!;
  return (
    <section className="panel event-access" aria-label="Public page">
      <div className="panel-head">
        <h2>Public page</h2>
        {link && <small>{now.short}{ev.capacity ? ` · ${going} of ${ev.capacity} spots taken` : ""}</small>}
      </div>
      {link === undefined ? <p className="muted small">Checking…</p> : editing ? (
        <form className="col gap" onSubmit={save}>
          <AccessFields value={draft} onChange={setDraft} />
          <div className="row gap wrap">
            <button type="submit" className="primary" disabled={saving || busy}>{saving || busy ? "Saving…" : link ? "Save" : "Make the page"}</button>
            <button type="button" className="ghost" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : link ? (
        <div className="col gap">
          <p className="small">{ev.access === "invite"
            ? "Anyone with this link can see the name, time, neighborhood and open spots, but only people you invite can come."
            : now.text}</p>
          <LinkRow link={link} onShare={() => share(link.token)} onStop={stop} />
          <div className="row gap wrap">
            <button type="button" className="sm" onClick={edit}>Change who can join</button>
            <span className="hint mono">Opened {link.opens} {link.opens === 1 ? "time" : "times"} · {link.saves} signed up</span>
          </div>
        </div>
      ) : (
        <div className="col gap">
          <p className="small">Only people you invite can see this event. Make a page to share it with one link: let anyone in, or approve each person first.</p>
          <div><button type="button" className="sm" onClick={edit}>Make a public page</button></div>
        </div>
      )}
    </section>
  );
}

// Host only: people who asked to join, the waitlist, and people turned away.
export function JoinRequests({ ctx, ev, going, reload }: {
  ctx: Ctx; ev: { id: string; capacity: number | null; join_question: string | null; requests?: JoinRequest[] }; going: number; reload: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const all = ev.requests ?? [];
  const asked = all.filter((r) => r.status === "requested");
  const waiting = all.filter((r) => r.status === "waitlist");
  const declined = all.filter((r) => r.status === "declined");
  if (!asked.length && !waiting.length && !declined.length) return null;

  async function answer(list: JoinRequest[], yes: boolean) {
    setBusy(true);
    const { data, error } = await supabase.rpc("answer_join_requests", { p_requests: list.map((r) => r.id), p_approve: yes });
    if (error) { setBusy(false); return ctx.toast(errMsg(error)); }
    track("event_requests_answered", { yes, count: list.length });
    const who = list.length === 1 ? list[0].name : `${list.length} people`;
    if (!yes) ctx.toast(`Declined ${who}. You can still let them in later`);
    else {
      const ids = (data ?? []) as string[];
      const mail = await emailInvites(ids);
      ctx.toast(!ids.length || mail.emailed === ids.length ? `${who} ${list.length === 1 ? "is" : "are"} in`
        : `${who} ${list.length === 1 ? "is" : "are"} in. The email wasn't sent, but the page they have now shows it`);
    }
    setBusy(false); reload();
  }
  const row = (r: JoinRequest) => (
    <li key={r.id} className="join-request">
      <span className="grow">
        <b>{r.name}</b> <span className="muted">{r.handle ? `@${r.handle}` : r.email}</span>
        {r.answer && <span className="join-answer">{ev.join_question ? <span className="muted">{ev.join_question} </span> : null}{r.answer}</span>}
        <span className="small muted block">{r.status === "declined" ? "Declined" : `Asked ${ago(r.created_at)}${ago(r.created_at) === "just now" ? "" : " ago"}`}</span>
      </span>
      <span className="actions">
        <button type="button" className={r.status === "declined" ? "sm ghost" : "sm primary"} disabled={busy} onClick={() => answer([r], true)}>{r.status === "declined" ? "Let in" : "Approve"}</button>
        {r.status !== "declined" && <button type="button" className="sm ghost" disabled={busy} onClick={() => answer([r], false)}>Decline</button>}
      </span>
    </li>
  );
  const turnedAway = declined.length > 0 && (
    <details className="join-declined"><summary>Declined or removed ({declined.length})</summary><ul className="people">{declined.map(row)}</ul></details>
  );
  if (!asked.length && !waiting.length) return turnedAway;
  const left = ev.capacity == null ? null : ev.capacity - going;
  return (
    <section className="panel" aria-label="People who asked to join">
      <div className="panel-head">
        <h2>{asked.length ? "Asked to join" : "Waitlist"}</h2>
        {left != null && <small>{left > 0 ? `${left} ${left === 1 ? "spot" : "spots"} left` : "Full. Approving goes past your limit"}</small>}
      </div>
      {asked.length > 0 && <ul className="people">{asked.map(row)}</ul>}
      {asked.length > 1 && <div><button type="button" className="sm" disabled={busy} onClick={() => answer(asked, true)}>Approve all {asked.length}</button></div>}
      {waiting.length > 0 && <>{asked.length > 0 && <h3>Waitlist</h3>}<ul className="people">{waiting.map(row)}</ul></>}
      {turnedAway}
    </section>
  );
}
