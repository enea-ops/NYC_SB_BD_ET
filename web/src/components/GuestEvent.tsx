import { useCallback, useEffect, useState } from "react";
import { supabase, errMsg } from "../supabase";
import { icsFor, inviteLink } from "../social";
import { forgetJoined } from "./PublicPage";
import { RSVP_LABEL } from "./Events";
import { COURSES, KINDS, kindOf, groupSpots, type Kind } from "./Board";

// The page behind an emailed invite link (…/?invite=<token>). Works without an account: see the
// event, answer, and sign up for dishes by name. Joining the app moves all of it into the account.
interface GuestDish { id: string; kind: Kind; label: string; course: string; recipe_title: string | null; note: string | null; taken: boolean; by: string | null; mine: boolean; assigned?: boolean }
interface GuestView {
  id: string; kind: "potluck" | "party"; title: string; starts_at: string; details: string | null; neighborhood_label: string | null;
  host: { handle: string; display_name: string | null }; is_past: boolean; going: number;
  me: { name: string | null; suggested_name: string; rsvp: string; joined: boolean; joined_me: boolean };
  dishes: GuestDish[];
}

// Asked to join from the public page and not in yet
interface Pending {
  status: "requested" | "waitlist" | "approved" | "declined"; name: string; answer: string | null; kind: "potluck" | "party";
  title: string; starts_at: string; neighborhood_label: string | null; host: string; is_past: boolean;
}

const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function GuestEvent({ token, signedIn, onJoin, onAccept }: {
  token: string; signedIn: boolean; onJoin: (title: string) => void; onAccept: () => void;
}) {
  const [ev, setEv] = useState<GuestView | null | undefined>(undefined);
  const [pending, setPending] = useState<Pending | null>(null);
  const [name, setName] = useState("");
  const [takenBack, setTakenBack] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [course, setCourse] = useState("side");
  const [kind, setKind] = useState<Kind>("dish");

  const say = (m: string) => { setToast(m); window.setTimeout(() => setToast(null), 3500); };
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("guest_event", { p_token: token });
    if (error) { setEv(null); return; }
    const v = data as GuestView | null;
    // Not a guest (yet): this may be the link of someone who asked to join
    const { data: p } = v ? { data: null } : await supabase.rpc("join_request_status", { p_token: token });
    setPending(p as Pending | null);
    setEv(v);
    if (v) setName((n) => n || v.me.name || "");
  }, [token]);
  useEffect(() => { load(); }, [load]);

  // Waiting for the host: look again now and then, and when they come back to the page.
  const waiting = pending?.status === "requested" || pending?.status === "waitlist";
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => { if (!document.hidden) load(); }, 30000);
    const back = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", back);
    return () => { window.clearInterval(t); document.removeEventListener("visibilitychange", back); };
  }, [waiting, load]);
  async function copyLink() {
    try { await navigator.clipboard.writeText(inviteLink(token)); say("Copied your link. Keep it somewhere safe"); }
    catch { say("Couldn't copy. The link is in your browser's address bar"); }
  }

  if (ev === undefined) return <Shell><p className="muted">Loading your invite…</p></Shell>;
  if (ev === null && pending) {
    const p = pending;
    const [title, text] = p.is_past ? ["This event is over", "Thanks for your interest. Maybe next time."]
      : p.status === "requested" ? ["You asked to join", `${p.host} hasn't answered yet. This page changes as soon as they do, so keep the link.`]
      : p.status === "waitlist" ? ["You're on the waitlist", `It's full right now. If ${p.host} lets you in, this page changes, so keep the link.`]
      : ["Not this time", `${p.host} can't fit you in for this one.`];
    return (
      <Shell tag="">
        <div className="col gap-lg guest-event">
          <header className={`page-head tint-${p.kind === "potluck" ? "wed" : "sun"} event-head`}>
            <div className="page-head-text">
              <p className="pill">{p.kind === "potluck" ? "Potluck" : "Party"}</p>
              <h1>{p.title}</h1>
              <p className="lead">{fmtWhen(p.starts_at)}{p.neighborhood_label ? ` · ${p.neighborhood_label}` : ""}</p>
              <p className="small">Hosted by {p.host}</p>
            </div>
          </header>
          <div className="panel col gap" role="status">
            <h2>{title}</h2>
            <p>{text}</p>
            {waiting && !p.is_past && (
              <>
                <p className="small muted">Asked as {p.name}{p.answer ? `. You answered: ${p.answer}` : ""}</p>
                <div className="actions">
                  <button type="button" className="sm primary" onClick={copyLink}>Copy my link</button>
                  <button type="button" className="sm ghost" onClick={async () => {
                    const { error } = await supabase.rpc("cancel_join_request", { p_token: token });
                    if (error) { say(errMsg(error)); load(); return; }
                    forgetJoined(token);
                    setPending(null); setTakenBack(true);
                  }}>Take back my request</button>
                </div>
              </>
            )}
          </div>
        </div>
        {toast && <div className="toast" role="status">{toast}</div>}
      </Shell>
    );
  }
  if (takenBack) return <Shell tag=""><div className="empty"><p>Done. You're not asking to join anymore.</p><a className="button" href={window.location.pathname}>Go to Tote &amp; Table</a></div></Shell>;
  if (ev === null) return (
    <Shell>
      <div className="empty"><p>This invite link isn't valid anymore. The host may have cancelled the event or removed the invite. Ask them for a new link.</p>
        <a className="button" href={window.location.pathname}>Go to Tote &amp; Table</a></div>
    </Shell>
  );

  const host = ev.host.display_name || "@" + ev.host.handle;
  const locked = ev.me.joined || ev.is_past;
  const who = name.trim() || null;

  async function act(fn: () => PromiseLike<{ error: unknown; data?: unknown }>, ok?: string) {
    const { error } = await fn();
    if (error) { say(errMsg(error)); return false; }
    if (ok) say(ok);
    await load();
    return true;
  }
  const rsvp = (v: string) => {
    if (!who) { say("Add your name first, so the host knows who's answering"); return; }
    act(() => supabase.rpc("guest_rsvp", { p_token: token, p_rsvp: v, p_name: who }),
      v === "going" ? `Great, ${host} knows you're coming` : v === "maybe" ? "Saved as maybe" : `${host} knows you can't make it`);
  };
  async function claim(d: GuestDish) {
    if (!who) { say("Add your name first, so everyone knows who's bringing it"); return; }
    const { data, error } = await supabase.rpc("guest_claim_dish", { p_token: token, p_dish: d.id, p_name: who });
    if (error) return say(errMsg(error));
    say(data ? `You've got it: ${d.label}` : "Someone just took that one");
    load();
  }
  async function addDish(e: React.FormEvent) {
    e.preventDefault();
    if (!who) return say("Add your name first, so everyone knows who's on it");
    if (!label.trim()) return say("Name it first");
    if (await act(() => supabase.rpc("guest_add_dish", { p_token: token, p_label: label.trim(), p_course: kind === "dish" ? course : "supplies", p_name: who, p_kind: kind }), `You've got it: ${label.trim()}`)) setLabel("");
  }

  const open = ev.dishes.filter((d) => !d.taken).length;
  const mine = ev.dishes.filter((d) => d.mine);
  return (
    <Shell>
      <div className="col gap-lg guest-event">
        <header className={`page-head tint-${ev.kind === "potluck" ? "wed" : "sun"} event-head`}>
          <div className="page-head-text">
            <p className="pill">{ev.kind === "potluck" ? "Potluck" : "Party"}</p>
            <h1>{ev.title}</h1>
            <p className="lead">{fmtWhen(ev.starts_at)}{ev.neighborhood_label ? ` · ${ev.neighborhood_label}` : ""}</p>
            <p className="small">Hosted by {host} · {ev.going} going</p>
            <div className="actions"><button type="button" className="sm" onClick={() => icsFor({ ...ev })}>Add to my calendar</button></div>
          </div>
        </header>

        {ev.me.joined ? (
          <div className="panel">
            <h2>{ev.me.joined_me ? "You're on the guest list in the app" : "This invite is linked to an account"}</h2>
            <p className="muted small">{ev.me.joined_me ? "Your answer and dishes moved to your account." : "Sign in with that account to see the event, the guest list and the chat."}</p>
            {signedIn && ev.me.joined_me ? <button type="button" className="primary" onClick={onAccept}>Open the event</button>
              : !signedIn && <button type="button" className="primary" onClick={() => onJoin(ev.title)}>Sign in</button>}
          </div>
        ) : ev.is_past ? (
          <div className="panel"><p className="muted">This event is over. Thanks for coming!</p></div>
        ) : (
          <div className="panel rsvp">
            <h2>Are you coming?</h2>
            <label className="field">Your name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={ev.me.suggested_name} autoComplete="name" /></label>
            <div className="chips" role="group" aria-label="RSVP">
              {(["going", "maybe", "declined"] as const).map((v) => <button type="button" key={v} className={ev.me.rsvp === v ? "chip on" : "chip"} aria-pressed={ev.me.rsvp === v} onClick={() => rsvp(v)}>{RSVP_LABEL[v]}</button>)}
            </div>
            <p className="hint">{host} and the other guests see your name and answer. Nobody sees your email address.</p>
          </div>
        )}

        {ev.details && <div className="panel"><h2>Details</h2><p className="pre">{ev.details}</p></div>}

        {(ev.kind === "potluck" || ev.dishes.length > 0) && (
          <div className="panel board-panel">
            <div className="panel-head"><h2>Sign-up board</h2><small>{open} open · {ev.dishes.length - open} taken</small></div>
            <p className="muted small">Pick up anything that's open: food, things to bring, jobs, or other ways to help.</p>
            {mine.length > 0 && (
              <div className="your-part">
                <b>Your part</b>
                <ul>{mine.map((d) => <li key={d.id}>{d.label}{d.assigned && <span className="pill diet">{host} asked you</span>}</li>)}</ul>
              </div>
            )}
            {ev.dishes.length === 0 && <p className="muted small">Nothing on the board yet.</p>}
            <div className="board">
              {KINDS.filter((k) => ev.dishes.some((d) => d.kind === k.id)).map((k) => {
                const list = ev.dishes.filter((d) => d.kind === k.id);
                const groups = k.id === "dish"
                  ? COURSES.map(([c, t]) => ({ title: t, items: list.filter((d) => d.course === c) })).filter((g) => g.items.length)
                  : [{ title: "", items: list }];
                return (
                  <section key={k.id} className={`board-col kind-${k.id}`} aria-label={k.title}>
                    <header><h3>{k.title}</h3><small>{list.filter((d) => !d.taken).length} open</small></header>
                    {groups.map((g) => (
                      <div key={g.title} className="board-group">
                        {g.title && <h4>{g.title}</h4>}
                        {groupSpots(g.items).map((grp) => {
                          const d = grp.first; const openOne = grp.spots.find((s) => !s.taken); const iHave = grp.spots.some((s) => s.mine);
                          return (
                            <div key={grp.key} className={`board-card ${openOne ? "" : "taken"}`}>
                              <div className="board-card-head">
                                <span className="grow">
                                  <b>{d.label}</b>{grp.spots.length > 1 && <span className="muted"> · {grp.spots.length} people</span>}
                                  {d.recipe_title && d.recipe_title !== d.label && <small className="muted">Recipe: {d.recipe_title}</small>}
                                  {d.note && <small>{d.note}</small>}
                                </span>
                                {!locked && openOne && !iHave && <button type="button" className="sm primary" onClick={() => claim(openOne)}>{k.take}</button>}
                              </div>
                              <ul className="slots">
                                {grp.spots.map((s) => (
                                  <li key={s.id} className={s.taken ? "filled" : "open"}>
                                    <span className="grow">{s.mine ? <b>You{s.assigned ? ` (${host} asked you)` : ""}</b> : s.taken ? (s.by ?? "Someone") : <span className="muted">Open</span>}</span>
                                    {!locked && s.mine && <button type="button" className="sm ghost" onClick={() => act(() => supabase.rpc("guest_unclaim_dish", { p_token: token, p_dish: s.id }))}>Drop</button>}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
            {!locked && (
              <form className="col add-spot-form" onSubmit={addDish}>
                <h3>Want to bring or do something else?</h3>
                <div className="seg" role="group" aria-label="What kind">
                  {KINDS.map((k) => <button type="button" key={k.id} className={kind === k.id ? "on" : ""} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.one}</button>)}
                </div>
                <div className="row gap wrap">
                  <input className="grow" aria-label={kindOf(kind).one} placeholder={kindOf(kind).placeholder} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
                  {kind === "dish" && <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>{COURSES.filter(([c]) => c !== "supplies").map(([c, t]) => <option key={c} value={c}>{t}</option>)}</select>}
                  <button type="submit" className="sm">Add</button>
                </div>
              </form>
            )}
          </div>
        )}

        {!ev.me.joined && (
          <div className="panel join-card">
            <h2>Want the chat and the guest list?</h2>
            <p>Join Tote &amp; Table for free. This event, your answer and your spots on the board come with you, and you can put what you're bringing straight on a market list.</p>
            {signedIn
              ? <button type="button" className="primary" onClick={onAccept}>Add to my events</button>
              : <button type="button" className="primary" onClick={() => onJoin(ev.title)}>Create an account</button>}
            <p className="hint">No account needed to come. This link is just for you, so please don't share it. <button type="button" className="link" onClick={copyLink}>Copy my link</button> to find your way back.</p>
          </div>
        )}
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </Shell>
  );
}

function Shell({ children, tag = "You're invited" }: { children: React.ReactNode; tag?: string }) {
  return (
    <div className="app guest">
      <header className="topbar">
        <div className="topbar-inner container">
          <div className="brand"><span className="wordmark">Tote &amp; Table</span>{tag && <span className="tag">{tag}</span>}</div>
        </div>
      </header>
      <main className="container">{children}</main>
    </div>
  );
}
