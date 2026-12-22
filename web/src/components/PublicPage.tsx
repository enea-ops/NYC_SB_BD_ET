import { useEffect, useState } from "react";
import { supabase, errMsg } from "../supabase";
import { fmtMinutes, SKILL_LABEL } from "../library";
import { track } from "../analytics";
import { COURSES, KINDS } from "./Board";
import Illustration from "./Illustrations";
import LicenseLink from "./LicenseLink";

// Someone without an account who joined from this page: their own link, so coming back finds it.
const joinedKey = (token: string) => `tote-joined-${token}`;
const recall = (token: string) => { try { return localStorage.getItem(joinedKey(token)); } catch { return null; } };
export function forgetJoined(guestToken: string) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith("tote-joined-") && localStorage.getItem(k) === guestToken) localStorage.removeItem(k); }
  catch { /* nothing kept */ }
}

// The page behind a public link (…/?p=<token>): a recipe or an event someone chose to share.
// Opens without an account and ends with "Save to Tote and Table". Only what the owner chose to
// make public is here: no household photos, no guest names, no event details, no handles.
interface Step { text: string; timer: number | null }
interface Ing { name: string; quantity: string | null; note: string | null; optional: boolean }
export interface PublicRecipe {
  kind: "recipe"; token: string; title: string; description: string | null; shared_by: string | null; library: boolean;
  meal_type: string; servings: number | null; prep: number | null; cook: number | null; rest: number | null; minutes: number;
  skill: string; cuisine: string | null; overnight: boolean; storage: string | null; allergy_note: string | null;
  diets: string[]; extra_allergens: { allergen: string; level: string }[];
  ingredients: Ing[]; steps: Step[];
  nutrition: Record<string, number | null> | null;
  infant: { min_age: number; texture: string; choking: string; allergens: string | null; storage: string; exclude: string[] } | null;
  photo: { url: string; credit: string | null; license: string; source_url: string } | null;
  source: { name: string; publisher: string | null; license: string; url: string | null; attribution: string | null } | null;
}
export interface PublicEvent {
  kind: "event"; token: string; event_kind: "potluck" | "party"; title: string; starts_at: string;
  neighborhood_label: string | null; host: string;
  access: "open" | "approval" | "invite"; question: string | null; full: boolean;
  going: number | null; spots_left: number | null;   // null when the host doesn't show the numbers
  mine: "host" | "in" | "requested" | "waitlist" | "declined" | null;   // signed in: where you stand
  open_spots: { kind: string; label: string; course: string }[]; taken_spots: number;
}
export type PublicView = PublicRecipe | PublicEvent;

const words = (s: string) => s.replace(/_/g, " ");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtWhen = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function PublicPage({ token, signedIn, onSave, onJoined, onClose }: {
  token: string; signedIn: boolean; onSave: (v: PublicView, answer?: string) => void; onJoined: (guestToken: string) => void; onClose: () => void;
}) {
  const [v, setV] = useState<PublicView | null | undefined>(undefined);

  useEffect(() => {
    supabase.rpc("public_page", { p_token: token }).then(({ data, error }) => {
      const page = error ? null : (data as PublicView | null);
      setV(page);
      if (page) document.title = `${page.title} · Tote & Table`;
      track("public_page_viewed", { kind: page?.kind ?? "gone", signed_in: signedIn });
    });
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (v === undefined) return <Shell signedIn={signedIn} onClose={onClose}><p className="muted">Loading…</p></Shell>;
  if (v === null) return (
    <Shell signedIn={signedIn} onClose={onClose}>
      <div className="empty public-gone">
        <Illustration name="emptyTote" className="empty-ill" />
        <p>This page isn't shared anymore. Whoever shared it may have stopped the link{" "}
          or the event is over.</p>
        <button type="button" className="primary" onClick={onClose}>{signedIn ? "Open Tote & Table" : "See what Tote & Table does"}</button>
      </div>
    </Shell>
  );

  const save = (answer?: string) => { track("public_page_save_clicked", { kind: v.kind, signed_in: signedIn }); onSave(v, answer); };
  return (
    <Shell signedIn={signedIn} onClose={onClose}>
      {v.kind === "recipe"
        ? <><RecipeView r={v} /><SaveCard r={v} signedIn={signedIn} onSave={() => save()} /></>
        : <EventView e={v}><JoinCard e={v} signedIn={signedIn} onSave={save} onJoined={onJoined} /></EventView>}
    </Shell>
  );
}

function RecipeView({ r }: { r: PublicRecipe }) {
  const total = (r.prep ?? 0) + (r.cook ?? 0) + (r.rest ?? 0) || r.minutes;
  const facts: [string, string][] = [
    ...(r.prep ? [["Prep", fmtMinutes(r.prep)] as [string, string]] : []),
    ...(r.cook ? [["Cook", fmtMinutes(r.cook)] as [string, string]] : []),
    ["Total", fmtMinutes(total)],
    ["Skill", SKILL_LABEL[r.skill] ?? r.skill],
    ...(r.servings ? [["Serves", String(r.servings)] as [string, string]] : []),
  ];
  const nut = r.nutrition ?? {};
  return (
    <article className="col gap-lg public-recipe">
      <header className={`page-head tint-thu public-head ${r.photo ? "with-photo" : ""}`}>
        <div className="page-head-text">
          <p className="pill">{cap([words(r.meal_type), r.cuisine && words(r.cuisine)].filter(Boolean).join(" · "))}</p>
          <h1>{r.title}</h1>
          {r.description && <p className="lead">{r.description}</p>}
          {r.shared_by && <p className="small">Shared by {r.shared_by}</p>}
        </div>
        {r.photo ? (
          <figure className="recipe-photo public-photo">
            <img src={r.photo.url} alt={r.title} loading="eager" />
            <figcaption className="hint">Photo: <a href={r.photo.source_url} target="_blank" rel="noreferrer">{r.photo.credit || "Wikimedia Commons"}</a>, {r.photo.license}</figcaption>
          </figure>
        ) : <Illustration name="pot" className="page-figure" />}
      </header>

      <dl className="pv-facts public-facts">
        {facts.map(([k, val]) => <div key={k}><dt>{k}</dt><dd className="mono">{val}</dd></div>)}
        {r.overnight && <div><dt>Timing</dt><dd>Overnight</dd></div>}
      </dl>
      {(r.diets.length > 0 || r.extra_allergens.length > 0) && (
        <p className="small muted">
          {r.diets.length > 0 && <>Fits: {r.diets.map(words).join(", ")}</>}
          {r.diets.length > 0 && r.extra_allergens.length > 0 && <br />}
          {r.extra_allergens.length > 0 && <>Contains or may contain: {r.extra_allergens.map((a) => words(a.allergen)).join(", ")}</>}
        </p>
      )}

      <div className="two-col public-body">
        <section className="panel">
          <h2>Ingredients</h2>
          <ul className="preview-list public-ings">
            {r.ingredients.map((i, k) => <li key={k}><span className="mono">{i.quantity ?? ""}</span> {i.name}{i.note ? `, ${i.note}` : ""}{i.optional ? <span className="muted"> (optional)</span> : null}</li>)}
          </ul>
        </section>
        <section className="panel">
          <h2>Steps</h2>
          <ol className="preview-list public-steps">
            {r.steps.map((s, k) => <li key={k}>{s.text}{s.timer ? <span className="small muted mono"> · {s.timer} min</span> : null}</li>)}
          </ol>
        </section>
      </div>

      {r.infant && (
        <div className="safety panel">
          <b>For babies</b>
          <p className="small">From {r.infant.min_age} months, {words(r.infant.texture)}. Choking: {r.infant.choking}
            {r.infant.allergens ? ` Allergens: ${r.infant.allergens}` : ""} Storage: {r.infant.storage}
            {r.infant.exclude.length ? ` Leave out: ${r.infant.exclude.join(", ")}.` : ""}</p>
        </div>
      )}
      {(r.storage || r.allergy_note || Object.values(nut).some((x) => x != null)) && (
        <div className="small col gap-xs">
          {r.storage && <p>Storage: {r.storage}</p>}
          {r.allergy_note && <p>Allergy note: {r.allergy_note}</p>}
          {Object.values(nut).some((x) => x != null) && (
            <p className="mono">Per serving: {[["calories", " kcal"], ["protein_g", " g protein"], ["carbs_g", " g carbs"], ["fat_g", " g fat"], ["fiber_g", " g fiber"]]
              .filter(([k]) => nut[k] != null).map(([k, u]) => `${nut[k]}${u}`).join(", ")}</p>
          )}
        </div>
      )}
      {r.source && (
        <p className="hint public-credit">
          {r.source.attribution ? <>{r.source.attribution}{r.source.url && <> <a href={r.source.url} target="_blank" rel="noreferrer">See the original at {r.source.name}</a></>}</> : <>From {r.source.url ? <a href={r.source.url} target="_blank" rel="noreferrer">{r.source.name}</a> : r.source.name}{r.source.publisher && !r.source.name.includes(r.source.publisher) ? `, ${r.source.publisher}` : ""}</>}
          {" · "}<LicenseLink license={r.source.license} />
        </p>
      )}
    </article>
  );
}

// children: the join card, right under the header so answering is the first thing on the page
function EventView({ e, children }: { e: PublicEvent; children: React.ReactNode }) {
  const byKind = KINDS.map((k) => ({ k, items: e.open_spots.filter((s) => s.kind === k.id) })).filter((g) => g.items.length);
  const courseOf = (c: string) => COURSES.find(([id]) => id === c)?.[1] ?? words(c);
  const past = new Date(e.starts_at).getTime() < Date.now();
  return (
    <article className="col gap-lg public-event">
      <header className={`page-head tint-${e.event_kind === "potluck" ? "wed" : "sun"} event-head`}>
        <div className="page-head-text">
          <p className="pill">{e.event_kind === "potluck" ? "Potluck" : "Party"}</p>
          <h1>{e.title}</h1>
          <p className="lead">{fmtWhen(e.starts_at)}{e.neighborhood_label ? ` · ${e.neighborhood_label}` : ""}</p>
          <p className="small">Hosted by {e.host}{e.going != null ? ` · ${e.going} going` : ""}</p>
          {!past && <p className="public-access">
            <span className="pill">{e.access === "open" ? "Open to everyone" : e.access === "approval" ? "The host approves guests" : "Invite only"}</span>
            {e.access !== "invite" && (e.full ? <span className="pill">Full, waitlist open</span> : e.spots_left != null && <span className="pill">{e.spots_left} {e.spots_left === 1 ? "spot" : "spots"} left</span>)}
          </p>}
        </div>
        <Illustration name="table" className="page-figure" />
      </header>
      {children}
      {past ? <div className="panel"><p className="muted">This one already started. Thanks for looking!</p></div> : (
        <div className="panel board-panel">
          <div className="panel-head"><h2>Still open on the sign-up board</h2><small>{e.open_spots.length} open · {e.taken_spots} taken</small></div>
          {e.open_spots.length === 0
            ? <p className="muted small">{e.taken_spots ? "Every spot is taken. You can still come, and add something once you join." : "Nothing on the board yet. Join and be the first to add something."}</p>
            : (
              <div className="board">
                {byKind.map(({ k, items }) => (
                  <section key={k.id} className={`board-col kind-${k.id}`} aria-label={k.title}>
                    <header><h3>{k.title}</h3><small>{items.length} open</small></header>
                    <ul className="slots">
                      {items.map((s, i) => <li key={i} className="open"><span className="grow"><b>{s.label}</b>{k.id === "dish" && s.label.toLowerCase() !== courseOf(s.course).toLowerCase() && <small className="muted"> · {courseOf(s.course)}</small>}</span></li>)}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          <p className="hint">Guests see the details and claim a spot once they're on the list.</p>
        </div>
      )}
    </article>
  );
}

function SaveCard({ r, signedIn, onSave }: { r: PublicRecipe; signedIn: boolean; onSave: () => void }) {
  return (
    <section className="panel join-card public-save" aria-label="Save to Tote and Table">
      <h2>Cook this at home</h2>
      <p>{r.library
        ? "Save it to Tote and Table and it waits in your meal plan, ready to drop on a night. We check what's already in your kitchen and put only the missing things on your market list."
        : "Save it to Tote and Table and it's in your recipes. We check what's already in your kitchen and put only the missing things on your market list."}</p>
      <button type="button" className="primary public-save-btn" onClick={onSave}>Save to Tote and Table</button>
      <p className="hint">{signedIn ? "It goes into the kitchen you have open." : "Free. Takes a minute: an email and a password."}</p>
      {!signedIn && (
        <ul className="public-why small">
          <li>Your pantry, a shared market list and a weekly meal plan in one place.</li>
          <li>Recipes ranked by what you already have, with use-soon items first.</li>
          <li>Potlucks with a sign-up board, so nobody brings the fifth salad.</li>
        </ul>
      )}
    </section>
  );
}

// Come to the event: right away, by asking, or by waiting for a spot. A name and an email are
// enough; an account is optional.
function JoinCard({ e, signedIn, onSave, onJoined }: {
  e: PublicEvent; signedIn: boolean; onSave: (answer?: string) => void; onJoined: (guestToken: string) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const joined = signedIn ? null : recall(e.token);
  if (new Date(e.starts_at).getTime() < Date.now()) return null;

  const card = (title: string, text: string, action?: React.ReactNode) => (
    <section className="panel join-card public-save" aria-label="Join this event"><h2>{title}</h2><p>{text}</p>{action}</section>
  );
  if (e.mine === "host") return card("This is your event", "This is what people with the link see. They can answer right here.", <button type="button" className="primary" onClick={() => onSave()}>Open the event</button>);
  if (e.mine === "in") return card("You're on the guest list", "The details, the sign-up board and the chat are in your Events.", <button type="button" className="primary" onClick={() => onSave()}>Open the event</button>);
  if (e.mine === "requested") return card("You asked to join", `${e.host} hasn't answered yet. You'll get a notification when they do.`);
  if (e.mine === "waitlist") return card("You're on the waitlist", `${e.host} will let you know if a spot opens up.`);
  if (e.mine === "declined") return card("Not this time", `${e.host} can't fit you in for this one.`);
  if (joined) return card("You already answered", "Your own page has the latest: whether you're in, the details and the sign-up board.", <button type="button" className="primary" onClick={() => onJoined(joined)}>Open my page</button>);
  if (e.access === "invite") return card("This one is invite only", `Ask ${e.host} to add you. Already invited? ${signedIn ? "You'll find it in your Events." : "Open the link you were sent, or sign in and look in Events."}`);

  const cta = e.full ? "Join the waitlist" : e.access === "approval" ? "Ask to join" : "I'm coming";
  async function join(ev: React.FormEvent) {
    ev.preventDefault();
    setError(null);
    if (signedIn) return onSave(answer.trim());
    setBusy(true);
    const { data, error } = await supabase.rpc("join_public_event", { p_token: e.token, p_name: name.trim(), p_email: email.trim(), p_answer: answer.trim() || null });
    setBusy(false);
    if (error) return setError(errMsg(error));
    const r = data as { status: string; token: string };
    try { localStorage.setItem(joinedKey(e.token), r.token); } catch { /* private window: the address still has it */ }
    track("public_event_joined", { status: r.status, access: e.access });
    onJoined(r.token);
  }
  return (
    <section className="panel join-card public-save" aria-label="Join this event">
      <h2>{e.full ? "It's full, but you can wait for a spot" : "Want to come?"}</h2>
      <p>{e.full ? `${e.host} lets people in from the waitlist when a spot opens up.`
        : e.access === "approval" ? `Ask to join and ${e.host} will answer. Once you're in, you see the details and can claim a spot on the board.`
        : "You're on the guest list right away, and can claim a spot on the board."}</p>
      <form className="col gap public-join" onSubmit={join}>
        {!signedIn && (
          <div className="public-join-who">
            <label className="field">Your name<input required maxLength={60} autoComplete="name" value={name} onChange={(x) => setName(x.target.value)} /></label>
            <label className="field">Email<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(x) => setEmail(x.target.value)} /></label>
          </div>
        )}
        {e.question && <label className="field">{e.question}<input maxLength={300} value={answer} onChange={(x) => setAnswer(x.target.value)} /></label>}
        {error && <p className="note" role="alert">{error}</p>}
        <div><button type="submit" className="primary public-save-btn" disabled={busy}>{busy ? "Sending…" : cta}</button></div>
      </form>
      <p className="hint">{signedIn ? `${e.host} sees your profile name${e.question ? " and your answer" : ""}.`
        : <>No account needed. Only {e.host} sees your email{e.question ? " and your answer" : ""}. <button type="button" className="link" onClick={() => onSave(answer.trim())}>Join with a Tote &amp; Table account instead</button></>}</p>
    </section>
  );
}

function Shell({ children, signedIn, onClose }: { children: React.ReactNode; signedIn: boolean; onClose: () => void }) {
  return (
    <div className="app guest public-page">
      <header className="topbar">
        <div className="topbar-inner container">
          <div className="brand"><span className="wordmark">Tote &amp; Table</span></div>
          <button type="button" className="sm ghost" onClick={onClose}>{signedIn ? "Open the app" : "Sign in"}</button>
        </div>
      </header>
      <main className="container col gap-lg public-main">{children}</main>
    </div>
  );
}
