import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { QtyPick, findItem, splitQty } from "./AddItem";
import ItemSearch from "./ItemSearch";
import { formatAmount, formatQty, parseAmount, profileFor } from "../storeUnits";
import { shrinkPhoto } from "./Scan";
import { receiptAddress } from "../alerts";
import { toCents } from "../savings";
import { PriceInput } from "./Savings";

// Receipts: paste an order email, upload a receipt photo, screenshot or PDF, or forward e-receipts to the
// household's own address. Each one is read by the pantry-reader Edge Function and checked by a person
// before anything goes in the pantry. Corrections teach it what each store's receipts call things.

export interface ReadItem { wrote: string; name: string; quantity: string; category: string; shelf_life_days: number; brand: string; price?: number }
export interface ReadReceipt { is_receipt: boolean; store: string; purchased_on: string; items: ReadItem[] }
interface InboxRow {
  id: string; store: string | null; sender: string | null; subject: string | null; purchased_on: string | null;
  items: ReadItem[]; note: string | null; created_at: string;
}

export async function invokeReader<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("pantry-reader", { body });
  if (error) throw new Error((await error.context?.json?.().catch(() => null))?.error ?? error.message);
  return data as T;
}

function fileToBase64(f: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(",")[1] ?? "");
    r.onerror = () => fail(r.error);
    r.readAsDataURL(f);
  });
}
const dateLabel = (iso: string | null) => (iso ? new Date(iso.slice(0, 10) + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

/** Pantry > Add a receipt: paste, upload, or the forwarding address. */
export function ReceiptPanel({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const [how, setHow] = useState<"paste" | "file" | "email">("paste");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [read, setRead] = useState<ReadReceipt | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function readText() {
    setBusy("Reading your receipt…");
    try { show(await invokeReader<ReadReceipt>({ action: "receipt", household_id: ctx.householdId, text })); }
    catch (e) { ctx.toast(errMsg(e)); } finally { setBusy(null); }
  }
  async function readFile(f: File) {
    setBusy(f.type === "application/pdf" ? "Reading the PDF…" : "Reading the picture…");
    try {
      const small = f.type === "application/pdf" ? f : await shrinkPhoto(f);
      if (small.size > 10 * 1024 * 1024) throw new Error("That file is too big. Try one under 10 MB.");
      show(await invokeReader<ReadReceipt>({ action: "receipt", household_id: ctx.householdId, file: await fileToBase64(small), media_type: small.type || "image/jpeg" }));
    } catch (e) { ctx.toast(errMsg(e)); } finally { setBusy(null); if (fileRef.current) fileRef.current.value = ""; }
  }
  function show(r: ReadReceipt) {
    if (!r.is_receipt || !r.items.length) { ctx.toast("We couldn't find groceries in that. Try the whole receipt or order email."); return; }
    setRead(r);
  }

  if (read) return <ReceiptReview ctx={ctx} receipt={read} onDone={() => { setRead(null); setText(""); onClose(); }} onCancel={() => setRead(null)} />;

  return (
    <div className="panel receipts">
      <div className="panel-head">
        <h2>Add a receipt</h2>
        <button type="button" className="link small" onClick={onClose}>Close</button>
      </div>
      <div className="seg" role="tablist" aria-label="How">
        {([["paste", "Paste an order email"], ["file", "Photo, screenshot or PDF"], ["email", "Forward by email"]] as const).map(([id, label]) => (
          <button type="button" key={id} role="tab" aria-selected={how === id} className={how === id ? "on" : ""} onClick={() => setHow(id)}>{label}</button>
        ))}
      </div>

      {how === "paste" && (
        <div className="col gap">
          <p className="hint">Open the receipt or order email from Instacart, Walmart, Amazon, Whole Foods, Costco, Target or any store, select all, copy, and paste it here.</p>
          <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the receipt or order email" aria-label="Receipt text" />
          <div className="row gap">
            <button type="button" className="primary" disabled={!!busy || text.trim().length < 10} onClick={readText}>{busy ?? "Read it"}</button>
          </div>
        </div>
      )}

      {how === "file" && (
        <div className="col gap">
          <p className="hint">A photo of a paper receipt, a screenshot of an order in a store's app, or a PDF receipt.</p>
          <input ref={fileRef} type="file" accept="image/*,application/pdf" hidden onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} />
          <div className="row gap"><button type="button" className="primary" disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy ?? "Choose a photo or file"}</button></div>
        </div>
      )}

      {how === "email" && <ForwardAddress ctx={ctx} />}
    </div>
  );
}

function ForwardAddress({ ctx }: { ctx: Ctx }) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    supabase.from("households").select("receipt_code").eq("id", ctx.householdId).maybeSingle()
      .then(({ data }) => setCode((data?.receipt_code as string | undefined) ?? null));
  }, [ctx.householdId]);
  const address = code ? receiptAddress(code) : null;
  async function copy() {
    if (!address) return;
    try { await navigator.clipboard.writeText(address); ctx.toast("Address copied"); } catch { ctx.toast("Couldn't copy. Press and hold the address to copy it."); }
  }
  async function reset() {
    const { data, error } = await supabase.rpc("reset_receipt_code", { p_household: ctx.householdId });
    if (error) return ctx.toast(errMsg(error));
    setCode(data as string); ctx.toast("New address made. The old one no longer works.");
  }
  if (!address) {
    return (
      <div className="col gap">
        <p className="small">Soon each household gets its own address to forward e-receipts to, and they'll show up here ready to check. It switches on when Tote &amp; Table's email moves to its own domain.</p>
        <p className="hint">Until then, open the receipt email, copy it, and use Paste an order email.</p>
      </div>
    );
  }
  return (
    <div className="col gap">
      <p className="small">Forward e-receipts and order emails to your household's own address. They show up at the top of your pantry for someone to check, and everyone in the household gets a heads-up.</p>
      <div className="row gap wrap">
        <code className="receipt-address">{address}</code>
        <button type="button" className="sm" onClick={copy}>Copy</button>
      </div>
      <p className="hint">Tip: in Gmail, make a filter for emails from your stores (for example from:instacart.com) and choose "Forward it to" this address. Gmail first sends a confirmation email; it will show up here so you can read the code.</p>
      <p className="hint">Only forward from your own account. Anything sent here waits for someone in your household to check it; nothing is added on its own. <button type="button" className="link small" onClick={reset}>Make a new address</button> if it gets out.</p>
    </div>
  );
}

interface Row { wrote: string; name: string; amount: string; unit: string | null; brand: string; shelf_life_days: number; price: string; keep: boolean }
const toRows = (items: ReadItem[]): Row[] => items.map((i) => {
  const q = splitQty(i.quantity);
  return { wrote: i.wrote, name: i.name, amount: q.amount ? formatAmount(q.amount) : "", unit: q.unit, brand: i.brand, shelf_life_days: i.shelf_life_days,
    price: i.price && i.price > 0 ? i.price.toFixed(2) : "", keep: true };
});

/** Check what a receipt said, fix anything, then add it all to the pantry. */
export function ReceiptReview({ ctx, receipt, inboxId, onDone, onCancel }: {
  ctx: Ctx; receipt: { store: string | null; purchased_on: string | null; items: ReadItem[] }; inboxId?: string; onDone: () => void; onCancel: () => void;
}) {
  const [store, setStore] = useState(receipt.store ?? "");
  const [rows, setRows] = useState<Row[]>(() => toRows(receipt.items));
  const [busy, setBusy] = useState(false);
  const setRow = (i: number, p: Partial<Row>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const keep = rows.filter((r) => r.keep && r.name.trim());

  async function add() {
    setBusy(true);
    const items = keep.map((r) => {
      const ing = findItem(ctx, r.name);
      const amt = parseAmount(r.amount);
      return { name: r.name.trim().toLowerCase(), quantity: amt ? formatQty(amt, r.unit ?? profileFor(ing).units[0]) : "",
        wrote: r.wrote, brand: r.brand, shelf_life_days: r.shelf_life_days || null, price_cents: toCents(r.price) };
    });
    const { data, error } = await supabase.rpc("add_receipt_items", { p_household: ctx.householdId, p_store: store, p_items: items, p_inbox: inboxId ?? null });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Added ${data} item${data === 1 ? "" : "s"}${store ? ` from ${store}` : ""}`);
    ctx.refresh(); onDone();
  }

  return (
    <div className="panel receipts">
      <div className="panel-head">
        <h2>Check this receipt</h2>
        <small>Fix any names, amounts or prices and untick anything that didn't come home. Your fixes are remembered for this store, and prices count toward the food you use up.</small>
      </div>
      <label className="field">Store<input value={store} onChange={(e) => setStore(e.target.value)} placeholder="e.g. Trader Joe's" maxLength={60} /></label>
      {receipt.purchased_on && <p className="hint">Bought {dateLabel(receipt.purchased_on)}. Use-by dates count from today; tap a date in the pantry to fix one.</p>}
      {rows.map((r, i) => {
        const ing = findItem(ctx, r.name);
        return (
          <div key={i} className="receipt-row">
            <div className="scan-row">
              <input type="checkbox" aria-label={`Add ${r.name}`} checked={r.keep} onChange={() => setRow(i, { keep: !r.keep })} />
              <ItemSearch items={ctx} label={`Item ${i + 1}`} value={r.name} onChange={(v) => setRow(i, { name: v })} />
              <QtyPick ing={ing} amount={r.amount} unit={r.unit} onAmount={(v) => setRow(i, { amount: v })} onUnit={(v) => setRow(i, { unit: v })} />
              <PriceInput value={r.price} label={`Price of ${r.name || `item ${i + 1}`}`} onChange={(v) => setRow(i, { price: v })} />
              <button type="button" className="ghost sm" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.name}`}>Remove</button>
            </div>
            {(r.wrote && r.wrote.toLowerCase() !== r.name.toLowerCase()) || r.brand
              ? <small className="muted receipt-wrote">{r.wrote && r.wrote.toLowerCase() !== r.name.toLowerCase() ? <>Receipt says “{r.wrote}”</> : null}{r.brand ? <>{r.wrote && r.wrote.toLowerCase() !== r.name.toLowerCase() ? ", " : ""}brand {r.brand}</> : null}</small>
              : null}
          </div>
        );
      })}
      <div className="row gap">
        <button type="button" className="sm" onClick={() => setRows([...rows, { wrote: "", name: "", amount: "", unit: null, brand: "", shelf_life_days: 0, price: "", keep: true }])}>Add a missed item</button>
      </div>
      <div className="row gap">
        <button type="button" className="primary" disabled={busy || !keep.length} onClick={add}>{busy ? "Adding…" : `Add ${keep.length} to pantry`}</button>
        <button type="button" className="ghost" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Forwarded receipts waiting for someone to check them, at the top of the pantry. */
export function ReceiptInbox({ ctx }: { ctx: Ctx }) {
  const [rows, setRows] = useState<InboxRow[]>([]);
  const [open, setOpen] = useState<InboxRow | null>(null);
  const load = () => supabase.from("receipt_inbox").select("id, store, sender, subject, purchased_on, items, note, created_at")
    .eq("household_id", ctx.householdId).eq("status", "new").order("created_at", { ascending: false }).limit(20)
    .then(({ data }) => setRows((data ?? []) as InboxRow[]));
  useEffect(() => { load(); }, [ctx.householdId, ctx.version]); // eslint-disable-line react-hooks/exhaustive-deps

  async function dismiss(r: InboxRow) {
    const { error } = await supabase.from("receipt_inbox").update({ status: "dismissed", done_at: new Date().toISOString() }).eq("id", r.id);
    if (error) return ctx.toast(errMsg(error));
    setRows((x) => x.filter((y) => y.id !== r.id));
  }

  if (open) return <ReceiptReview ctx={ctx} receipt={open} inboxId={open.id} onDone={() => { setOpen(null); load(); }} onCancel={() => setOpen(null)} />;
  if (!rows.length) return null;
  return (
    <div className="panel receipt-inbox" id="receipts">
      <div className="panel-head">
        <h2>Receipts to add</h2>
        <small>Forwarded to your household's receipts address</small>
      </div>
      <ul className="inbox-list">
        {rows.map((r) => (
          <li key={r.id}>
            {r.items.length ? (
              <>
                <span className="grow">
                  <b>{r.store || "A receipt"}</b> <span className="muted small">{r.items.length} item{r.items.length === 1 ? "" : "s"}, {dateLabel(r.purchased_on ?? r.created_at)}</span>
                  <br /><small className="muted">{r.items.slice(0, 5).map((i) => i.name).join(", ")}{r.items.length > 5 ? "…" : ""}</small>
                </span>
                <button type="button" className="primary sm" onClick={() => setOpen(r)}>Check and add</button>
              </>
            ) : (
              <span className="grow">
                <b>{r.subject || "An email"}</b> <span className="muted small">from {r.sender || "someone"}, {dateLabel(r.created_at)}</span>
                <br /><small className="muted">This doesn't look like a grocery receipt.</small>
                {r.note && <details><summary className="small">Read it</summary><pre className="inbox-note">{r.note}</pre></details>}
              </span>
            )}
            <button type="button" className="ghost sm" onClick={() => dismiss(r)}>Dismiss</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
