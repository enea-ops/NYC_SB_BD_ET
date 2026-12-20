import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { QtyPick, findItem, splitQty } from "./AddItem";
import ItemSearch from "./ItemSearch";
import { formatAmount, formatQty, parseAmount, profileFor } from "../storeUnits";
import { invokeReader } from "./Receipts";

// Say what you've got (or need): "two pounds of ground beef, a dozen eggs and we're out of milk".
// The phone's own speech recognition does the listening (free, on the device or the phone maker's
// service); the words go to the pantry-reader function, which turns them into items to check.
// Where the browser has no speech recognition, the keyboard's microphone key does the same job.

type Recognition = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const Speech = (): (new () => Recognition) | null =>
  ((window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition
    ?? (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition) ?? null;

interface Heard { name: string; quantity: string; to: "pantry" | "list" }
interface Row { name: string; amount: string; unit: string | null; to: "pantry" | "list"; keep: boolean }

const MIC = "M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z M6 11.5a6 6 0 0 0 12 0 M12 17.5v3 M9 20.5h6";

export default function VoiceAdd({ ctx, page, onClose }: { ctx: Ctx; page: "pantry" | "list"; onClose: () => void }) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [noMic, setNoMic] = useState(() => !Speech());
  const rec = useRef<Recognition | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => rec.current?.abort(), []);

  function listen() {
    const S = Speech();
    if (!S) { setNoMic(true); box.current?.focus(); return; }
    if (listening) { rec.current?.stop(); return; }
    const r = new S();
    r.lang = "en-US"; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    r.onresult = (e) => {
      let done = "", now = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) done += t; else now += t;
      }
      if (done) setText((x) => `${x}${x && !x.endsWith(" ") ? " " : ""}${done.trim()}`);
      setInterim(now);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setNoMic(true);
        ctx.toast("The microphone isn't available here. Tap the box and use your keyboard's microphone instead.");
      } else if (e.error !== "no-speech" && e.error !== "aborted") ctx.toast("Didn't catch that. Try again, or type it.");
    };
    r.onend = () => { setListening(false); setInterim(""); };
    rec.current = r;
    try { r.start(); setListening(true); } catch { setNoMic(true); }
  }

  async function read() {
    rec.current?.stop();
    const said = `${text} ${interim}`.trim();
    if (!said) return;
    setBusy(true);
    try {
      const out = await invokeReader<{ items: Heard[] }>({ action: "voice", household_id: ctx.householdId, text: said, page });
      if (!out.items.length) { ctx.toast("No groceries in that. Try naming the items."); return; }
      setRows(out.items.map((h) => {
        const q = splitQty(h.quantity);
        return { name: h.name, amount: q.amount ? formatAmount(q.amount) : "", unit: q.unit, to: h.to, keep: true };
      }));
    } catch (e) { ctx.toast(errMsg(e)); } finally { setBusy(false); }
  }

  async function add() {
    const keep = (rows ?? []).filter((r) => r.keep && r.name.trim());
    setBusy(true);
    let pantry = 0, list = 0;
    for (const r of keep) {
      const ing = findItem(ctx, r.name);
      const amt = parseAmount(r.amount);
      const qty = amt ? formatQty(amt, r.unit ?? profileFor(ing).units[0]) : null;
      const { error } = r.to === "pantry"
        ? await supabase.rpc("add_to_pantry", { p_household: ctx.householdId, p_name: r.name.trim(), p_quantity: qty })
        : await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: r.name.trim(), p_quantity: qty, p_for_recipe: null, p_aisle: null });
      if (error) { ctx.toast(errMsg(error)); break; }
      if (r.to === "pantry") pantry++; else list++;
    }
    setBusy(false);
    const parts = [pantry && `${pantry} to the pantry`, list && `${list} to the market list`].filter(Boolean);
    if (parts.length) ctx.toast(`Added ${parts.join(" and ")}`);
    ctx.refresh(); setRows(null); setText(""); onClose();
  }

  const setRow = (i: number, p: Partial<Row>) => setRows((r) => r && r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  if (rows) {
    const n = rows.filter((r) => r.keep && r.name.trim()).length;
    return (
      <div className="panel voice">
        <div className="panel-head">
          <h2>Check what we heard</h2>
          <small>Fix anything, and pick where each one goes.</small>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="scan-row voice-row">
            <input type="checkbox" aria-label={`Add ${r.name}`} checked={r.keep} onChange={() => setRow(i, { keep: !r.keep })} />
            <ItemSearch items={ctx} label={`Item ${i + 1}`} value={r.name} onChange={(v) => setRow(i, { name: v })} />
            <QtyPick ing={findItem(ctx, r.name)} amount={r.amount} unit={r.unit} onAmount={(v) => setRow(i, { amount: v })} onUnit={(v) => setRow(i, { unit: v })} />
            <select aria-label="Where" value={r.to} onChange={(e) => setRow(i, { to: e.target.value as Row["to"] })}>
              <option value="pantry">Pantry</option>
              <option value="list">Market list</option>
            </select>
          </div>
        ))}
        <div className="row gap">
          <button type="button" className="primary" disabled={busy || !n} onClick={add}>{busy ? "Adding…" : `Add ${n}`}</button>
          <button type="button" className="ghost" onClick={() => setRows(null)}>Back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="panel voice">
      <div className="panel-head">
        <h2>{page === "list" ? "Say what you need" : "Say what you've got"}</h2>
        <button type="button" className="link small" onClick={onClose}>Close</button>
      </div>
      <p className="hint">{page === "list"
        ? "For example: “we need milk, two pounds of ground beef and a bag of spinach.”"
        : "For example: “I bought a dozen eggs, two pounds of chicken thighs and some limes. We're out of olive oil.”"}</p>
      {!noMic && (
        <button type="button" className={`mic${listening ? " on" : ""}`} aria-pressed={listening} onClick={listen}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={MIC} /></svg>
          <span>{listening ? "Listening… tap to stop" : text ? "Tap to say more" : "Tap and talk"}</span>
        </button>
      )}
      {noMic && <p className="small">Tap the box, then the microphone key on your keyboard, and say it.</p>}
      <textarea ref={box} rows={3} value={listening && interim ? `${text} ${interim}`.trim() : text} readOnly={listening}
        onChange={(e) => setText(e.target.value)} placeholder={noMic ? "Talk or type here" : "What you say shows up here. You can fix it before reading."} aria-label="What you said" />
      <div className="row gap">
        <button type="button" className="primary" disabled={busy || !`${text}${interim}`.trim()} onClick={read}>{busy ? "Working it out…" : "Turn into items"}</button>
        {text && <button type="button" className="ghost sm" onClick={() => setText("")}>Clear</button>}
      </div>
    </div>
  );
}
