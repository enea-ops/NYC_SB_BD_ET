import { useEffect, useState } from "react";
import { isIOS, isIOSSafari, isStandalone, pushState, turnOnPush } from "../alerts";

const SHARE = "M12 3.5v11 M8 7l4-4 4 4 M6 11H5v9.5h14V11h-1";
const PLUS = "M4.5 4.5h15v15h-15z M12 8.5v7 M8.5 12h7";

/** The three taps to put Tote & Table on an iPhone's Home Screen, drawn the way iOS shows them. */
export function HomeScreenSteps() {
  const safari = isIOSSafari();
  return (
    <ol className="hs-steps">
      <li>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHARE} /></svg>
        <span>Tap <b>Share</b> {safari ? "in Safari's toolbar (at the bottom, or next to the address)" : "in your browser's menu"}</span>
      </li>
      <li>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PLUS} /></svg>
        <span>Scroll down and tap <b>Add to Home Screen</b></span>
      </li>
      <li>
        <span className="hs-icon" aria-hidden="true">T</span>
        <span>Tap <b>Add</b>, then open Tote &amp; Table from its new icon</span>
      </li>
    </ol>
  );
}

const KEY = "tote-homescreen-tip";
const LATER_DAYS = 14;
const snoozed = (k: string) => Number(localStorage.getItem(k) ?? 0) > Date.now();
const snooze = (k: string, days: number) => localStorage.setItem(k, String(Date.now() + days * 86400000));

/**
 * A card at the top of the app:
 *  - On an iPhone or iPad in the browser: how to add Tote & Table to the Home Screen, since that's
 *    the only way iOS gives web apps alerts (and it opens full screen, like an app).
 *  - Once it's opened from the Home Screen (or on Android and computers): one tap to turn alerts on.
 * "Not now" hides it for two weeks.
 */
export default function HomeScreenTip({ onSettings, toast }: { onSettings: () => void; toast: (m: string) => void }) {
  const [show, setShow] = useState<"install" | "alerts" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isIOS() && !isStandalone()) { if (!snoozed(KEY)) setShow("install"); return; }
    pushState().then((s) => { if (s === "off" && !snoozed(KEY + "-alerts")) setShow("alerts"); });
  }, []);

  if (!show) return null;
  const later = () => { snooze(show === "install" ? KEY : KEY + "-alerts", LATER_DAYS); setShow(null); };

  if (show === "install") {
    return (
      <aside className="panel hs-tip" aria-label="Add Tote & Table to your Home Screen">
        <div className="panel-head">
          <h2>Put Tote &amp; Table on your Home Screen</h2>
          <button type="button" className="link small" onClick={later}>Not now</button>
        </div>
        <p className="small">It opens full screen like an app, and it can warn you before food goes bad, remind you of events, and tell you when someone adds to the list.</p>
        <HomeScreenSteps />
      </aside>
    );
  }

  async function on() {
    setBusy(true);
    try {
      const s = await turnOnPush();
      if (s === "on") { toast("Alerts are on. Pick which ones in your profile, under Alerts."); setShow(null); }
      else if (s === "blocked") { toast("Alerts are blocked for this site. You can allow them in your settings."); later(); }
    } catch { toast("Couldn't turn alerts on just now. Try again from your profile, under Alerts."); }
    finally { setBusy(false); }
  }
  return (
    <aside className="panel hs-tip" aria-label="Turn on alerts">
      <div className="panel-head">
        <h2>Get a heads-up before food goes bad</h2>
        <button type="button" className="link small" onClick={later}>Not now</button>
      </div>
      <p className="small">Alerts for food to use soon, events, and changes to the market list. You choose which ones, with quiet hours at night.</p>
      <div className="row gap wrap">
        <button type="button" className="primary sm" disabled={busy} onClick={on}>{busy ? "Turning on…" : "Turn on alerts"}</button>
        <button type="button" className="sm ghost" onClick={onSettings}>Choose which</button>
      </div>
    </aside>
  );
}
