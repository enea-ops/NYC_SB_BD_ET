import { useEffect, useMemo, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { useAlcoholFree, AGE_NOTE } from "../drinks";
import { checkDigitOk, getDetector, lookUp, normalizeBarcode } from "../barcode";
import {
  FAMILY_LABEL, STATUS_LABEL, average, guessKind, parseSizeMl, stars, useBottleLookups, useOver21,
  type Bottle, type BottleKind, type DirHit, type Family, type LabelRead, type Status, type Tasting,
} from "../bottles";
import { Camera } from "./BarcodeScanner";
import { readPhotoAt } from "./Scan";
import { PageHead } from "./Figure";
import Who from "./Who";

type Show = "mine" | "directory";
type Filter = "on_hand" | "wishlist" | "finished" | "all";
type Adding = null | "barcode" | "label" | "search" | "form";

// A bottle being added or edited. Numbers are kept as text while typing.
interface Draft {
  id?: string; product_id: number | null; name: string; producer: string; kind: string; style: string;
  vintage: string; age_years: string; region: string; country: string; size_ml: string; abv: string; barcode: string;
  status: Status; quantity: string; price: string; bought_where: string; bought_on: string; notes: string; label_photo: string | null;
  // Where the details came from, said on the form
  from?: string;
}

const blank = (status: Status = "have"): Draft => ({
  product_id: null, name: "", producer: "", kind: "red_wine", style: "", vintage: "", age_years: "", region: "", country: "",
  size_ml: "750", abv: "", barcode: "", status, quantity: "1", price: "", bought_where: "", bought_on: "", notes: "", label_photo: null,
});

const txt = (v: unknown) => (v == null ? "" : String(v));

function toDraft(b: Bottle): Draft {
  return {
    id: b.id, product_id: b.product_id, name: b.name, producer: txt(b.producer), kind: b.kind, style: txt(b.style),
    vintage: txt(b.vintage), age_years: txt(b.age_years), region: txt(b.region), country: txt(b.country), size_ml: txt(b.size_ml),
    abv: txt(b.abv), barcode: txt(b.barcode), status: b.status, quantity: txt(b.quantity),
    price: b.price_cents == null ? "" : (b.price_cents / 100).toFixed(2), bought_where: txt(b.bought_where), bought_on: txt(b.bought_on),
    notes: txt(b.notes), label_photo: b.label_photo,
  };
}

// Bottles: the wine, spirits, beer and cider your household keeps, with tasting notes and ratings.
// Add one by scanning its barcode, snapping its label, finding it in the directory, or typing it in.
export default function Bottles({ ctx }: { ctx: Ctx }) {
  const [alcoholFree, setAlcoholFree] = useAlcoholFree();
  const [over21, confirm21] = useOver21();
  const { kinds, sources } = useBottleLookups();
  const [show, setShow] = useState<Show>("mine");
  const [rows, setRows] = useState<Bottle[] | null>(null);
  const [filter, setFilter] = useState<Filter>("on_hand");
  const [family, setFamily] = useState<Family | null>(null);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState<Adding>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const labelRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (alcoholFree || !over21) return;
    let stale = false;
    supabase.from("household_bottles").select("*, bottle_tastings(*)").eq("household_id", ctx.householdId)
      .order("updated_at", { ascending: false })
      .then(({ data, error }) => {
        if (stale) return;
        if (error) ctx.toast(errMsg(error));
        setRows((data ?? []) as Bottle[]);
      });
    return () => { stale = true; };
  }, [ctx.householdId, ctx.version, alcoholFree, over21]); // eslint-disable-line react-hooks/exhaustive-deps

  const kindOf = useMemo(() => new Map(kinds.map((k) => [k.slug, k])), [kinds]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter((b) => {
      if (filter === "on_hand" && !(b.status === "have" || b.status === "open")) return false;
      if (filter === "wishlist" && b.status !== "wishlist") return false;
      if (filter === "finished" && b.status !== "finished") return false;
      if (family && kindOf.get(b.kind)?.family !== family) return false;
      if (q && ![b.name, b.producer, b.style, b.region, b.country, kindOf.get(b.kind)?.label, b.notes]
        .some((x) => x?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [rows, filter, family, query, kindOf]);

  if (alcoholFree) {
    return (
      <section className="bottles">
        <PageHead title="Bottles" lede="Wine, spirits, beer and cider you keep, with your notes and ratings" figure="drinks" tint="sat" />
        <div className="empty">
          <p>Bottles is for wine, beer and spirits, and you have Alcohol-free only turned on.</p>
          <button type="button" onClick={() => setAlcoholFree(false)}>Turn off Alcohol-free only</button>
        </div>
      </section>
    );
  }

  if (!over21) {
    return (
      <section className="bottles">
        <PageHead title="Bottles" lede="Wine, spirits, beer and cider you keep, with your notes and ratings" figure="drinks" tint="sat" />
        <div className="panel age-check">
          <h2>Are you 21 or older?</h2>
          <p>Bottles keeps track of wine, beer and spirits, so it’s for adults 21 and over.</p>
          <div className="row gap">
            <button type="button" className="primary" onClick={confirm21}>Yes, I’m 21 or older</button>
            <button type="button" onClick={() => setAlcoholFree(true)}>No, show alcohol-free drinks only</button>
          </div>
        </div>
      </section>
    );
  }

  const onHand = (rows ?? []).filter((b) => b.status === "have" || b.status === "open").reduce((n, b) => n + Math.max(1, b.quantity), 0);
  const rated = (rows ?? []).filter((b) => average(b.bottle_tastings) != null).length;

  function start(a: Adding, d?: Draft) {
    setOpenId(null);
    setAdding(a);
    setDraft(d ?? null);
  }

  // A barcode from the camera, a photo or typed in: this household's bottles first, then the directory, then Open Food Facts.
  async function fromBarcode(raw: string) {
    const code = normalizeBarcode(raw);
    if (!code) return ctx.toast("That barcode should be 8 to 14 digits");
    if (!checkDigitOk(code)) return ctx.toast("Those numbers don’t add up. Check the digits under the barcode and try again.");
    const mine = (rows ?? []).find((b) => b.barcode === code);
    if (mine) { ctx.toast("You already have this one. Here it is."); setAdding(null); setOpenId(mine.id); return; }
    setBusy("Looking up that bottle…");
    try {
      const { data: dir } = await supabase.from("bottle_products").select("*, bottle_producers(name,country,region)").eq("barcode", code).limit(1).maybeSingle();
      if (dir) {
        const p = (dir as { bottle_producers: { name: string; country: string | null; region: string | null } | null }).bottle_producers;
        start("form", { ...blank(), product_id: dir.id, name: dir.name, producer: p?.name ?? "", kind: dir.kind, size_ml: txt(dir.size_ml),
          abv: dir.proof == null ? "" : String(Number(dir.proof) / 2), age_years: txt(dir.age_years), country: p?.country ?? "", region: p?.region ?? "",
          barcode: code, from: "Found in the bottle directory" });
        return;
      }
      const off = await lookUp(ctx.householdId, code);
      if (off.found && off.name) {
        start("form", { ...blank(), name: off.name, producer: off.brand ?? "", kind: guessKind(`${off.name} ${off.categories.join(" ")}`) ?? "red_wine",
          size_ml: txt(parseSizeMl(off.size) ?? 750), barcode: code, from: "Found on Open Food Facts. Check the details, they’re added by volunteers." });
      } else {
        start("form", { ...blank(), barcode: code, from: "That barcode isn’t in any list we use yet. Type in what it is, or snap the label." });
      }
    } catch (e) {
      ctx.toast(errMsg(e));
      start("form", { ...blank(), barcode: code });
    } finally { setBusy(null); }
  }

  // A photo of the front label, read by the AI chef
  async function fromLabel(file: File) {
    setOpenId(null); setAdding("label"); setBusy("Reading the label…");
    try {
      const { data: l, path } = await readPhotoAt<LabelRead>(ctx, file, "scan_label");
      if (!l.is_label) { ctx.toast("Couldn’t find a bottle label in that picture. Try again with the front label filling the frame."); setAdding(null); return; }
      start("form", { ...blank(), name: l.name || l.producer, producer: l.producer, kind: kindOf.has(l.kind) ? l.kind : "other", style: l.style,
        vintage: txt(l.vintage), age_years: txt(l.age_years), region: l.region, country: l.country, abv: txt(l.abv),
        size_ml: txt(l.size_ml ?? 750), label_photo: path, from: "Read from your label photo. Check it before you save." });
    } catch (e) { ctx.toast(errMsg(e)); setAdding(null); } finally {
      setBusy(null);
      if (labelRef.current) labelRef.current.value = "";
    }
  }

  const open = (rows ?? []).find((b) => b.id === openId) ?? null;
  const shownSources = sources.filter((s) => s.id !== "tote-and-table");

  return (
    <section className="bottles">
      <PageHead title="Bottles" lede="Wine, spirits, beer and cider you keep, with your notes and ratings" figure="drinks" tint="sat">
        <div className="summary">
          <div className="figure signal"><b>{onHand}</b><span>on hand</span></div>
          <div className="figure"><b>{rated}</b><span>rated</span></div>
        </div>
      </PageHead>

      <div className="seg" role="group" aria-label="Show">
        <button type="button" className={show === "mine" ? "on" : ""} aria-pressed={show === "mine"} onClick={() => setShow("mine")}>My bottles</button>
        <button type="button" className={show === "directory" ? "on" : ""} aria-pressed={show === "directory"} onClick={() => { setShow("directory"); setAdding(null); }}>Directory</button>
      </div>

      {show === "mine" && (
        <>
          <div className="bottle-add" role="group" aria-label="Add a bottle">
            <button type="button" className={adding === "barcode" ? "on" : ""} onClick={() => start(adding === "barcode" ? null : "barcode")}>
              <b>Scan the barcode</b><small>On the back label</small>
            </button>
            <button type="button" className={adding === "label" ? "on" : ""} disabled={!!busy} onClick={() => labelRef.current?.click()}>
              <b>{adding === "label" && busy ? busy : "Snap the label"}</b><small>Reads the name, year and region</small>
            </button>
            <button type="button" className={adding === "search" ? "on" : ""} onClick={() => start(adding === "search" ? null : "search")}>
              <b>Find it</b><small>Search the directory</small>
            </button>
            <button type="button" className={adding === "form" && !draft?.id ? "on" : ""} onClick={() => start("form", blank())}>
              <b>Type it in</b><small>Any bottle at all</small>
            </button>
            <input ref={labelRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && fromLabel(e.target.files[0])} />
          </div>

          {adding === "barcode" && <BarcodeAdd onCode={fromBarcode} busy={busy} onClose={() => setAdding(null)} toast={ctx.toast} />}
          {adding === "search" && (
            <DirectorySearch kinds={kinds} pickLabel="Add"
              onPick={(h) => start("form", fromHit(h))}
              onWish={(h) => start("form", { ...fromHit(h), status: "wishlist" })} />
          )}
          {adding === "form" && draft && (
            <BottleForm ctx={ctx} kinds={kinds} draft={draft} onDone={(id) => { setAdding(null); setDraft(null); ctx.refresh(); if (id) setOpenId(id); }}
              onCancel={() => { setAdding(null); setDraft(null); }} />
          )}

          <p className="note">{AGE_NOTE}</p>

          <div className="row gap search-row">
            <input className="grow" type="search" aria-label="Search your bottles" placeholder="Search your bottles" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="filters">
            <div className="chips" role="group" aria-label="Which bottles">
              {([["on_hand", "On hand"], ["wishlist", "Want to try"], ["finished", "Finished"], ["all", "All"]] as [Filter, string][]).map(([f, l]) => (
                <button type="button" key={f} className={filter === f ? "chip on" : "chip"} aria-pressed={filter === f} onClick={() => setFilter(f)}>{l}</button>
              ))}
            </div>
            <div className="chips" role="group" aria-label="Kind">
              <button type="button" className={!family ? "chip on" : "chip"} aria-pressed={!family} onClick={() => setFamily(null)}>Everything</button>
              {(Object.keys(FAMILY_LABEL) as Family[]).map((f) => (
                <button type="button" key={f} className={family === f ? "chip on" : "chip"} aria-pressed={family === f} onClick={() => setFamily(f)}>{FAMILY_LABEL[f]}</button>
              ))}
            </div>
          </div>

          {rows !== null && list.length === 0 && (
            <div className="empty">
              <p>{rows.length === 0
                ? "No bottles yet. Scan a barcode, snap a label, or type one in to start your shelf. Add bottles you want to try to your wish list too."
                : "No bottles match. Try another filter or clear the search."}</p>
            </div>
          )}

          <ul className="bottle-list">
            {list.map((b) => {
              const avg = average(b.bottle_tastings);
              const k = kindOf.get(b.kind);
              const isOpen = openId === b.id;
              return (
                <li key={b.id} className={`panel bottle${isOpen ? " open" : ""}`}>
                  <button type="button" className="bottle-row" aria-expanded={isOpen} onClick={() => { setOpenId(isOpen ? null : b.id); setAdding(null); }}>
                    <span className="grow">
                      <b>{b.name}{b.vintage ? ` ${b.vintage}` : ""}</b>
                      <small className="muted">{[b.producer && b.producer !== b.name ? b.producer : null, k?.label, b.age_years ? `${b.age_years} years` : null, b.region || b.country].filter(Boolean).join(" · ")}</small>
                    </span>
                    {avg != null && <span className="stars" aria-label={`Rated ${avg.toFixed(1)} of 5`}>{stars(Math.round(avg * 2) / 2)}<small className="mono"> {avg.toFixed(1)}</small></span>}
                    <span className={`pill status-${b.status}`}>{STATUS_LABEL[b.status]}{b.quantity > 1 && b.status !== "finished" && b.status !== "wishlist" ? ` · ${b.quantity}` : ""}</span>
                    <Who people={ctx.people} id={b.added_by} />
                  </button>
                  {isOpen && open && <BottleDetail ctx={ctx} kinds={kinds} bottle={open} onClose={() => setOpenId(null)} />}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {show === "directory" && (
        <>
          <p className="hint">Wineries, distilleries, brands and bottles from open lists anyone can use. Find a bottle to add it to your shelf or your wish list.</p>
          <DirectorySearch kinds={kinds} pickLabel="Add to my bottles"
            onPick={(h) => { setShow("mine"); start("form", fromHit(h)); }}
            onWish={(h) => { setShow("mine"); start("form", { ...fromHit(h), status: "wishlist" }); }} />
          <div className="credits small muted">
            <p><b>Where this comes from</b></p>
            <ul>
              {shownSources.map((s) => (
                <li key={s.id}>{s.credit} {s.url && <a href={s.url} target="_blank" rel="noreferrer">Source</a>}</li>
              ))}
            </ul>
            <p>Tote &amp; Table isn’t affiliated with any winery, distillery, brewery or brand listed.</p>
          </div>
        </>
      )}
    </section>
  );
}

function fromHit(h: DirHit): Draft {
  const d = blank();
  if (h.kind_of === "producer") {
    return { ...d, producer: h.name, kind: h.family === "spirit" ? "other_spirit" : h.family === "beer_cider" ? "beer" : "red_wine",
      country: txt(h.country), region: txt(h.region), from: `${h.name} is in the directory. Add which of their bottles this is.` };
  }
  return { ...d, product_id: h.id, name: h.name, producer: txt(h.producer), kind: h.kind ?? "other", size_ml: txt(h.size_ml ?? 750),
    abv: h.proof == null ? "" : String(Number(h.proof) / 2), age_years: txt(h.age_years), barcode: txt(h.barcode),
    country: txt(h.country), region: txt(h.region), from: "From the bottle directory" };
}

function BarcodeAdd({ onCode, busy, onClose, toast }: { onCode: (c: string) => void; busy: string | null; onClose: () => void; toast: (m: string) => void }) {
  const [camError, setCamError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);
  async function fromPhoto(file: File) {
    try {
      const det = await getDetector();
      const hits = await det.detect(await createImageBitmap(file));
      if (!hits.length) toast("No barcode found in that photo. Get closer so the barcode fills most of the picture, or type the numbers.");
      else onCode(hits[0].rawValue);
    } catch (e) { toast(errMsg(e)); } finally { if (photoRef.current) photoRef.current.value = ""; }
  }
  return (
    <div className="panel scanner" role="region" aria-label="Scan a bottle barcode">
      <div className="scanner-head">
        <div className="grow">
          <h2>Scan a bottle’s barcode</h2>
          <small className="muted">It’s usually on the back label, near the bottom.</small>
        </div>
        <button type="button" className="sm" onClick={onClose}>Close</button>
      </div>
      {busy ? <p className="muted" role="status">{busy}</p> : (
        <>
          {!camError && <Camera skip={null} onCode={onCode} onError={setCamError} />}
          {camError && <p className="hint">{camError}</p>}
          <div className="scan-other">
            <button type="button" className="sm" onClick={() => photoRef.current?.click()}>Take a photo of the barcode</button>
            <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
            <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) onCode(typed); }}>
              <input inputMode="numeric" autoComplete="off" aria-label="Barcode numbers" placeholder="Or type the numbers under the barcode"
                value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^\d ]/g, ""))} />
              <button type="submit" className="sm" disabled={typed.replace(/\D/g, "").length < 8}>Look up</button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

function DirectorySearch({ kinds, pickLabel, onPick, onWish }: { kinds: BottleKind[]; pickLabel: string; onPick: (h: DirHit) => void; onWish: (h: DirHit) => void }) {
  const [query, setQuery] = useState("");
  const [family, setFamily] = useState<Family | null>(null);
  const [hits, setHits] = useState<DirHit[] | null>(null);
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setHits(null); return; }
    let stale = false;
    const t = setTimeout(() => {
      supabase.rpc("search_bottle_directory", { p_query: q, p_family: family, p_limit: 30 }).then(({ data }) => { if (!stale) setHits((data ?? []) as DirHit[]); });
    }, 250);
    return () => { stale = true; clearTimeout(t); };
  }, [query, family]);
  const label = (k: string | null) => kinds.find((x) => x.slug === k)?.label ?? "";
  return (
    <div className="panel dir-search">
      <div className="row gap search-row">
        <input className="grow" type="search" aria-label="Search wineries, distilleries and bottles" placeholder="Search wineries, distilleries, brands and bottles"
          value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
      </div>
      <div className="chips" role="group" aria-label="Kind">
        <button type="button" className={!family ? "chip on" : "chip"} aria-pressed={!family} onClick={() => setFamily(null)}>Everything</button>
        {(["wine", "spirit", "beer_cider"] as Family[]).map((f) => (
          <button type="button" key={f} className={family === f ? "chip on" : "chip"} aria-pressed={family === f} onClick={() => setFamily(f)}>{FAMILY_LABEL[f]}</button>
        ))}
      </div>
      {hits === null && <p className="hint">Type at least two letters.</p>}
      {hits && hits.length === 0 && <p className="hint">Nothing in the directory matches yet. Type it in instead: any bottle at all works.</p>}
      {hits && hits.length > 0 && (
        <ul className="dir-hits">
          {hits.map((h) => (
            <li key={`${h.kind_of}-${h.id}`}>
              <span className="grow">
                <b>{h.name}</b>
                <small className="muted">{h.kind_of === "producer"
                  ? [h.family === "wine" ? "Winery" : h.family === "spirit" ? "Distillery or brand" : "Brewery or cidery", h.region, h.country].filter(Boolean).join(" · ")
                  : [h.producer, label(h.kind), h.age_years ? `${h.age_years} years` : null, h.size_ml ? `${h.size_ml} ml` : null, h.proof ? `${h.proof} proof` : null].filter(Boolean).join(" · ")}</small>
              </span>
              <button type="button" className="sm" onClick={() => onPick(h)}>{pickLabel}</button>
              <button type="button" className="sm ghost" onClick={() => onWish(h)}>Want to try</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function num(s: string): number | null {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function BottleForm({ ctx, kinds, draft, onDone, onCancel }: { ctx: Ctx; kinds: BottleKind[]; draft: Draft; onDone: (id?: string) => void; onCancel: () => void }) {
  const [d, setD] = useState<Draft>(draft);
  const [saving, setSaving] = useState(false);
  useEffect(() => setD(draft), [draft]);
  const set = <K extends keyof Draft>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setD({ ...d, [k]: e.target.value });
  const fam = kinds.find((k) => k.slug === d.kind)?.family ?? "other";

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = d.name.trim() || d.producer.trim();
    if (!name) return ctx.toast("Give the bottle a name");
    const barcode = d.barcode.trim() ? normalizeBarcode(d.barcode) : null;
    if (d.barcode.trim() && (!barcode || !checkDigitOk(barcode))) return ctx.toast("That barcode doesn’t look right. Fix it or clear it.");
    const price = num(d.price);
    const row = {
      household_id: ctx.householdId, product_id: d.product_id, name, producer: d.producer.trim() || null, kind: d.kind,
      style: d.style.trim() || null, vintage: num(d.vintage), age_years: num(d.age_years), region: d.region.trim() || null,
      country: d.country.trim() || null, size_ml: num(d.size_ml), abv: num(d.abv), barcode, status: d.status,
      quantity: Math.max(0, Math.round(num(d.quantity) ?? 1)), price_cents: price == null ? null : Math.round(price * 100),
      bought_where: d.bought_where.trim() || null, bought_on: d.bought_on || null, notes: d.notes.trim() || null, label_photo: d.label_photo,
    };
    setSaving(true);
    const res = d.id
      ? await supabase.from("household_bottles").update(row).eq("id", d.id).select("id").single()
      : await supabase.from("household_bottles").insert(row).select("id").single();
    setSaving(false);
    if (res.error) return ctx.toast(errMsg(res.error));
    ctx.toast(d.id ? "Saved" : d.status === "wishlist" ? "Added to your wish list" : "Added to your bottles");
    onDone(d.id ? undefined : res.data.id as string);
  }

  return (
    <form className="panel bottle-form" onSubmit={save} aria-label={d.id ? "Edit bottle" : "Add a bottle"}>
      {!d.id && <h2>Add a bottle</h2>}
      {d.from && <p className="hint">{d.from}</p>}
      <div className="form-grid">
        <label className="field wide">Name<input value={d.name} maxLength={200} onChange={set("name")} placeholder="Reserve Pinot Noir, Small Batch Bourbon…" required={!d.producer} /></label>
        <label className="field">Winery, distillery or brand<input value={d.producer} maxLength={200} onChange={set("producer")} /></label>
        <label className="field">Kind
          <select value={d.kind} onChange={set("kind")}>
            {(["wine", "spirit", "beer_cider", "other"] as Family[]).map((f) => (
              <optgroup key={f} label={FAMILY_LABEL[f]}>
                {kinds.filter((k) => k.family === f).map((k) => <option key={k.slug} value={k.slug}>{k.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field">{fam === "wine" ? "Grape or blend" : fam === "spirit" ? "Style or mash bill" : "Style"}<input value={d.style} maxLength={120} onChange={set("style")} /></label>
        {fam === "wine" && <label className="field">Vintage<input inputMode="numeric" value={d.vintage} onChange={set("vintage")} placeholder="2021" /></label>}
        {fam === "spirit" && <label className="field">Age (years)<input inputMode="numeric" value={d.age_years} onChange={set("age_years")} /></label>}
        <label className="field">Region<input value={d.region} maxLength={120} onChange={set("region")} /></label>
        <label className="field">Country<input value={d.country} maxLength={80} onChange={set("country")} /></label>
        <label className="field">Size (ml)<input inputMode="numeric" value={d.size_ml} onChange={set("size_ml")} /></label>
        <label className="field">Alcohol (% ABV)<input inputMode="decimal" value={d.abv} onChange={set("abv")} /></label>
        <label className="field">Status
          <select value={d.status} onChange={set("status")}>
            {(Object.keys(STATUS_LABEL) as Status[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        {d.status !== "wishlist" && <label className="field">How many<input inputMode="numeric" value={d.quantity} onChange={set("quantity")} /></label>}
        <label className="field">Price ($)<input inputMode="decimal" value={d.price} onChange={set("price")} /></label>
        <label className="field">Bought at<input value={d.bought_where} maxLength={120} onChange={set("bought_where")} /></label>
        {d.status !== "wishlist" && <label className="field">Bought on<input type="date" value={d.bought_on} onChange={set("bought_on")} /></label>}
        <label className="field">Barcode<input inputMode="numeric" value={d.barcode} onChange={set("barcode")} /></label>
        <label className="field wide">Notes<textarea rows={2} maxLength={4000} value={d.notes} onChange={set("notes")} placeholder="Gift from Sam, save for a special dinner…" /></label>
      </div>
      <div className="row gap">
        <button type="submit" className="primary" disabled={saving}>{saving ? "Saving…" : d.id ? "Save" : "Add bottle"}</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function BottleDetail({ ctx, kinds, bottle: b, onClose }: { ctx: Ctx; kinds: BottleKind[]; bottle: Bottle; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => {
    setPhoto(null);
    if (!b.label_photo) return;
    supabase.storage.from("receipts").createSignedUrl(b.label_photo, 3600).then(({ data }) => setPhoto(data?.signedUrl ?? null));
  }, [b.label_photo]);

  async function setStatus(status: Status) {
    const today = new Date().toLocaleDateString("en-CA");
    const patch: Partial<Bottle> = { status };
    if (status === "open" && !b.opened_on) patch.opened_on = today;
    if (status === "finished" && !b.finished_on) patch.finished_on = today;
    if (status === "have" && b.status === "wishlist" && !b.bought_on) patch.bought_on = today;
    const { error } = await supabase.from("household_bottles").update(patch).eq("id", b.id);
    if (error) ctx.toast(errMsg(error)); else ctx.refresh();
  }
  async function remove() {
    if (!window.confirm(`Delete ${b.name} and its tasting notes?`)) return;
    const { error } = await supabase.from("household_bottles").delete().eq("id", b.id);
    if (error) ctx.toast(errMsg(error)); else { onClose(); ctx.refresh(); }
  }

  if (editing) return <BottleForm ctx={ctx} kinds={kinds} draft={toDraft(b)} onDone={() => { setEditing(false); ctx.refresh(); }} onCancel={() => setEditing(false)} />;

  const facts: [string, string | null][] = [
    ["Style", b.style], ["Region", [b.region, b.country].filter(Boolean).join(", ") || null],
    ["Size", b.size_ml ? `${b.size_ml} ml` : null], ["Alcohol", b.abv != null ? `${Number(b.abv)}%` : null],
    ["Paid", b.price_cents != null ? `$${(b.price_cents / 100).toFixed(2)}` : null], ["Bought at", b.bought_where],
    ["Bought", b.bought_on], ["Opened", b.opened_on], ["Finished", b.finished_on],
  ];
  const next: [Status, string][] = b.status === "wishlist" ? [["have", "Got it"]]
    : b.status === "have" ? [["open", "Opened it"], ["finished", "Finished it"]]
    : b.status === "open" ? [["finished", "Finished it"]] : [["have", "Bought another"]];

  return (
    <div className="bottle-detail">
      <div className="bottle-facts">
        {photo && <img src={photo} alt={`Label of ${b.name}`} className="label-photo" />}
        <dl>
          {facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </div>
      {b.notes && <p className="bottle-notes">{b.notes}</p>}
      <div className="row gap wrap">
        {next.map(([s, l]) => <button type="button" key={s} className="sm" onClick={() => setStatus(s)}>{l}</button>)}
        <button type="button" className="sm" onClick={() => setEditing(true)}>Edit</button>
        <button type="button" className="sm ghost" onClick={remove}>Delete</button>
      </div>
      <Tastings ctx={ctx} bottle={b} />
    </div>
  );
}

function Rating({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="rating" role="radiogroup" aria-label="Rating out of 5">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = value == null ? 0 : value >= n ? 1 : value >= n - 0.5 ? 0.5 : 0;
        return (
          <span key={n} className="star-slot">
            <span className={`star f${fill * 2}`} aria-hidden="true">★</span>
            <button type="button" role="radio" aria-checked={value === n - 0.5} aria-label={`${n - 0.5} stars`} className="half l" onClick={() => onChange(n - 0.5)} />
            <button type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} className="half r" onClick={() => onChange(n)} />
          </span>
        );
      })}
      <span className="mono small">{value == null ? "No rating" : `${value} of 5`}</span>
      {value != null && <button type="button" className="sm ghost" onClick={() => onChange(null)}>Clear</button>}
    </div>
  );
}

function Tastings({ ctx, bottle: b }: { ctx: Ctx; bottle: Bottle }) {
  const fam = (b.kind.includes("wine") || b.kind === "sake") ? "wine" : "other";
  const [rating, setRating] = useState<number | null>(null);
  const [nose, setNose] = useState(""); const [palate, setPalate] = useState(""); const [finish, setFinish] = useState("");
  const [notes, setNotes] = useState("");
  const [on, setOn] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [saving, setSaving] = useState(false);
  const me = ctx.people.find((p) => p.is_me)?.user_id;
  const list = [...b.bottle_tastings].sort((x, y) => y.tasted_on.localeCompare(x.tasted_on) || y.created_at.localeCompare(x.created_at));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (rating == null && ![notes, nose, palate, finish].some((x) => x.trim())) return ctx.toast("Add a rating or a note");
    setSaving(true);
    const { error } = await supabase.from("bottle_tastings").insert({
      bottle_id: b.id, household_id: ctx.householdId, rating, tasted_on: on,
      notes: notes.trim() || null, nose: nose.trim() || null, palate: palate.trim() || null, finish: finish.trim() || null,
    });
    setSaving(false);
    if (error) return ctx.toast(errMsg(error));
    setRating(null); setNose(""); setPalate(""); setFinish(""); setNotes("");
    ctx.refresh();
  }
  async function del(t: Tasting) {
    const { error } = await supabase.from("bottle_tastings").delete().eq("id", t.id);
    if (error) ctx.toast(errMsg(error)); else ctx.refresh();
  }

  return (
    <div className="tastings">
      <h3>Tasting notes</h3>
      {list.length === 0 && <p className="hint">No notes yet. Rate it and jot down what you taste, so you remember next time you’re in the shop.</p>}
      <ul>
        {list.map((t) => (
          <li key={t.id}>
            <div className="row gap">
              {t.rating != null && <span className="stars" aria-label={`${Number(t.rating)} of 5`}>{stars(Number(t.rating))}</span>}
              <span className="mono small muted">{t.tasted_on}</span>
              <Who people={ctx.people} id={t.user_id} verb="Tasted" />
              {t.user_id === me && <button type="button" className="sm ghost" onClick={() => del(t)}>Delete</button>}
            </div>
            {t.nose && <p className="small"><b>Nose:</b> {t.nose}</p>}
            {t.palate && <p className="small"><b>Taste:</b> {t.palate}</p>}
            {t.finish && <p className="small"><b>Finish:</b> {t.finish}</p>}
            {t.notes && <p className="small">{t.notes}</p>}
          </li>
        ))}
      </ul>
      <form className="tasting-form" onSubmit={add} aria-label="Add a tasting note">
        <Rating value={rating} onChange={setRating} />
        <div className="form-grid">
          <label className="field">Nose<input value={nose} maxLength={400} onChange={(e) => setNose(e.target.value)} placeholder={fam === "wine" ? "Cherry, violet, a little oak" : "Vanilla, caramel, orange peel"} /></label>
          <label className="field">Taste<input value={palate} maxLength={400} onChange={(e) => setPalate(e.target.value)} placeholder={fam === "wine" ? "Juicy, soft tannins" : "Honey, baking spice, rich"} /></label>
          <label className="field">Finish<input value={finish} maxLength={400} onChange={(e) => setFinish(e.target.value)} placeholder="Long and warm" /></label>
          <label className="field">Date<input type="date" value={on} onChange={(e) => setOn(e.target.value)} /></label>
          <label className="field wide">Notes<textarea rows={2} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Great with the short ribs. Buy again." /></label>
        </div>
        <button type="submit" className="primary sm" disabled={saving}>{saving ? "Saving…" : "Add note"}</button>
      </form>
    </div>
  );
}
