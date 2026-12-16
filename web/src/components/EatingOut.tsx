import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import Figure, { PageHead } from "./Figure";
import MealOutForm from "./MealOutForm";
import Spots from "./Spots";
import { supabase, errMsg, isoDate, MEAL_LABEL, type Meal } from "../supabase";
import {
  MEAL_OUT_COLS, OUT_KIND_LABEL, PLAN_OUT_LABEL, PLAN_TO_OUT, money, useSpots,
  type LineItem, type MealOut, type OutDraft, type OutKind, type PlanOutKind, type Spot,
} from "../eatingOut";

export type OutView = "log" | "spots" | "spending";

interface PlanOut { id: string; day: string; meal_type: Meal; out_kind: PlanOutKind; spot_id: string | null; note: string | null }
interface ReceiptRead {
  is_receipt: boolean; place: string; date: string; kind: OutKind | "unknown"; meal_type: Meal | "unknown";
  items: LineItem[]; subtotal: number | null; tax: number | null; tip: number | null; total: number | null;
}

const monthKey = (d: string) => d.slice(0, 7);
const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
const fmtDay = (d: string) => new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

// Not every day is a cooking day: the household's spots, its log of meals out, and
// (only for people who switch it on) what eating out costs.
export default function EatingOut({ ctx, draft: incoming, onDraftUsed }: {
  ctx: Ctx; draft: OutDraft | null; onDraftUsed: () => void;
}) {
  const [view, setView] = useState<OutView>("log");
  const spots = useSpots(ctx.householdId, ctx.version);
  const [log, setLog] = useState<MealOut[]>([]);
  const [planned, setPlanned] = useState<PlanOut[]>([]);
  const [draft, setDraft] = useState<OutDraft | null>(null);
  const [scanning, setScanning] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const track = ctx.cooking.track_spending;

  // Arriving from the meal plan with a block to log
  useEffect(() => { if (incoming) { setDraft(incoming); setView("log"); onDraftUsed(); } }, [incoming, onDraftUsed]);

  useEffect(() => {
    supabase.from("meals_out").select(MEAL_OUT_COLS).eq("household_id", ctx.householdId)
      .order("day", { ascending: false }).order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => setLog((data ?? []) as MealOut[]));
    // Eating-out blocks from the last two weeks that haven't been logged yet
    const since = new Date(); since.setDate(since.getDate() - 14);
    supabase.from("meal_plan").select("id,day,meal_type,out_kind,spot_id,note").eq("household_id", ctx.householdId)
      .in("out_kind", ["dine_out", "takeout", "delivery"]).gte("day", isoDate(since)).lte("day", isoDate(new Date())).order("day")
      .then(({ data }) => setPlanned((data ?? []) as PlanOut[]));
  }, [ctx.householdId, ctx.version]);

  const loggedPlans = new Set(log.map((m) => m.plan_id).filter(Boolean));
  const toLog = planned.filter((p) => !loggedPlans.has(p.id));
  const spotName = (id: string | null) => spots.find((s) => s.id === id)?.name ?? null;

  // Storage + Edge Function: the photo goes to the household's private receipts folder,
  // then meal-receipt reads it. The result opens in the form to check before saving.
  async function scan(file: File) {
    setScanning(true);
    try {
      const path = `${ctx.householdId}/meal-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
      const up = await supabase.storage.from("receipts").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const { data, error } = await supabase.functions.invoke("meal-receipt", { body: { household_id: ctx.householdId, path } });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      const r = data as ReceiptRead;
      if (!r.is_receipt) {
        await supabase.storage.from("receipts").remove([path]);
        throw new Error("That doesn't look like a restaurant or takeout receipt. Try a clearer photo, or log it by hand.");
      }
      const match = spots.find((s) => s.name.toLowerCase() === r.place.trim().toLowerCase());
      setDraft({
        fromReceipt: true, receipt_path: path, place: match?.name ?? r.place.trim(), spot_id: match?.id ?? null,
        day: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : undefined,
        kind: r.kind === "unknown" ? undefined : r.kind, meal_type: r.meal_type === "unknown" ? undefined : r.meal_type,
        // Spending is opt-in: without it, amounts from the receipt are dropped before anything is shown or saved.
        items: r.items.map((i) => ({ ...i, price: track ? i.price : null })),
        ...(track ? { subtotal: r.subtotal, tax: r.tax, tip: r.tip, total: r.total } : {}),
      });
      setView("log");
    } catch (e) { ctx.toast(errMsg(e)); } finally { setScanning(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function remove(m: MealOut) {
    if (!window.confirm(`Delete your ${fmtDay(m.day)} meal at ${m.place} from the log?`)) return;
    const { error } = await supabase.from("meals_out").delete().eq("id", m.id);
    if (error) return ctx.toast(errMsg(error));
    if (m.receipt_path) await supabase.storage.from("receipts").remove([m.receipt_path]);
    ctx.toast("Deleted"); ctx.refresh();
  }

  async function viewReceipt(path: string) {
    const { data, error } = await supabase.storage.from("receipts").createSignedUrl(path, 120);
    if (error || !data) return ctx.toast("Could not open the receipt photo");
    window.open(data.signedUrl, "_blank", "noopener");
  }

  const thisMonth = monthKey(isoDate(new Date()));
  const monthLog = log.filter((m) => monthKey(m.day) === thisMonth);
  const monthSpend = monthLog.reduce((n, m) => n + (m.total ?? 0), 0);

  const months = new Map<string, MealOut[]>();
  for (const m of log) months.set(monthKey(m.day), [...(months.get(monthKey(m.day)) ?? []), m]);

  return (
    <section>
      <PageHead title="Eating out" lede="Not every day is a cooking day. Keep your favorite spots, plan nights off and log meals out" figure="takeout" tint="tue">
        <div className="summary">
          <div className="figure"><b>{monthLog.length}</b><span>meals out this month</span></div>
          <div className="figure"><b>{spots.length}</b><span>spots in your guide</span></div>
          {track && <div className="figure signal"><b>{money(monthSpend).replace(/\.00$/, "")}</b><span>spent this month</span></div>}
        </div>
      </PageHead>

      <div className="seg" role="tablist" aria-label="Eating out">
        {([["log", "Meals out"], ["spots", "My spots"], ["spending", "Spending"]] as const).map(([id, l]) => (
          <button type="button" role="tab" key={id} className={view === id ? "on" : ""} aria-selected={view === id} onClick={() => { setView(id); setDraft(null); }}>{l}</button>
        ))}
      </div>

      {view === "log" && (draft ? (
        <MealOutForm key={JSON.stringify(draft)} ctx={ctx} draft={draft} spots={spots} onDone={async (saved) => {
          // A receipt photo that was read but not saved is removed again.
          if (!saved && draft.fromReceipt && draft.receipt_path) await supabase.storage.from("receipts").remove([draft.receipt_path]);
          setDraft(null);
        }} />
      ) : (
        <div className="col gap">
          <div className="toolbar">
            <button type="button" className="primary" onClick={() => setDraft({})}>Log a meal out</button>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={scanning}>{scanning ? "Reading receipt…" : "Scan a receipt"}</button>
            <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && scan(e.target.files[0])} />
          </div>
          <p className="hint">Scan a restaurant receipt, a takeout ticket or a delivery app screenshot. You'll check and fix what it read before anything is saved.</p>

          {toLog.length > 0 && (
            <div className="panel">
              <div className="panel-head"><h2>From your meal plan</h2><small>Log these to keep your history complete</small></div>
              {toLog.map((p) => (
                <div key={p.id} className="row gap wrap out-todo">
                  <span className="grow"><b>{PLAN_OUT_LABEL[p.out_kind]}</b>{spotName(p.spot_id) || p.note ? `: ${spotName(p.spot_id) ?? p.note}` : ""} <small className="muted">{fmtDay(p.day)}, {MEAL_LABEL[p.meal_type].toLowerCase()}</small></span>
                  <button type="button" className="sm" onClick={() => setDraft(planDraft(p, spots))}>Log it</button>
                </div>
              ))}
            </div>
          )}

          {log.length === 0 && <div className="empty"><Figure name="takeout" className="empty-figure" /><p>No meals out logged yet. Log a dinner out, a takeout night or a delivery, or scan the receipt.</p></div>}
          {[...months.entries()].map(([k, list]) => (
            <div key={k} className="place">
              <div className="place-head">
                <h2>{monthName(k)}</h2>
                <small>{list.length} {list.length === 1 ? "meal" : "meals"} out{track && list.some((m) => m.total !== null) ? `, ${money(list.reduce((n, m) => n + (m.total ?? 0), 0))}` : ""}</small>
              </div>
              <div className="shelf">
                {list.map((m) => (
                  <article key={m.id} className="label meal-out">
                    <div className="label-main">
                      <div className="grow col">
                        <div className="row gap"><h3 className="name grow">{m.place}</h3>{track && m.total !== null && <b className="mono">{money(m.total)}</b>}</div>
                        <div className="meta">
                          <span>{fmtDay(m.day)}</span><span>{MEAL_LABEL[m.meal_type]}</span><span>{OUT_KIND_LABEL[m.kind]}</span>
                          <span>{m.people} {m.people === 1 ? "person" : "people"}</span>
                          {m.rating && <span className="mono">{m.rating}/5</span>}
                        </div>
                        {m.items.length > 0 && <p className="small">{m.items.map((i) => `${i.quantity > 1 ? `${i.quantity} ` : ""}${i.name}`).join(", ")}</p>}
                        {m.notes && <p className="small muted">{m.notes}</p>}
                      </div>
                    </div>
                    <div className="label-foot">
                      <div className="actions">
                        {m.receipt_path && <button type="button" className="ghost sm" onClick={() => viewReceipt(m.receipt_path!)}>Receipt</button>}
                        <button type="button" className="ghost sm" onClick={() => setDraft({ ...m, items: m.items })}>Edit</button>
                        <button type="button" className="ghost sm" onClick={() => remove(m)}>Delete</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}

      {view === "spots" && <Spots ctx={ctx} spots={spots} log={log} onLog={(d) => { setDraft(d); setView("log"); }} />}
      {view === "spending" && <Spending ctx={ctx} log={log} spots={spots} />}
    </section>
  );
}

export function planDraft(p: { id: string; day: string; meal_type: Meal; out_kind: PlanOutKind; spot_id: string | null; note: string | null }, spots: Spot[]): OutDraft {
  const s = spots.find((x) => x.id === p.spot_id);
  return { plan_id: p.id, day: p.day, meal_type: p.meal_type, kind: PLAN_TO_OUT[p.out_kind] ?? "dine_in", spot_id: s?.id ?? null, place: s?.name ?? p.note ?? "" };
}

/* ---------------------------------------------------------------- spending */

function Spending({ ctx, log, spots }: { ctx: Ctx; log: MealOut[]; spots: Spot[] }) {
  const [month, setMonth] = useState(() => monthKey(isoDate(new Date())));
  const [cooked, setCooked] = useState<number | null>(null);
  const track = ctx.cooking.track_spending;

  useEffect(() => {
    if (!track) return;
    const [y, m] = month.split("-").map(Number);
    const last = isoDate(new Date(y, m, 0));
    supabase.from("meal_plan").select("id", { count: "exact", head: true }).eq("household_id", ctx.householdId)
      .not("recipe_id", "is", null).gte("day", `${month}-01`).lte("day", last)
      .then(({ count }) => setCooked(count ?? 0));
  }, [ctx.householdId, ctx.version, month, track]);

  if (!track) {
    return (
      <div className="tray">
        <h2>Track what eating out costs</h2>
        <p>Switch this on to keep totals from your receipts and see what you spend each month: how much, how often, takeout against dining in, and your most visited spots.</p>
        <p className="hint">It's off unless you turn it on. Amounts stay inside your household and are never shared to Community. You can switch it off any time.</p>
        <button type="button" className="primary" onClick={() => ctx.saveCooking({ track_spending: true })}>Turn on spending tracking</button>
      </div>
    );
  }

  const shift = (n: number) => { const [y, m] = month.split("-").map(Number); setMonth(monthKey(isoDate(new Date(y, m - 1 + n, 1)))); };
  const list = log.filter((m) => monthKey(m.day) === month);
  const priced = list.filter((m) => m.total !== null);
  const spent = priced.reduce((n, m) => n + (m.total ?? 0), 0);
  const plates = priced.reduce((n, m) => n + m.people, 0);
  const tips = priced.reduce((n, m) => n + (m.tip ?? 0), 0);
  const byKind = (Object.keys(OUT_KIND_LABEL) as OutKind[]).map((k) => {
    const ms = list.filter((m) => m.kind === k);
    return { k, n: ms.length, spent: ms.reduce((n, m) => n + (m.total ?? 0), 0) };
  });
  const maxKind = Math.max(1, ...byKind.map((b) => b.spent));
  const bySpot = new Map<string, { n: number; spent: number }>();
  for (const m of list) {
    const name = spots.find((s) => s.id === m.spot_id)?.name ?? m.place;
    const cur = bySpot.get(name) ?? { n: 0, spent: 0 };
    bySpot.set(name, { n: cur.n + 1, spent: cur.spent + (m.total ?? 0) });
  }
  const top = [...bySpot.entries()].sort((a, b) => b[1].spent - a[1].spent || b[1].n - a[1].n).slice(0, 5);
  // Six months of totals, oldest first
  const trend = Array.from({ length: 6 }, (_, i) => {
    const [y, m] = month.split("-").map(Number);
    const k = monthKey(isoDate(new Date(y, m - 6 + i, 1)));
    return { k, spent: log.filter((x) => monthKey(x.day) === k).reduce((n, x) => n + (x.total ?? 0), 0) };
  });
  const maxTrend = Math.max(1, ...trend.map((t) => t.spent));

  return (
    <div className="col gap">
      <div className="toolbar">
        <button type="button" className="ghost" onClick={() => shift(-1)}>Previous month</button>
        <b className="range">{monthName(month)}</b>
        <button type="button" className="ghost" onClick={() => shift(1)}>Next month</button>
      </div>
      <div className="summary spend-summary">
        <div className="figure signal"><b>{money(spent)}</b><span>spent eating out</span></div>
        <div className="figure"><b>{list.length}</b><span>meals out</span></div>
        <div className="figure"><b>{priced.length ? money(spent / priced.length) : "–"}</b><span>per meal out</span></div>
        <div className="figure"><b>{plates ? money(spent / plates) : "–"}</b><span>per person</span></div>
        {cooked !== null && <div className="figure"><b>{cooked}</b><span>home-cooked meals planned</span></div>}
      </div>
      {list.length > priced.length && <p className="hint">{list.length - priced.length} {list.length - priced.length === 1 ? "meal has" : "meals have"} no total yet, so {list.length - priced.length === 1 ? "it isn't" : "they aren't"} counted in the money figures.</p>}

      <div className="two-col">
        <div className="panel">
          <h2>By how you ate</h2>
          {byKind.map((b) => (
            <div key={b.k} className="bar-row" title={`${OUT_KIND_LABEL[b.k]}: ${b.n} meals, ${money(b.spent)}`}>
              <span className="bar-label">{OUT_KIND_LABEL[b.k]} <small className="muted">{b.n}</small></span>
              <span className="bar"><span style={{ width: `${(b.spent / maxKind) * 100}%` }} /></span>
              <span className="mono bar-value">{money(b.spent)}</span>
            </div>
          ))}
          {tips > 0 && <p className="hint">Including {money(tips)} in tips.</p>}
        </div>
        <div className="panel">
          <h2>Where it went</h2>
          {top.length === 0 && <p className="muted small">Nothing logged this month.</p>}
          <ol className="top-spots">{top.map(([name, v]) => <li key={name}><span className="grow">{name}</span><small className="muted">{v.n}x</small><span className="mono">{money(v.spent)}</span></li>)}</ol>
        </div>
      </div>

      <div className="panel">
        <h2>Last six months</h2>
        <div className="trend" role="img" aria-label={trend.map((t) => `${monthName(t.k)}: ${money(t.spent)}`).join("; ")}>
          {trend.map((t) => (
            <div key={t.k} className={`trend-col${t.k === month ? " on" : ""}`} title={`${monthName(t.k)}: ${money(t.spent)}`}>
              <span className="mono trend-value">{t.spent ? money(t.spent).replace(/\.\d\d$/, "") : ""}</span>
              <span className="trend-bar" style={{ height: `${Math.max(2, (t.spent / maxTrend) * 100)}%` }} />
              <small>{new Date(`${t.k}-01T00:00:00`).toLocaleDateString(undefined, { month: "short" })}</small>
            </div>
          ))}
        </div>
      </div>
      <button type="button" className="ghost sm" onClick={() => ctx.saveCooking({ track_spending: false })}>Turn off spending tracking</button>
      <p className="hint">Turning it off hides amounts; anything already saved stays in your log.</p>
    </div>
  );
}
