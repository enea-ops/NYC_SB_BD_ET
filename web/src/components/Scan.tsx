import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import ItemSearch from "./ItemSearch";

// Big camera tiles at the top of Pantry and Market list, so scanning is the first thing you see.
export interface ScanTile { id: string; label: string; sub: string; icon: "barcode" | "camera" | "list" | "mic" | "receipt" | "book"; on?: boolean; busy?: string | null; onClick: () => void }

const ICONS: Record<ScanTile["icon"], string> = {
  barcode: "M4 7V5h3 M17 5h3v2 M20 17v2h-3 M7 19H4v-2 M7.5 8.5v7 M10 8.5v7 M12.5 8.5v7 M14.5 8.5v7 M16.5 8.5v7",
  camera: "M3.5 8h4l1.5-2.5h6L16.5 8h4v11h-17z M12 16.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5z",
  list: "M6 3.5h12v17H6z M9 8h6 M9 11.5h6 M9 15h4 M3.5 17.5l2 2 3.5-4",
  mic: "M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3z M6 11.5a6 6 0 0 0 12 0 M12 17.5v3 M9 20.5h6",
  book: "M4 5.5c2.5-1 5.5-1 8 .5 2.5-1.5 5.5-1.5 8-.5V19c-2.5-1-5.5-1-8 .5-2.5-1.5-5.5-1.5-8-.5z M12 6v13.5 M7 9h2.5 M7 12h2.5 M14.5 9H17 M14.5 12H17",
  receipt: "M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z M9 7.5h6 M9 11h6 M9 14.5h3.5",
};

export function ScanTiles({ tiles }: { tiles: ScanTile[] }) {
  return (
    <div className="scan-tiles" role="group" aria-label="Scan with your camera">
      {tiles.map((t) => (
        <button type="button" key={t.id} className={`scan-tile${t.on ? " on" : ""}`} aria-expanded={t.on} disabled={!!t.busy} onClick={t.onClick}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[t.icon]} /></svg>
          <span><b>{t.busy ?? t.label}</b><small>{t.sub}</small></span>
        </button>
      ))}
    </div>
  );
}

// The camera button in the top bar, on every page. Picks what to scan, then opens it on Pantry or Market list.
// Photos are picked here, inside the tap, because phones only open the camera from a tap.
export interface ScanRequest { kind: "barcode" | "photo" | "list" | "voice" | "recipe"; file?: File; files?: File[]; link?: string; at: number }

export function ScanMenu({ onPick }: { onPick: (r: ScanRequest) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLInputElement>(null);
  const recipeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  const pick = (kind: ScanRequest["kind"], file?: File) => { setOpen(false); onPick({ kind, file, at: Date.now() }); };
  const filed = (kind: "photo" | "list") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (f) pick(kind, f); else setOpen(false);
  };
  return (
    <div className="bell scan-menu" ref={box}>
      <button type="button" className="scan-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)} aria-label="Scan">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={ICONS.camera} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
        <span>Scan</span>
      </button>
      {open && (
        <div className="bell-panel scan-panel" role="menu" aria-label="Scan">
          <button type="button" role="menuitem" onClick={() => pick("barcode")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.barcode} /></svg>
            <span><b>Scan barcodes</b><small>Add packages to your pantry</small></span>
          </button>
          <button type="button" role="menuitem" onClick={() => photoRef.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.camera} /></svg>
            <span><b>Snap a receipt or the fridge</b><small>One photo adds everything in it</small></span>
          </button>
          <button type="button" role="menuitem" onClick={() => pick("voice")}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.mic} /></svg>
            <span><b>Say what you've got</b><small>Talk, and it goes in the pantry</small></span>
          </button>
          <button type="button" role="menuitem" onClick={() => listRef.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.list} /></svg>
            <span><b>Scan a shopping list</b><small>Paper, fridge note or a screenshot</small></span>
          </button>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={filed("photo")} />
          <button type="button" role="menuitem" onClick={() => recipeRef.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.book} /></svg>
            <span><b>Snap a cookbook page</b><small>Save the recipe to My recipes</small></span>
          </button>
          <input ref={listRef} type="file" accept="image/*" hidden onChange={filed("list")} />
          <input ref={recipeRef} type="file" accept="image/*" multiple hidden onChange={(e) => {
            const files = Array.from(e.target.files ?? []); e.target.value = "";
            setOpen(false);
            if (files.length) onPick({ kind: "recipe", files, at: Date.now() });
          }} />
        </div>
      )}
    </div>
  );
}

// Phone photos are often 3 to 12 MB, and iPhones save HEIC. Send a JPEG no wider than 2000px:
// plenty for handwriting and receipts, small enough to upload fast and for the AI to accept.
export async function shrinkPhoto(file: File, max = 2000): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 3_500_000 && /jpe?g|png|webp/.test(file.type)) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

// Upload a photo to the household's private folder and have the AI chef read it.
export async function readPhoto<T>(ctx: Ctx, file: File, action: "scan" | "scan_list" | "scan_label"): Promise<T> {
  return (await readPhotoAt<T>(ctx, file, action)).data;
}

// Same, and also says where the photo was saved (a bottle keeps its label photo).
export async function readPhotoAt<T>(ctx: Ctx, file: File, action: "scan" | "scan_list" | "scan_label"): Promise<{ data: T; path: string }> {
  const small = await shrinkPhoto(file);
  const path = `${ctx.householdId}/${Date.now()}-${small.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
  const up = await supabase.storage.from("receipts").upload(path, small, { contentType: small.type });
  if (up.error) throw up.error;
  const { data, error } = await supabase.functions.invoke("ai-chef", { body: { action, household_id: ctx.householdId, path } });
  if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
  return { data: data as T, path };
}

interface ListLine { name: string; quantity: string; wrote: string; crossed_off: boolean }
interface Row { name: string; quantity: string; wrote: string; keep: boolean; note: string | null }

// Scan a shopping list: a photo of a paper list, a fridge note or a screenshot of a notes app.
// You check what it read, then everything goes on the market list in one tap.
export function ListScan({ ctx, onList, file, onClose }: { ctx: Ctx; onList: Set<string>; file?: File; onClose: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);

  async function read(file: File) {
    setBusy("Reading your list…"); setRows(null);
    setPreview((p) => { if (p) URL.revokeObjectURL(p); return URL.createObjectURL(file); });
    try {
      const out = await readPhoto<{ items: ListLine[] }>(ctx, file, "scan_list");
      const seen = new Set<string>();
      const lines = out.items.filter((l) => l.name.trim()).map((l): Row => {
        const name = l.name.trim().toLowerCase();
        const dup = seen.has(name); seen.add(name);
        const note = l.crossed_off ? "Crossed off" : onList.has(name) ? "Already on your list" : dup ? "Listed twice" : null;
        return { name, quantity: l.quantity.trim(), wrote: l.wrote.trim(), keep: !note, note };
      });
      if (!lines.length) ctx.toast("Couldn’t find a shopping list in that picture. Try again with the whole list in frame and good light.");
      setRows(lines.length ? lines : null);
    } catch (e) { ctx.toast(errMsg(e)); } finally {
      setBusy(null);
      if (camRef.current) camRef.current.value = "";
      if (pickRef.current) pickRef.current.value = "";
    }
  }

  // A photo picked from the top bar's Scan button: read it straight away.
  useEffect(() => { if (file) read(file); }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addAll() {
    const keep = (rows ?? []).filter((r) => r.keep && r.name.trim());
    setBusy("Adding…");
    let n = 0;
    for (const r of keep) {
      const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: r.name.trim(), p_quantity: r.quantity.trim() || null, p_aisle: null });
      if (error) { ctx.toast(errMsg(error)); break; }
      n++;
    }
    setBusy(null);
    if (n) ctx.toast(`Added ${n} item${n === 1 ? "" : "s"} from your list`);
    ctx.refresh();
    if (n === keep.length) close();
  }

  function close() { if (preview) URL.revokeObjectURL(preview); onClose(); }
  const setRow = (i: number, p: Partial<Row>) => setRows((s) => s && s.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const picked = (rows ?? []).filter((r) => r.keep && r.name.trim()).length;

  return (
    <div className="panel scanner list-scan" role="region" aria-label="Scan a shopping list">
      <div className="scanner-head">
        <div className="grow">
          <h2>Scan a shopping list</h2>
          <small className="muted">Take a photo of a paper list, a note on the fridge or a whiteboard, or pick a screenshot of a list from another app. Handwriting is fine.</small>
        </div>
        <button type="button" className="sm" onClick={close}>Close</button>
      </div>

      <div className="row gap wrap">
        <button type="button" className="primary" disabled={!!busy} onClick={() => camRef.current?.click()}>{rows ? "Take another photo" : "Take a photo"}</button>
        <button type="button" disabled={!!busy} onClick={() => pickRef.current?.click()}>Choose a picture or screenshot</button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
        <input ref={pickRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
      </div>

      {busy && <p className="muted" role="status">{busy}</p>}

      {rows && (
        <div className="list-scan-review">
          {preview && <img className="list-scan-photo" src={preview} alt="Your list" />}
          <div className="col gap">
            <p className="hint">Here’s what we read. Fix anything that’s off and untick what you don’t need.</p>
            <ul className="list-scan-rows">
              {rows.map((r, i) => (
                <li key={i} className={r.keep ? "" : "off"}>
                  <input type="checkbox" checked={r.keep} aria-label={`Add ${r.name || "this item"}`} onChange={(e) => setRow(i, { keep: e.target.checked })} />
                  <div className="grow">
                    <ItemSearch items={ctx} label="Item" placeholder="Item" value={r.name} onChange={(v) => setRow(i, { name: v })} />
                    {(r.wrote && r.wrote.toLowerCase() !== r.name) || r.note
                      ? <small className="muted">{r.wrote && r.wrote.toLowerCase() !== r.name ? `You wrote “${r.wrote}”` : ""}{r.wrote && r.wrote.toLowerCase() !== r.name && r.note ? ". " : ""}{r.note ?? ""}</small>
                      : null}
                  </div>
                  <input className="list-scan-qty" value={r.quantity} placeholder="How much" aria-label={`How much ${r.name}`} maxLength={40} onChange={(e) => setRow(i, { quantity: e.target.value })} />
                  <button type="button" className="ghost sm" aria-label={`Remove ${r.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>
                </li>
              ))}
            </ul>
            <div className="row gap wrap">
              <button type="button" className="sm" onClick={() => setRows([...rows, { name: "", quantity: "", wrote: "", keep: true, note: null }])}>Add a missed item</button>
            </div>
            <div className="row gap wrap">
              <button type="button" className="primary" disabled={!picked || !!busy} onClick={addAll}>Add {picked} to market list</button>
              <button type="button" className="ghost" onClick={close}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
