import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import {
  type AlertPrefs, type PushState, DEFAULT_PREFS, calendarUrl, googleCalendarUrl, isIOS, pushState, sendTestPush,
  turnOffPush, turnOnPush, webcalUrl,
} from "../alerts";
import { HomeScreenSteps } from "./HomeScreenTip";

const KINDS: { key: keyof AlertPrefs; label: string; sub: string }[] = [
  { key: "push_use_soon", label: "Use soon", sub: "A morning heads-up when food is due in the next two days" },
  { key: "push_household", label: "Household", sub: "Someone adds to the market list, uses the last of something, or a forwarded receipt is ready" },
  { key: "push_events", label: "Events", sub: "Invites, RSVPs, sign-ups, messages, and a reminder the day before" },
  { key: "push_social", label: "Community", sub: "Follows, likes, groups and recipe reviews" },
  { key: "push_meal_plan", label: "Today's meals", sub: "A morning note of what's on the meal plan" },
];
const hour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString("en-US", { hour: "numeric" });

/** Your profile > Alerts: phone alerts, the email digest, quiet hours and the calendar link. */
export default function AlertSettings({ ctx }: { ctx: Ctx }) {
  const [prefs, setPrefs] = useState<AlertPrefs | null>(null);
  const [state, setState] = useState<PushState | null>(null);
  const [devices, setDevices] = useState<{ id: string; device: string | null; created_at: string; endpoint: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const loadDevices = () => supabase.from("push_subscriptions").select("id, device, created_at, endpoint").order("created_at")
    .then(({ data }) => setDevices(data ?? []));
  useEffect(() => {
    supabase.from("alert_prefs").select("*").maybeSingle().then(({ data }) => setPrefs({ ...DEFAULT_PREFS, ...(data ?? {}) }));
    pushState().then(setState);
    loadDevices();
  }, []);

  async function save(patch: Partial<AlertPrefs>) {
    const next = { ...(prefs ?? DEFAULT_PREFS), ...patch };
    setPrefs(next);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("alert_prefs").upsert({ user_id: u.user!.id, ...next, updated_at: new Date().toISOString() });
    if (error) ctx.toast(errMsg(error));
  }

  async function on() {
    setBusy(true);
    try {
      const s = await turnOnPush();
      setState(s);
      if (s === "on") { ctx.toast("Alerts are on for this device"); loadDevices(); }
      else if (s === "blocked") ctx.toast("Alerts are blocked for this site. Turn them on in your settings, then try again.");
    } catch (e) { ctx.toast(errMsg(e)); } finally { setBusy(false); }
  }
  async function off() {
    setBusy(true);
    try { await turnOffPush(); setState(await pushState()); loadDevices(); ctx.toast("Alerts are off for this device"); }
    catch (e) { ctx.toast(errMsg(e)); } finally { setBusy(false); }
  }
  async function test() {
    const { data, error } = await sendTestPush();
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data?.sent ? "Sent. It should show up in a few seconds." : "No device got it. Try turning alerts off and on again.");
  }
  async function removeDevice(id: string) {
    const { error } = await supabase.from("push_subscriptions").delete().eq("id", id);
    if (error) return ctx.toast(errMsg(error));
    loadDevices(); pushState().then(setState);
  }
  async function getLink(reset = false) {
    const { data, error } = await supabase.rpc("calendar_token", { p_reset: reset });
    if (error) return ctx.toast(errMsg(error));
    setToken(data as string);
    if (reset) ctx.toast("New link made. The old one has stopped working.");
  }
  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); ctx.toast("Copied"); } catch { ctx.toast("Couldn't copy. Press and hold the link to copy it."); }
  }

  if (!prefs) return <p className="muted">Loading…</p>;

  return (
    <div className="two-col alert-settings">
      <div className="panel">
        <h2>Alerts on your phone</h2>
        {state === "needs-install" && (
          <>
            <p className="small">On {isIOS() && /iPad/.test(navigator.userAgent) ? "an iPad" : "an iPhone"}, alerts work once Tote &amp; Table is on your Home Screen. It takes a few seconds:</p>
            <HomeScreenSteps />
            <p className="hint">Then open Tote &amp; Table from the new icon and come back here to turn alerts on.</p>
          </>
        )}
        {state === "old-ios" && <p className="small">Alerts need iOS 16.4 or newer. Update your iPhone in Settings, General, Software Update, then add Tote &amp; Table to your Home Screen.</p>}
        {state === "unsupported" && <p className="small">This browser can't show alerts. Try Chrome, Edge, Firefox or Safari, or the email below.</p>}
        {state === "blocked" && <p className="small">Alerts are blocked for this site. Allow notifications for Tote &amp; Table in your browser or phone settings, then come back and tap Turn on.</p>}
        {(state === "off" || state === "blocked") && (
          <button type="button" className="primary" disabled={busy} onClick={on}>{busy ? "Turning on…" : "Turn on alerts for this device"}</button>
        )}
        {state === "on" && (
          <div className="row gap wrap">
            <span className="pill on">On for this device</span>
            <button type="button" className="sm" onClick={test}>Send a test</button>
            <button type="button" className="sm ghost" disabled={busy} onClick={off}>Turn off here</button>
          </div>
        )}

        <h3 className="field-label">What to send</h3>
        <div className="toggles">
          {KINDS.map((k) => (
            <label key={k.key} className="check-row toggles">
              <input type="checkbox" checked={prefs[k.key] as boolean} onChange={(e) => save({ [k.key]: e.target.checked })} />
              <span><b>{k.label}</b><br /><small className="muted">{k.sub}</small></span>
            </label>
          ))}
        </div>

        <h3 className="field-label">Quiet hours</h3>
        <div className="row gap wrap small">
          <label className="field inline">From
            <select value={prefs.quiet_start} onChange={(e) => save({ quiet_start: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}
            </select>
          </label>
          <label className="field inline">to
            <select value={prefs.quiet_end} onChange={(e) => save({ quiet_end: Number(e.target.value) })}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hour(h)}</option>)}
            </select>
          </label>
        </div>
        <p className="hint">New York time. Nothing buzzes then; it all waits in the bell. Pick the same time twice for no quiet hours.</p>

        {devices.length > 0 && (
          <>
            <h3 className="field-label">Devices getting alerts</h3>
            <ul className="plain-list">
              {devices.map((d) => (
                <li key={d.id} className="row gap">
                  <span className="grow small">{d.device ?? "A browser"} <span className="muted">since {new Date(d.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span></span>
                  <button type="button" className="sm ghost" onClick={() => removeDevice(d.id)}>Remove</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="col gap-lg">
        <div className="panel">
          <h2>Email</h2>
          <p className="muted small">A short note in the morning: what to use soon, what's on the meal plan, and events coming up. Nothing is sent on days with nothing to say.</p>
          <div className="toggles" role="radiogroup" aria-label="Email digest">
            {([["off", "No email"], ["daily", "Every morning"], ["weekly", "Monday mornings, for the week ahead"]] as const).map(([v, label]) => (
              <label key={v} className="check-row toggles">
                <input type="radio" name="digest" checked={prefs.email_digest === v} onChange={() => save({ email_digest: v })} /> {label}
              </label>
            ))}
          </div>
        </div>

        <div className="panel">
          <h2>Your calendar</h2>
          <p className="muted small">See your meal plan and events in Apple, Google or Outlook Calendar. It updates by itself, and your calendar's own reminders work too.</p>
          {!token ? (
            <button type="button" className="sm" onClick={() => getLink()}>Get my calendar link</button>
          ) : (
            <div className="col gap">
              <div className="row gap wrap">
                <a className="button sm primary" href={webcalUrl(token)}>Add to Apple Calendar</a>
                <a className="button sm" href={googleCalendarUrl(token)} target="_blank" rel="noreferrer">Add to Google Calendar</a>
                <button type="button" className="sm ghost" onClick={() => copy(calendarUrl(token))}>Copy link</button>
              </div>
              <p className="hint">Anyone with this link can see your meal plan and events, so keep it to yourself. <button type="button" className="link small" onClick={() => getLink(true)}>Make a new link</button> if it got out.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
