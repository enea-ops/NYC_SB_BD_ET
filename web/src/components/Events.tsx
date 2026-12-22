import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Ctx } from "../App";
import { EventNeeds } from "./Needs";
import Board, { COURSES, type Spot } from "./Board";
import { PageHead } from "./Figure";
import { ReportForm } from "./Community";
import { supabase, errMsg } from "../supabase";
import { shareLink } from "./ShareLink";
import { AccessFields, EventAccess, JoinRequests, type AccessSettings, type JoinRequest } from "./EventAccess";
import { ago, BOROUGHS, icsFor, useMyGroups, useNeighborhoods, parseEmails, inviteByEmail, inviteToast, emailInvites, inviteLink, inviteMailto, type EmailGuest } from "../social";

interface EventRow {
  id: string; kind: "potluck" | "party"; title: string; starts_at: string; neighborhood_label: string | null;
  host_handle: string; is_host: boolean; my_rsvp: string | null; dishes: number; open_dishes: number; going: number;
}
interface Detail {
  id: string; kind: "potluck" | "party"; title: string; starts_at: string; details: string | null;
  neighborhood: string | null; neighborhood_label: string | null; is_host: boolean;
  host: { handle: string; display_name: string | null };
  guests: { handle: string; display_name: string | null; rsvp: string; is_me: boolean }[];
  email_guests: EmailGuest[];   // invited by email, no account yet (host sees email + link)
  dishes: Spot[];
  access: AccessSettings["access"]; capacity: number | null;
  // host only
  join_question?: string | null; show_going?: boolean; requests?: JoinRequest[];
}
// Events you asked to join from a public page and aren't in yet
interface Waiting { event_id: string; title: string; starts_at: string; neighborhood_label: string | null; host: string; status: "requested" | "waitlist" | "declined" }
interface Msg { id: number; body: string; created_at: string; author_handle: string; author_name: string | null; mine: boolean }

export { COURSES };
// [label, kind, course]
const STARTER: Record<"potluck" | "party", [string, string, string][]> = {
  potluck: [
    ["Main dish", "dish", "main"], ["Main dish", "dish", "main"], ["Side", "dish", "side"], ["Side", "dish", "side"], ["Salad", "dish", "salad"],
    ["Dessert", "dish", "dessert"], ["Drinks", "dish", "drink"], ["Ice, cups and napkins", "item", "supplies"],
    ["Set up", "task", "supplies"], ["Clean up", "task", "supplies"], ["Clean up", "task", "supplies"],
  ],
  party: [
    ["Drinks", "dish", "drink"], ["Snacks", "dish", "snack"], ["Ice, cups and napkins", "item", "supplies"], ["Speaker", "item", "supplies"],
    ["Set up", "task", "supplies"], ["Clean up", "task", "supplies"], ["Clean up", "task", "supplies"], ["Make a playlist", "other", "supplies"],
  ],
};
export const RSVP_LABEL: Record<string, string> = { invited: "Invited", going: "Going", maybe: "Maybe", declined: "Can't make it" };

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function Events({ ctx, openEvent }: { ctx: Ctx; openEvent: string | null }) {
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [open, setOpen] = useState<string | null>(openEvent);
  const [creating, setCreating] = useState<Date | null>(null);
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });

  const load = useCallback(() => {
    supabase.rpc("my_events").then(({ data }) => setEvents((data ?? []) as EventRow[]));
    supabase.rpc("my_join_requests").then(({ data }) => setWaiting((data ?? []) as Waiting[]));
  }, []);
  useEffect(() => {
    supabase.auth.getUser().then(({ data: u }) =>
      supabase.from("profiles").select("user_id").eq("user_id", u.user?.id ?? "").maybeSingle().then(({ data }) => setHasProfile(!!data)));
  }, []);
  useEffect(() => { load(); }, [load, ctx.version]);
  useEffect(() => { if (openEvent) setOpen(openEvent); }, [openEvent]);

  const upcoming = events.filter((e) => new Date(e.starts_at).getTime() > Date.now() - 6 * 3600 * 1000);
  const invites = upcoming.filter((e) => e.my_rsvp === "invited");

  async function takeBack(w: Waiting) {
    const { error } = await supabase.rpc("cancel_join_request", { p_event: w.event_id });
    if (error) ctx.toast(errMsg(error));
    load();
  }

  if (hasProfile === false) return (
    <section>
      <PageHead title="Events" lede="Plan parties and potlucks, and let guests sign up for dishes, supplies and jobs so nobody brings the third pasta salad" figure="household" tint="wed" />
      <div className="empty"><p>Set up your profile first, so friends can invite you and you can invite them.</p>
        <button type="button" className="primary" onClick={() => ctx.go("social")}>Set up my profile</button></div>
    </section>
  );

  if (open) return <section><EventView ctx={ctx} id={open} back={() => { setOpen(null); load(); }} /></section>;

  return (
    <section>
      <PageHead title="Events" lede="Plan parties and potlucks, and let guests sign up for dishes, supplies and jobs so nobody brings the third pasta salad" figure="household" tint="wed">
        <div className="summary">
          <div className="figure"><b>{upcoming.length}</b><span>coming up</span></div>
          {invites.length > 0 && <div className="figure signal"><b>{invites.length}</b><span>{invites.length === 1 ? "invite to answer" : "invites to answer"}</span></div>}
        </div>
      </PageHead>

      {creating ? <CreateEvent ctx={ctx} day={creating} onDone={(id) => { setCreating(null); load(); if (id) setOpen(id); }} />
        : <button type="button" className="primary compose-open" onClick={() => setCreating(new Date())}>Plan a party or potluck</button>}

      <div className="two-col">
        <Calendar month={month} setMonth={setMonth} events={events} onOpen={setOpen} onDay={(d) => setCreating(d)} />
        <div className="panel">
          <h2>Coming up</h2>
          {upcoming.length === 0 && <p className="muted small">Nothing planned yet. Pick a day on the calendar to start one.</p>}
          <ul className="event-list">
            {upcoming.map((e) => (
              <li key={e.id}>
                <button type="button" className="event-row" onClick={() => setOpen(e.id)}>
                  <span className="date-chip"><b>{new Date(e.starts_at).getDate()}</b><small>{new Date(e.starts_at).toLocaleString(undefined, { month: "short" })}</small></span>
                  <span className="grow">
                    <b>{e.title}</b>
                    <span className="small muted">{e.kind === "potluck" ? "Potluck" : "Party"} · {fmtWhen(e.starts_at)}{e.neighborhood_label ? ` · ${e.neighborhood_label}` : ""}</span>
                    <span className="small muted">{e.is_host ? "You're hosting" : `Hosted by @${e.host_handle}`} · {e.going} going{e.dishes ? ` · ${e.open_dishes} of ${e.dishes} spots open` : ""}</span>
                  </span>
                  {e.my_rsvp && <span className={`pill ${e.my_rsvp === "invited" ? "diet" : ""}`}>{RSVP_LABEL[e.my_rsvp]}</span>}
                </button>
              </li>
            ))}
          </ul>
          {waiting.length > 0 && (
            <>
              <h3>You asked to join</h3>
              <ul className="people">
                {waiting.map((w) => (
                  <li key={w.event_id}>
                    <span><b>{w.title}</b><span className="small muted block">{fmtWhen(w.starts_at)}{w.neighborhood_label ? ` · ${w.neighborhood_label}` : ""} · {w.host}</span></span>
                    <span className="pill">{w.status === "requested" ? "Waiting for the host" : w.status === "waitlist" ? "On the waitlist" : "Not this time"}</span>
                    {w.status !== "declined" && <button type="button" className="sm ghost" onClick={() => takeBack(w)}>Take back</button>}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Calendar({ month, setMonth, events, onOpen, onDay }: {
  month: Date; setMonth: (d: Date) => void; events: EventRow[]; onOpen: (id: string) => void; onDay: (d: Date) => void;
}) {
  const byDay = useMemo(() => {
    const m = new Map<string, EventRow[]>();
    for (const e of events) { const k = dayKey(new Date(e.starts_at)); m.set(k, [...(m.get(k) ?? []), e]); }
    return m;
  }, [events]);
  const cells: Date[] = [];
  const start = new Date(month); start.setDate(1 - month.getDay());
  for (let i = 0; i < 42; i++) { const d = new Date(start); d.setDate(start.getDate() + i); cells.push(d); }
  const today = dayKey(new Date());
  const shift = (n: number) => { const d = new Date(month); d.setMonth(d.getMonth() + n); setMonth(d); };
  return (
    <div className="panel calendar">
      <div className="panel-head">
        <h2>{month.toLocaleString(undefined, { month: "long", year: "numeric" })}</h2>
        <div className="actions">
          <button type="button" className="sm ghost" onClick={() => shift(-1)} aria-label="Previous month">Prev</button>
          <button type="button" className="sm ghost" onClick={() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); setMonth(d); }}>Today</button>
          <button type="button" className="sm ghost" onClick={() => shift(1)} aria-label="Next month">Next</button>
        </div>
      </div>
      <div className="cal-grid" role="grid">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="cal-dow" role="columnheader">{d}</div>)}
        {cells.map((d) => {
          const k = dayKey(d); const list = byDay.get(k) ?? [];
          const past = d.getTime() < new Date().setHours(0, 0, 0, 0);
          return (
            <div key={k} role="gridcell" className={`cal-cell ${d.getMonth() !== month.getMonth() ? "out" : ""} ${k === today ? "today" : ""}`}>
              <button type="button" className="cal-day" disabled={past} onClick={() => onDay(d)} aria-label={`Plan something on ${d.toDateString()}`}>{d.getDate()}</button>
              {list.map((e) => <button type="button" key={e.id} className={`cal-event ${e.kind}`} onClick={() => onOpen(e.id)} title={e.title}>{e.title}</button>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CreateEvent({ ctx, day, onDone }: { ctx: Ctx; day: Date; onDone: (id: string | null) => void }) {
  const hoods = useNeighborhoods();
  const pad = (n: number) => String(n).padStart(2, "0");
  const [kind, setKind] = useState<"potluck" | "party">("potluck");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(`${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`);
  const [time, setTime] = useState("18:30");
  const [hood, setHood] = useState("");
  const [details, setDetails] = useState("");
  const [starter, setStarter] = useState(true);
  const [emails, setEmails] = useState("");
  const [access, setAccess] = useState<AccessSettings>({ access: "invite", capacity: null, join_question: null, show_going: true });
  const [busy, setBusy] = useState(false);
  const parsed = parseEmails(emails);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return ctx.toast("Give it a name");
    if (parsed.bad.length) return ctx.toast(`Check these emails: ${parsed.bad.join(", ")}`);
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase.from("events").insert({
      host_id: u.user!.id, kind, title: title.trim(), starts_at: new Date(`${date}T${time}`).toISOString(),
      neighborhood: hood || null, details: details.trim() || null,
      ...access, join_question: access.join_question?.trim() || null,
    }).select("id").single();
    if (error) { setBusy(false); return ctx.toast(errMsg(error)); }
    if (starter) {
      await supabase.from("event_dishes").insert(STARTER[kind].map(([label, k, course]) => ({ event_id: data.id, label, kind: k, course, created_by: u.user!.id })));
    }
    // Open to people beyond the invites: it needs its public page, so make the link now.
    const page = access.access === "invite" ? null
      : await supabase.rpc("make_public_link", { p_kind: "event", p_recipe: null, p_event: data.id });
    if (parsed.ok.length) {
      try { ctx.toast(`Event created. ${inviteToast(await inviteByEmail(data.id, parsed.ok))}`); }
      catch (err) { ctx.toast(`Event created, but the email invites didn't go through: ${errMsg(err)}`); }
    } else if (page?.data) await shareLink({ toast: (m) => ctx.toast(`Event created. ${m}`) }, { kind: "event", eventId: data.id, title: title.trim() }, (page.data as { token: string }).token);
    else ctx.toast("Event created. Now invite people");
    setBusy(false); onDone(data.id);
  }

  return (
    <form className="tray composer" onSubmit={create}>
      <div className="row gap wrap"><h2 className="grow">Plan an event</h2><button type="button" className="ghost sm" onClick={() => onDone(null)}>Cancel</button></div>
      <div className="seg" role="group" aria-label="Kind">
        {([["potluck", "Potluck"], ["party", "Party"]] as const).map(([id, l]) => <button type="button" key={id} className={kind === id ? "on" : ""} aria-pressed={kind === id} onClick={() => setKind(id)}>{l}</button>)}
      </div>
      <label className="field">Name<input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={kind === "potluck" ? "Friendsgiving potluck" : "Rooftop birthday dinner"} /></label>
      <div className="filter-grid">
        <label>Date<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label>Time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
        <label>Neighborhood
          <select value={hood} onChange={(e) => setHood(e.target.value)}>
            <option value="">Don't say</option>
            {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>)}
          </select>
        </label>
      </div>
      <label className="field">Details for guests<textarea rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What to bring, dietary needs, buzzer info" /></label>
      <p className="hint">{access.access === "open" ? "Anyone who joins from the link sees this right away, so leave out the exact address and send it to people yourself."
        : access.access === "approval" ? "The public page never shows this. People see it once you approve them."
        : "Only you and the people you invite can see this event. Share an exact address here only if you trust everyone on the list."}</p>
      <AccessFields value={access} onChange={setAccess} />
      <label className="field">Invite by email (optional)
        <textarea rows={2} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="sam@example.com, Jo Park <jo@example.com>" autoCapitalize="none" spellCheck={false} />
      </label>
      <p className="hint">{parsed.ok.length ? `${parsed.ok.length} ${parsed.ok.length === 1 ? "person gets" : "people get"} a private link. ` : ""}They can answer and sign up for a dish without an account, and join Tote &amp; Table from the same link if they want to. You can invite followers by handle after creating it.</p>
      <label className="check-row toggles"><input type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} /> Start with a sign-up board ({kind === "potluck" ? "mains, sides, salad, dessert, drinks, ice and cups, setup and cleanup" : "drinks, snacks, ice and cups, a speaker, setup, cleanup and a playlist"}). You can change it after</label>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Creating…" : "Create event"}</button>
    </form>
  );
}

function EventView({ ctx, id, back }: { ctx: Ctx; id: string; back: () => void }) {
  const [ev, setEv] = useState<Detail | null | undefined>(undefined);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("event_detail", { p_event: id });
    if (error) { setEv(null); return; }
    setEv(data as Detail);
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // Live: dish claims and guest answers show up for everyone at once.
  useEffect(() => {
    const ch = supabase.channel(`event-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_dishes", filter: `event_id=eq.${id}` }, () => load())
      // Someone asked to join or answered: the host's alert arrives, so refresh the lists
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `event_id=eq.${id}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, load]);

  if (ev === undefined) return <p className="muted">Loading…</p>;
  if (ev === null) return <div className="empty"><p>This event isn't available. It may have been cancelled, or you're not on the guest list.</p><button type="button" className="ghost" onClick={back}>Back to events</button></div>;

  const me = ev.guests.find((g) => g.is_me);
  const going = ev.guests.filter((g) => g.rsvp === "going").length + ev.email_guests.filter((g) => g.rsvp === "going").length;
  async function rsvp(v: string) {
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("event_guests").update({ rsvp: v }).eq("event_id", id).eq("user_id", u.user!.id);
    if (error) return ctx.toast(errMsg(error));
    load();
  }
  async function cancel() {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Event cancelled"); back();
  }
  async function leave() {
    const { data: u } = await supabase.auth.getUser();
    await supabase.from("event_guests").delete().eq("event_id", id).eq("user_id", u.user!.id);
    ctx.toast("You left the event"); back();
  }

  return (
    <div className="col gap-lg">
      <button type="button" className="link back" onClick={back}>All events</button>
      <header className={`page-head tint-${ev.kind === "potluck" ? "wed" : "sun"} event-head`}>
        <div className="page-head-text">
          <p className="pill">{ev.kind === "potluck" ? "Potluck" : "Party"}</p>
          <h1>{ev.title}</h1>
          <p className="lead">{fmtWhen(ev.starts_at)}{ev.neighborhood_label ? ` · ${ev.neighborhood_label}` : ""}</p>
          <p className="small">{ev.is_host ? "You're hosting" : `Hosted by ${ev.host.display_name || "@" + ev.host.handle}`}</p>
          <div className="actions">
            <button type="button" className="sm" onClick={() => icsFor({ ...ev })}>Add to my calendar</button>
            {ev.is_host && <ConfirmButton label="Cancel event" confirm="Tap again to cancel for everyone" onConfirm={cancel} />}
            {!ev.is_host && <button type="button" className="sm ghost" onClick={leave}>Leave</button>}
            {!ev.is_host && <button type="button" className="sm ghost" onClick={() => setReporting(!reporting)}>Report</button>}
          </div>
          {reporting && <ReportForm ctx={ctx} event={ev.id} handle={ev.host.handle} onDone={() => setReporting(false)} />}
        </div>
      </header>

      {me && (
        <div className="panel rsvp">
          <h2>Are you coming?</h2>
          <div className="chips" role="group" aria-label="RSVP">
            {(["going", "maybe", "declined"] as const).map((v) => <button type="button" key={v} className={me.rsvp === v ? "chip on" : "chip"} aria-pressed={me.rsvp === v} onClick={() => rsvp(v)}>{RSVP_LABEL[v]}</button>)}
          </div>
        </div>
      )}

      {ev.is_host && <JoinRequests ctx={ctx} ev={{ ...ev, join_question: ev.join_question ?? null }} going={going} reload={load} />}
      {ev.is_host && <EventAccess ctx={ctx} ev={{ ...ev, join_question: ev.join_question ?? null, show_going: ev.show_going ?? true }} going={going} reload={load} />}

      {ev.details && <div className="panel"><h2>Details</h2><p className="pre">{ev.details}</p></div>}

      <EventNeeds householdId={ctx.householdId} eventId={ev.id} onFind={() => { ctx.setCookFor({ kind: "event", event: ev.id, title: ev.title }); ctx.go("recipes"); }} />

      <Board ctx={ctx} ev={ev} reload={load} />

      <div className="two-col">
        <Guests ctx={ctx} ev={ev} reload={load} />
        <Chat ctx={ctx} eventId={ev.id} />
      </div>
    </div>
  );
}

function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(false), 4000); return () => window.clearTimeout(t); }, [armed]);
  return <button type="button" className={`sm ${armed ? "primary" : "ghost"}`} onClick={() => (armed ? onConfirm() : setArmed(true))}>{armed ? confirm : label}</button>;
}

function Guests({ ctx, ev, reload }: { ctx: Ctx; ev: Detail; reload: () => void }) {
  const [people, setPeople] = useState<{ handle: string; display_name: string | null; relation: string }[]>([]);
  const [handle, setHandle] = useState("");
  const groups = useMyGroups();
  useEffect(() => {
    if (!ev.is_host) return;
    supabase.rpc("my_connections").then(({ data }) => setPeople(((data ?? []) as typeof people).filter((p) => p.relation === "following" || p.relation === "follower")));
  }, [ev.is_host]);
  const invited = new Set(ev.guests.map((g) => g.handle));
  const choices = [...new Map(people.filter((p) => !invited.has(p.handle)).map((p) => [p.handle, p])).values()];

  async function invite(h: string) {
    const { error } = await supabase.rpc("invite_to_event", { p_event: ev.id, p_handle: h.replace(/^@/, "") });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Invited @${h.replace(/^@/, "")}`); setHandle(""); reload();
  }
  async function inviteGroup(g: { id: string; name: string }) {
    const { data, error } = await supabase.rpc("invite_group_to_event", { p_event: ev.id, p_group: g.id });
    if (error) return ctx.toast(errMsg(error));
    const n = data as number;
    ctx.toast(n ? `Invited ${n} ${n === 1 ? "person" : "people"} from ${g.name}` : `Everyone in ${g.name} is already invited`); reload();
  }
  async function removeGuest(h: string) {
    const { error } = await supabase.rpc("remove_guest", { p_event: ev.id, p_handle: h });
    if (error) return ctx.toast(errMsg(error));
    reload();
  }

  // What they answered to the host's question when they joined
  const answerOf = (match: (r: JoinRequest) => boolean) => {
    const a = ev.requests?.find((r) => r.status === "approved" && match(r))?.answer;
    return a ? <span className="join-answer">{ev.join_question && <span className="muted">{ev.join_question} </span>}{a}</span> : null;
  };
  const count = (r: string) => ev.guests.filter((g) => g.rsvp === r).length + ev.email_guests.filter((g) => g.rsvp === r).length;
  return (
    <div className="panel">
      <div className="panel-head"><h2>Guests</h2><small>{count("going")} going · {count("maybe")} maybe · {count("invited")} waiting</small></div>
      <ul className="people">
        <li><b>{ev.host.display_name || ev.host.handle}</b> <span className="muted">@{ev.host.handle}</span><span className="pill">Host</span></li>
        {ev.guests.map((g) => (
          <li key={g.handle}>
            <span><b>{g.display_name || g.handle}</b> <span className="muted">@{g.handle}</span>{answerOf((r) => r.handle === g.handle)}</span>
            <span className={`pill ${g.rsvp === "going" ? "diet" : ""}`}>{RSVP_LABEL[g.rsvp]}</span>
            {ev.is_host && <button type="button" className="sm ghost" onClick={() => removeGuest(g.handle)}>Remove</button>}
          </li>
        ))}
        {ev.email_guests.map((g) => <EmailGuestRow key={g.id} ctx={ctx} ev={ev} g={g} reload={reload} answer={answerOf((r) => r.invite_id === g.id)} />)}
      </ul>
      {ev.is_host && (
        <>
          <h3>Invite</h3>
          {choices.length > 0 && <div className="chips">{choices.map((p) => <button type="button" key={p.handle} className="chip" onClick={() => invite(p.handle)}>+ {p.display_name || "@" + p.handle}</button>)}</div>}
          <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (handle.trim()) invite(handle.trim()); }}>
            <input className="grow" aria-label="Handle" placeholder="@handle" value={handle} onChange={(e) => setHandle(e.target.value)} autoCapitalize="none" />
            <button type="submit" className="sm">Invite</button>
          </form>
          {groups.length > 0 && (
            <>
              <h3>Invite a whole group</h3>
              <div className="chips">{groups.map((g) => (
                <button type="button" key={g.id} className="chip" onClick={() => inviteGroup(g)}>+ {g.name} <span className="mono small">{g.members - 1}</span></button>
              ))}</div>
            </>
          )}
          <p className="hint">You can invite people you follow, people who follow you, your household, and people in your groups. Guests see each other's names and the sign-up board.</p>
          <EmailInvite ctx={ctx} ev={ev} reload={reload} />
        </>
      )}
    </div>
  );
}

function Chat({ ctx, eventId }: { ctx: Ctx; eventId: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const last = useRef(0);

  const pull = useCallback(async () => {
    const { data } = await supabase.rpc("event_chat", { p_event: eventId, p_after: last.current });
    const rows = (data ?? []) as Msg[];
    if (rows.length) { last.current = rows[rows.length - 1].id; setMsgs((m) => [...m, ...rows]); }
  }, [eventId]);
  useEffect(() => { last.current = 0; setMsgs([]); pull(); }, [pull]);
  useEffect(() => {
    const ch = supabase.channel(`chat-${eventId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "event_messages", filter: `event_id=eq.${eventId}` }, () => pull())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [eventId, pull]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "nearest" }); }, [msgs.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body) return;
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("event_messages").insert({ event_id: eventId, author_id: u.user!.id, body: body.slice(0, 500) });
    if (error) return ctx.toast(errMsg(error));
    setText(""); pull();
  }

  return (
    <div className="panel chat">
      <h2>Chat</h2>
      <div className="chat-log" aria-live="polite">
        {msgs.length === 0 && <p className="muted small">No messages yet. Say hi, or ask what to bring.</p>}
        {msgs.map((m) => (
          <div key={m.id} className={`msg ${m.mine ? "mine" : ""}`}>
            <div className="small muted">{m.mine ? "You" : m.author_name || "@" + m.author_handle} · {ago(m.created_at)}</div>
            <div>{m.body}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form className="row gap" onSubmit={send}>
        <input className="grow" aria-label="Message" placeholder="Message the guests" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="sm primary">Send</button>
      </form>
    </div>
  );
}

// Someone invited by email who hasn't joined the app (yet). The host can copy their private link,
// send it from their own mail app, email it again, or take the invite back.
function EmailGuestRow({ ctx, ev, g, reload, answer }: { ctx: Ctx; ev: Detail; g: EmailGuest; reload: () => void; answer: React.ReactNode }) {
  async function copy() {
    try { await navigator.clipboard.writeText(inviteLink(g.token!)); ctx.toast(`Copied ${g.name}'s invite link`); }
    catch { window.prompt("Copy this link", inviteLink(g.token!)); }
  }
  async function resend() {
    const r = await emailInvites([g.id]);
    ctx.toast(!r.configured ? "Email isn't set up yet. Use Email it or Copy link" : r.emailed ? `Emailed ${g.email}` : r.failed ? "That email couldn't be sent. Copy the link instead" : "Already sent in the last few minutes");
    reload();
  }
  async function remove() {
    const { error } = await supabase.rpc("remove_email_invite", { p_invite: g.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${g.name}'s link no longer works`); reload();
  }
  return (
    <li className="email-guest">
      <span><b>{g.name}</b> {ev.is_host ? <span className="muted">{g.email}</span> : <span className="muted">no account</span>}{answer}
        {ev.is_host && <span className="small muted block">{ev.requests?.some((r) => r.invite_id === g.id) ? "Joined from the public page" : g.emailed_at ? `Emailed ${ago(g.emailed_at)}` : "Not emailed yet"} · no account needed</span>}
      </span>
      <span className={`pill ${g.rsvp === "going" ? "diet" : ""}`}>{RSVP_LABEL[g.rsvp]}</span>
      {ev.is_host && (
        <span className="actions">
          <a className="button sm ghost" href={inviteMailto(g, ev)}>Email it</a>
          <button type="button" className="sm ghost" onClick={copy}>Copy link</button>
          {g.emailed_at && <button type="button" className="sm ghost" onClick={resend}>Send again</button>}
          <button type="button" className="sm ghost" onClick={remove}>Remove</button>
        </span>
      )}
    </li>
  );
}

function EmailInvite({ ctx, ev, reload }: { ctx: Ctx; ev: Detail; reload: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = parseEmails(text);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (parsed.bad.length) return ctx.toast(`Check these emails: ${parsed.bad.join(", ")}`);
    if (!parsed.ok.length) return ctx.toast("Add an email address");
    setBusy(true);
    try { ctx.toast(inviteToast(await inviteByEmail(ev.id, parsed.ok))); setText(""); }
    catch (err) { ctx.toast(errMsg(err)); }
    setBusy(false); reload();
  }
  return (
    <form className="col gap email-invite" onSubmit={send}>
      <h3>Invite by email</h3>
      <textarea rows={2} aria-label="Email addresses" value={text} onChange={(e) => setText(e.target.value)} placeholder="sam@example.com, Jo Park <jo@example.com>" autoCapitalize="none" spellCheck={false} />
      <button type="submit" className="sm" disabled={busy}>{busy ? "Inviting…" : parsed.ok.length > 1 ? `Invite ${parsed.ok.length} people` : "Invite"}</button>
      <p className="hint">Each person gets a private link to answer and sign up for a dish, no account needed. They only see first names, never email addresses. If they join Tote &amp; Table, their answer and dishes come with them.</p>
    </form>
  );
}
