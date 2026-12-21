import { useEffect, useState } from "react";
import { supabase, errMsg } from "../supabase";

interface Step { step: number; label: string; people: number; counts: "devices" | "people" }
interface SetupStep { step: string; people: number }
interface PageUse { page: string; people: number; views: number }
interface ErrorRow {
  fingerprint: string; kind: string; message: string; page: string | null; times: number; people: number;
  first_at: string; last_at: string; stack: string | null; app_version: string | null; user_agent: string | null;
}

const PAGE_LABEL: Record<string, string> = {
  pantry: "Pantry", list: "Market list", recipes: "Recipes", chef: "AI chef", plan: "Meal plan", out: "Eating out",
  social: "Community", events: "Events", home: "Household", account: "Your profile",
};
const KIND_LABEL: Record<string, string> = { error: "Crash", promise: "Unhandled", react: "Screen crash", shown: "Shown to user" };
const RANGES = [7, 30, 90] as const;

const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Admin-only: where new people drop off, which pages get used, and errors people hit. */
export default function Insights() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [funnel, setFunnel] = useState<Step[] | null>(null);
  const [setup, setSetup] = useState<SetupStep[]>([]);
  const [pages, setPages] = useState<PageUse[]>([]);
  const [errors, setErrors] = useState<ErrorRow[]>([]);
  const [fail, setFail] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setFunnel(null); setFail(null);
    Promise.all([
      supabase.rpc("admin_funnel", { p_days: days }),
      supabase.rpc("admin_setup_steps", { p_days: days }),
      supabase.rpc("admin_pages", { p_days: days }),
      supabase.rpc("admin_errors", { p_days: Math.min(days, 90) }),
    ]).then(([f, s, p, e]) => {
      const bad = f.error ?? s.error ?? p.error ?? e.error;
      if (bad) { setFail(errMsg(bad)); return; }
      setFunnel((f.data ?? []) as Step[]);
      setSetup((s.data ?? []) as SetupStep[]);
      setPages((p.data ?? []) as PageUse[]);
      setErrors((e.data ?? []) as ErrorRow[]);
    });
  }, [days]);

  const accounts = funnel?.find((x) => x.step === 4)?.people ?? 0;
  const firstDevices = funnel?.find((x) => x.step === 1)?.people ?? 0;
  const setupStart = setup[0]?.people ?? 0;
  const topPage = Math.max(1, ...pages.map((p) => p.people));

  return (
    <div className="insights col gap-lg">
      <div className="row gap wrap insights-range" role="group" aria-label="Time range">
        <span className="muted small">Last</span>
        {RANGES.map((d) => (
          <button type="button" key={d} className={`sm ${d === days ? "" : "ghost"}`} aria-pressed={d === days} onClick={() => setDays(d)}>{d} days</button>
        ))}
      </div>
      {fail && <p className="note error">{fail}</p>}
      {!funnel && !fail && <p className="muted">Loading…</p>}

      {funnel && (
        <>
          <div className="panel">
            <div className="panel-head"><h2>Where new people drop off</h2><small>Accounts created in the last {days} days</small></div>
            <p className="hint">The first three rows count browsers on the sign-in page. From “Created an account” on, each row counts people whose account is that new, so you can see which step loses them.</p>
            <ol className="funnel">
              {funnel.map((s, i) => {
                const base = s.counts === "devices" ? firstDevices : accounts;
                const prev = i > 0 && funnel[i - 1].counts === s.counts ? funnel[i - 1].people : null;
                const lost = prev !== null && prev > 0 ? prev - s.people : 0;
                return (
                  <li key={s.step} className={s.step === 4 ? "funnel-split" : ""}>
                    <span className="funnel-label">{s.label}</span>
                    <span className="bar" aria-hidden="true"><span className="bar-pantry" style={{ width: `${pct(s.people, base)}%` }} /></span>
                    <span className="funnel-num"><b>{s.people}</b> {s.counts === "devices" ? "browsers" : "people"}{base > 0 && ` · ${pct(s.people, base)}%`}</span>
                    {lost > 0 && <span className="funnel-lost">−{lost} from the step before</span>}
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="two-col">
            <div className="panel">
              <div className="panel-head"><h2>First-run setup</h2><small>Screen by screen</small></div>
              <ol className="funnel compact">
                {setup.map((s) => (
                  <li key={s.step}>
                    <span className="funnel-label">{s.step}</span>
                    <span className="bar" aria-hidden="true"><span className="bar-list" style={{ width: `${pct(s.people, setupStart)}%` }} /></span>
                    <span className="funnel-num"><b>{s.people}</b></span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="panel">
              <div className="panel-head"><h2>Pages people use</h2><small>Different people, then visits</small></div>
              {pages.length === 0 ? <p className="muted small">No visits recorded yet.</p> : (
                <ol className="funnel compact">
                  {pages.map((p) => (
                    <li key={p.page}>
                      <span className="funnel-label">{PAGE_LABEL[p.page] ?? p.page}</span>
                      <span className="bar" aria-hidden="true"><span className="bar-list" style={{ width: `${pct(p.people, topPage)}%` }} /></span>
                      <span className="funnel-num"><b>{p.people}</b> · {p.views} visits</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><h2>Errors</h2><small>Last {Math.min(days, 90)} days, one row per problem, most people first</small></div>
            {errors.length === 0 ? <p className="muted small">No errors reported. Nice.</p> : (
              <ul className="error-list">
                {errors.map((e) => (
                  <li key={e.fingerprint}>
                    <button type="button" className="error-row" aria-expanded={open === e.fingerprint} onClick={() => setOpen(open === e.fingerprint ? null : e.fingerprint)}>
                      <span className="error-msg">{e.message}</span>
                      <span className="muted small">
                        {KIND_LABEL[e.kind] ?? e.kind} · {e.people} {e.people === 1 ? "person" : "people"} · {e.times} {e.times === 1 ? "time" : "times"}
                        {e.page && ` · ${PAGE_LABEL[e.page] ?? e.page}`} · last {when(e.last_at)}
                      </span>
                    </button>
                    {open === e.fingerprint && (
                      <div className="error-detail">
                        <p className="muted small">First seen {when(e.first_at)} · version {e.app_version ?? "unknown"}</p>
                        {e.user_agent && <p className="muted small">{e.user_agent}</p>}
                        {e.stack && <pre>{e.stack}</pre>}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
