import { useState } from "react";
import type { Ctx } from "../App";
import { lastMonthName, money, monthName, shareText, type Savings } from "../savings";

const HIDE_KEY = "tt-savings-hidden";

/**
 * "You used up $38 of food this month." A running total at the top of the pantry, from every item marked
 * Used (or finished while cooking). Rescued = used while it was on the Use soon shelf.
 */
export function SavingsCard({ ctx, s, hasItems }: { ctx: Ctx; s: Savings | null; hasItems: boolean }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDE_KEY) === "1");
  const [how, setHow] = useState(false);
  if (!s) return null;
  const hide = (v: boolean) => { setHidden(v); v ? localStorage.setItem(HIDE_KEY, "1") : localStorage.removeItem(HIDE_KEY); };

  if (hidden) {
    return (
      <p className="savings-mini">
        {s.used_cents > 0 ? <>Used up this month: <b>{money(s.used_cents)}</b>. </> : null}
        <button type="button" className="link sm" onClick={() => hide(false)}>Show money saved</button>
      </p>
    );
  }

  // Nothing logged yet: say what will happen, once there's something in the pantry to use.
  if (!s.since) {
    if (!hasItems) return null;
    return (
      <div className="savings is-empty">
        <p><b>Your food saved this month starts here.</b> Tap <i>Used</i> when you finish something and we add up what it was worth.
          Food you use before it goes off counts as saved from the bin.</p>
        <button type="button" className="link sm" onClick={() => hide(true)}>Hide</button>
      </div>
    );
  }

  const month = monthName(s.month);
  const delta = s.used_cents - s.last_month_used_cents;
  const estimated = s.used_cents > s.paid_cents;

  async function share() {
    const text = shareText(s!);
    const url = `${location.origin}${location.pathname}`;
    try {
      if (navigator.share) { await navigator.share({ title: "Tote & Table", text, url }); return; }
      await navigator.clipboard.writeText(`${text} ${url}`);
      ctx.toast("Copied. Paste it anywhere to share.");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") ctx.toast("Couldn’t share from this browser");
    }
  }

  return (
    <section className="savings" aria-label={`Food used up in ${month}`}>
      <div className="savings-main">
        <p className="savings-eyebrow">{month}</p>
        <p className="savings-total"><b>{money(s.used_cents)}</b> <span>of food used up</span></p>
        <p className="savings-line">
          {s.used_items > 0 && <>{s.used_items} thing{s.used_items === 1 ? "" : "s"} finished. </>}
          {s.rescued_cents > 0
            ? <><b>{money(s.rescued_cents)}</b> of it was due soon, so it didn’t go in the bin. </>
            : <>Use something from the Use soon shelf and it counts as saved from the bin. </>}
          {s.tossed_cents > 0 && <span className="muted">{money(s.tossed_cents)} tossed.</span>}
        </p>
      </div>
      <dl className="savings-side">
        {s.today_cents > 0 && <div><dt>Today</dt><dd>+{money(s.today_cents)}</dd></div>}
        {s.last_month_used_cents > 0 && (
          <div><dt>vs {lastMonthName(s.month)}</dt><dd>{delta >= 0 ? "+" : "−"}{money(Math.abs(delta))}</dd></div>
        )}
        <div><dt>All time</dt><dd>{money(s.all_used_cents)}</dd></div>
      </dl>
      <div className="savings-foot">
        <button type="button" className="sm" onClick={share} disabled={s.used_cents === 0}>Share this month</button>
        <button type="button" className="link sm" aria-expanded={how} onClick={() => setHow(!how)}>How we count</button>
        <button type="button" className="link sm" onClick={() => hide(true)}>Hide</button>
      </div>
      {how && (
        <p className="savings-how">
          Each thing you mark <i>Used</i> (or use up while cooking) counts at what you paid for it, from a receipt or the
          price you typed in <i>Edit</i>. Without a price we use what you paid last time, then a typical US store price
          for one package (BLS average prices where they exist), then a rough average for that kind of food.
          {estimated ? " Some of this month’s total is estimated, so add prices for a truer number." : ""} Using part of something
          counts its share. Food used from the Use soon shelf, or past its date, counts as saved from the bin. Totals reset on the 1st.
        </p>
      )}
    </section>
  );
}

/** Small dollar field for a price. Empty means "no price". */
export function PriceInput({ value, label, onChange, placeholder }: { value: string; label: string; onChange: (v: string) => void; placeholder?: string }) {
  const bad = value.trim() !== "" && !/^\$?\d{1,4}(\.\d{1,2})?$/.test(value.trim());
  return (
    <label className="price-input" title={label}>
      <span aria-hidden="true">$</span>
      <input inputMode="decimal" aria-label={label} value={value} placeholder={placeholder ?? "price"} aria-invalid={bad}
        onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
