import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useWakeLock, wakeLockSupported } from "../wakeLock";
import { stepTimers, stepIngredients, fmtClock, fmtDuration, primeAudio, chime, notifyDone, newTimerId,
  serverTimersAvailable, saveServerTimer, clearServerTimers, type CookStep, type CookIngredient, type StepTimer } from "../cookMode";

const TRICK = "Picky-eater trick: ";
const SIZES = ["Large", "Larger", "Largest"] as const;
const SIZE_KEY = "tote.cookmode.size";

interface Running {
  id: number; sid: string;   // sid: the server copy that alerts your phone (when alerts are on)
  step: number; label: string; upTo: number | null; total: number;
  endsAt: number;            // when it rings (ms), while running
  left: number | null;       // seconds left, while paused
  done: boolean; heard: boolean;  // rang; someone tapped Stop
}

let nextId = 1;

// Full-screen, one step at a time, big text, timers pulled from the steps, and the screen kept on.
// Step "0" is a gather screen with every ingredient (tick them off as they come out);
// the last screen is "That's it", which can hand over to Cooked it.
// Timers and the current step are saved on the device under saveKey, so a reload, a closed
// tab or a phone that unloads the app in the background picks up where it left off, and any
// timer that ran out meanwhile rings straight away. Leaving cook mode on purpose clears them.
const SAVE_PREFIX = "tote.cookmode.run.";
const MAX_AGE = 12 * 3600_000;
interface Saved { at: number; timers: Running[]; savedAt: number }
function loadSaved(key?: string): Saved | null {
  if (!key) return null;
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_PREFIX + key) ?? "null") as Saved | null;
    if (!v || Date.now() - v.savedAt > MAX_AGE) return null;
    return { ...v, timers: v.timers.filter((t) => !t.heard).map((t) => ({ ...t, sid: t.sid ?? newTimerId() })) };
  } catch { return null; }
}

// A run with timers saved for this key (show a "back to cook mode" button after a reload).
export const hasSavedRun = (key: string) => (loadSaved(key)?.timers.length ?? 0) > 0;

export default function CookMode({ title, steps, ingredients, servingsNote, saveKey, onClose, onCooked }: {
  title: string; steps: CookStep[]; ingredients: CookIngredient[];
  saveKey?: string;                    // e.g. "recipe-101": keeps timers across reloads
  servingsNote?: string;               // e.g. "Amounts for 4 people"
  onClose: () => void;
  onCooked?: () => void;               // offer "Mark it cooked" on the last screen
}) {
  const gather = ingredients.length > 0;
  const first = gather ? -1 : 0;
  const [saved] = useState(() => loadSaved(saveKey));
  const [at, setAt] = useState(saved ? Math.max(first, Math.min(steps.length, saved.at)) : first);  // -1 gather, 0..n-1 steps, n finished
  const [size, setSize] = useState(() => Math.min(2, Math.max(0, Number(localStorage.getItem(SIZE_KEY) ?? 0) || 0)));
  const [got, setGot] = useState<Set<number>>(new Set());
  const [showIng, setShowIng] = useState(false);
  const [timers, setTimers] = useState<Running[]>(() => {
    const ts = saved?.timers ?? [];
    for (const t of ts) nextId = Math.max(nextId, t.id + 1);
    return ts;
  });
  const [now, setNow] = useState(Date.now());
  const [leaving, setLeaving] = useState(false);
  const [custom, setCustom] = useState(false);
  const [customMin, setCustomMin] = useState("5");
  const root = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useWakeLock(true);

  // Phone alerts on this device: timers also go to the server, which pushes when each one ends.
  const [remote, setRemote] = useState<boolean | null>(null);
  useEffect(() => { serverTimersAvailable().then(setRemote); }, []);
  const remoteOn = remote === true;
  const sync = (t: Running) => { if (remoteOn) saveServerTimer({ sid: t.sid, endsAt: t.endsAt, label: t.label, step: t.step, upTo: t.upTo }, title); };
  const unsync = (ts: Running[]) => { if (remoteOn) clearServerTimers(ts.map((t) => t.sid)); };

  // Lock the page behind, focus the dialog, and give focus back on the way out.
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    root.current?.focus();
    return () => { document.body.style.overflow = overflow; prev?.focus?.(); };
  }, []);

  useEffect(() => { localStorage.setItem(SIZE_KEY, String(size)); }, [size]);

  useEffect(() => {
    if (!saveKey) return;
    const live = timers.filter((t) => !t.heard);
    if (live.length) localStorage.setItem(SAVE_PREFIX + saveKey, JSON.stringify({ at, timers: live, savedAt: Date.now() } satisfies Saved));
    else localStorage.removeItem(SAVE_PREFIX + saveKey);
  }, [saveKey, at, timers]);

  // Leaving on purpose (Exit, Close, Mark it cooked) drops saved timers.
  const leave = () => { if (saveKey) localStorage.removeItem(SAVE_PREFIX + saveKey); unsync(timers.filter((t) => !t.heard && !t.done)); onClose(); };

  // Tick while anything is counting down or ringing.
  const active = timers.some((t) => !t.heard);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [active]);

  // Ring timers that reached zero, once, then again every few seconds until someone taps Stop (for up to a minute).
  useEffect(() => {
    const due = timers.filter((t) => !t.done && !t.heard && t.left == null && t.endsAt <= now);
    if (due.length) {
      setTimers((ts) => ts.map((t) => due.some((d) => d.id === t.id) ? { ...t, done: true } : t));
      chime();
      // Watching the screen: the phone alert would only repeat what's showing, so cancel it.
      if (document.visibilityState === "visible") unsync(due);
      else if (!remoteOn) for (const d of due) notifyDone(`${d.label} timer is done`, `${title}, step ${d.step + 1}${d.upTo ? `. Check it; it can take up to ${fmtDuration(d.upTo)}.` : ""}`);
    }
  }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  const ringing = timers.filter((t) => t.done && !t.heard);
  useEffect(() => {
    if (!ringing.length) return;
    let n = 0;
    const id = setInterval(() => { if (++n > 15) clearInterval(id); else chime(); }, 4000);
    return () => clearInterval(id);
  }, [ringing.length]);

  const last = steps.length;  // the finished screen
  const go = (to: number) => { setAt(Math.max(first, Math.min(last, to))); setShowIng(false); setCustom(false); };
  const next = () => go(at + 1);
  const back = () => go(at - 1);
  const running = timers.filter((t) => !t.heard);

  function exit() {
    if (running.some((t) => !t.done) && !leaving) { setLeaving(true); return; }
    leave();
  }

  function onKey(e: React.KeyboardEvent) {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); back(); }
    else if (e.key === "Escape") { e.preventDefault(); if (showIng) setShowIng(false); else exit(); }
  }

  // Swipe left for the next step, right to go back (taps on buttons and lists are left alone).
  function touchStart(e: React.TouchEvent) { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }
  function touchEnd(e: React.TouchEvent) {
    const s = touch.current; touch.current = null;
    if (!s || showIng) return;
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else back(); }
  }

  function start(t: StepTimer, step: number) {
    primeAudio();
    setNow(Date.now());
    const run: Running = { id: nextId++, sid: newTimerId(), step, label: t.label, upTo: t.upTo, total: t.seconds, endsAt: Date.now() + t.seconds * 1000, left: null, done: false, heard: false };
    setTimers((ts) => [...ts, run]);
    sync(run);
  }
  const patch = (id: number, p: Partial<Running> | ((t: Running) => Partial<Running>)) =>
    setTimers((ts) => ts.map((t) => (t.id === id ? { ...t, ...(typeof p === "function" ? p(t) : p) } : t)));
  const pause = (t: Running) => { patch(t.id, { left: Math.max(0, (t.endsAt - Date.now()) / 1000) }); unsync([t]); };
  const resume = (t: Running) => {
    const endsAt = Date.now() + (t.left ?? 0) * 1000;
    patch(t.id, { endsAt, left: null }); sync({ ...t, endsAt });
  };
  const addMinute = (t: Running) => {
    setNow(Date.now());
    const next: Partial<Running> = t.done ? { done: false, heard: false, endsAt: Date.now() + 60_000, total: t.total + 60 }
      : t.left != null ? { left: t.left + 60, total: t.total + 60 } : { endsAt: t.endsAt + 60_000, total: t.total + 60 };
    patch(t.id, next);
    if (t.left == null) sync({ ...t, ...next } as Running);
  };
  // Stop (a ringing timer) or Cancel (a running one) removes it.
  const stop = (t: Running) => { setTimers((ts) => ts.filter((x) => x.id !== t.id)); if (!t.done) unsync([t]); };

  function startCustom(e: React.FormEvent) {
    e.preventDefault();
    const m = Number(customMin);
    if (!(m > 0) || m > 600) return;
    start({ seconds: Math.round(m * 60), upTo: null, label: fmtDuration(Math.round(m * 60)) }, Math.max(0, Math.min(at, last - 1)));
    setCustom(false);
  }

  const step = at >= 0 && at < last ? steps[at] : null;
  const isTrick = !!step?.text.startsWith(TRICK);
  const offered = step && !isTrick ? stepTimers(step) : [];
  const used = step ? stepIngredients(step.text, ingredients) : [];
  const pct = last ? Math.round((Math.max(0, Math.min(at, last)) / last) * 100) : 100;

  const ingList = (
    <ul className="cm-ing">
      {ingredients.map((i, k) => (
        <li key={k}>
          <label className={got.has(k) ? "got" : ""}>
            <input type="checkbox" checked={got.has(k)} onChange={() => setGot((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />
            <span className="grow">{i.name}{i.note && <small className="muted"> ({i.note})</small>}{i.optional && <small className="muted"> optional</small>}</span>
            {i.quantity && <span className="mono">{i.quantity}</span>}
          </label>
        </li>
      ))}
    </ul>
  );

  // Portalled to <body> so no card's transform or overflow can trap the full-screen layer.
  return createPortal(
    <div ref={root} className={`cook-mode cm-size-${size}`} role="dialog" aria-modal="true" aria-label={`Cook mode: ${title}`} tabIndex={-1}
      onKeyDown={onKey} onTouchStart={touchStart} onTouchEnd={touchEnd}>
      <header className="cm-top">
        <div className="grow cm-title">
          <small>Cook mode{wakeLockSupported() ? " · screen stays on" : ""}</small>
          <b>{title}</b>
        </div>
        <div className="cm-size" role="group" aria-label="Text size">
          <button type="button" className="sm ghost" aria-label="Smaller text" disabled={size === 0} onClick={() => setSize(size - 1)}>A</button>
          <button type="button" className="sm ghost cm-big-a" aria-label="Bigger text" disabled={size === 2} onClick={() => setSize(size + 1)}>A</button>
        </div>
        {gather && <button type="button" className="sm" aria-expanded={showIng} onClick={() => setShowIng(!showIng)}>Ingredients</button>}
        <button type="button" className="sm" onClick={exit}>Exit</button>
      </header>

      <div className="cm-progress" aria-hidden="true"><div style={{ width: `${pct}%` }} /></div>

      {leaving && (
        <div className="cm-leave" role="alert">
          <span className="grow">A timer is still running. It stops if you leave cook mode.</span>
          <button type="button" className="sm primary" onClick={leave}>Leave anyway</button>
          <button type="button" className="sm ghost" onClick={() => setLeaving(false)}>Stay</button>
        </div>
      )}

      <main className="cm-body" aria-live="polite">
        {showIng ? (
          <section>
            <p className="cm-count">Ingredients{servingsNote ? ` · ${servingsNote}` : ""}</p>
            {ingList}
            <button type="button" className="primary" onClick={() => setShowIng(false)}>Back to {at < 0 ? "the start" : at >= last ? "the end" : `step ${at + 1}`}</button>
          </section>
        ) : at < 0 ? (
          <section>
            <p className="cm-count">Before you start</p>
            <h2 className="cm-step">Get everything out.</h2>
            <p className="muted">{servingsNote ? `${servingsNote}. ` : ""}Tick things off as you go. {steps.length} step{steps.length === 1 ? "" : "s"} after this.</p>
            {ingList}
          </section>
        ) : step ? (
          <section key={at}>
            <p className="cm-count">Step {at + 1} of {last}</p>
            {isTrick
              ? <p className="cm-step cm-trick"><b>Picky-eater trick:</b> {step.text.slice(TRICK.length)}</p>
              : <p className="cm-step">{step.text}</p>}
            {used.length > 0 && (
              <div className="cm-uses" aria-label="Used in this step">
                {used.map((i) => <span key={i.name} className="pill">{i.name}{i.quantity ? <b className="mono">{i.quantity}</b> : null}</span>)}
              </div>
            )}
            <div className="cm-offer row gap wrap">
              {offered.map((t) => {
                const on = running.some((r) => r.step === at && r.total === t.seconds && !r.done);
                return <button key={t.seconds} type="button" className="cm-start" disabled={on} onClick={() => start(t, at)}>
                  {on ? `${t.label} timer running` : `Start ${t.label} timer`}</button>;
              })}
              {custom ? (
                <form className="cm-custom row gap" onSubmit={startCustom}>
                  <label className="row gap">Minutes <input type="number" inputMode="decimal" min="0.5" max="600" step="0.5" value={customMin} onChange={(e) => setCustomMin(e.target.value)} autoFocus /></label>
                  <button type="submit" className="sm primary">Start</button>
                  <button type="button" className="sm ghost" onClick={() => setCustom(false)}>Cancel</button>
                </form>
              ) : <button type="button" className="sm ghost" onClick={() => setCustom(true)}>{offered.length ? "Other timer" : "Set a timer"}</button>}
            </div>
          </section>
        ) : (
          <section>
            <p className="cm-count">All {last} steps done</p>
            <h2 className="cm-step">That's it. Enjoy.</h2>
            {onCooked && <p className="muted">Mark it cooked to take what you used out of the pantry.</p>}
            <div className="row gap wrap">
              {onCooked && <button type="button" className="primary" onClick={() => { if (saveKey) localStorage.removeItem(SAVE_PREFIX + saveKey); onCooked?.(); }}>Mark it cooked</button>}
              <button type="button" className={onCooked ? "" : "primary"} onClick={leave}>Close cook mode</button>
            </div>
          </section>
        )}
      </main>

      {running.length > 0 && (
        <div className="cm-timers" aria-label="Timers">
          {remote === false && (
            <p className="cm-note small">Timers ring only while cook mode is open. <a href="#/alerts">Turn on phone alerts</a> to hear them with the app closed.</p>
          )}
          {remoteOn && <p className="cm-note small">Your phone gets an alert when a timer ends, even with the app closed.</p>}
          {running.map((t) => {
            const left = t.left ?? (t.endsAt - now) / 1000;
            return (
              <div key={t.id} className={`cm-timer ${t.done ? "ringing" : ""} ${t.left != null ? "paused" : ""}`} role={t.done ? "alert" : undefined}>
                <button type="button" className="cm-timer-step link" onClick={() => go(t.step)} title="Go to this step">Step {t.step + 1} · {t.label}</button>
                <span className="cm-clock mono">{t.done ? "Done" : fmtClock(left)}</span>
                {t.done && t.upTo && <small>Check it; can take up to {fmtDuration(t.upTo)}</small>}
                <span className="row gap">
                  {t.done
                    ? <button type="button" className="sm primary" onClick={() => stop(t)}>Stop</button>
                    : t.left != null
                      ? <button type="button" className="sm" onClick={() => resume(t)}>Resume</button>
                      : <button type="button" className="sm" onClick={() => pause(t)}>Pause</button>}
                  <button type="button" className="sm ghost" onClick={() => addMinute(t)}>+1 min</button>
                  {!t.done && <button type="button" className="sm ghost" aria-label={`Cancel ${t.label} timer`} onClick={() => stop(t)}>Cancel</button>}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <footer className="cm-nav">
        <button type="button" className="cm-back" disabled={at <= first} onClick={back}>Back</button>
        {at < last
          ? <button type="button" className="primary cm-next" onClick={next}>{at < 0 ? "Start cooking" : at === last - 1 ? "Finish" : "Next step"}</button>
          : <button type="button" className="primary cm-next" onClick={leave}>Close</button>}
      </footer>
      <p className="sr-only">{SIZES[size]} text. Use the arrow keys or swipe to move between steps.</p>
    </div>,
    document.body,
  );
}
