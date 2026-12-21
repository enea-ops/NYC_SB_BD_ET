import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";

import Figure, { PageHead } from "./Figure";
import AddItem, { QtyPick, findItem, splitQty } from "./AddItem";
import Who from "./Who";
import ItemSearch from "./ItemSearch";
import { StaplesPicker } from "./Onboarding";
import { ChefPanel } from "./AIChef";
import { StorageNote, STORE_ORDER, guideFor } from "./Storage";
import { formatAmount, formatQty, parseAmount, profileFor, shownQty } from "../storeUnits";
import { supabase, errMsg, isoDate, daysUntil, ING_COLS, STORE_IN_LABEL, type Ingredient, type PantryItem, type StoreIn } from "../supabase";
import { USE_IT_UP_FLAG } from "../useItUp";
import { basisOf, bySoonest, isSoon, shortDate, useBy, SOON_DAYS, type ExpiryBasis } from "../expiry";
import { useItemPrefs, type Prefs } from "../itemPrefs";
import { PrefEditor, PrefLine } from "./ItemPrefs";
import BarcodeScanner from "./BarcodeScanner";
import { ScanTiles, readPhoto, type ScanRequest } from "./Scan";
import { ReceiptInbox, ReceiptPanel } from "./Receipts";
import VoiceAdd from "./VoiceAdd";
import { SavingsCard, PriceInput } from "./Savings";
import { BASIS_LABEL, money, toCents, useItemValues, useSavings, type ItemValue } from "../savings";

interface Scanned { name: string; amount: string; unit: string | null; shelf_life_days: number; keep: boolean }

// The pantry is grouped by where each item lives, with tips on keeping it fresh. Every item shows a use-by date:
// an estimate counted from the day it was added unless someone entered the package date (see src/expiry.ts).
// Anything due within a few days moves up to a "Use soon" shelf at the top.
const PLACE_NOTE: Record<StoreIn, string> = {
  fridge: "Keep at 40°F (4°C) or colder",
  freezer: "Keep at 0°F (-18°C)",
  counter: "Room temperature, out of direct sun",
  pantry: "Cool, dry and dark",
};

type Panel = null | "build" | "chef" | "longer" | "barcode" | "voice" | "receipt";

// What a household saved about a scanned package (household_barcodes), shown on pantry items that were scanned in.
interface ScannedProduct { product_name: string | null; brand: string | null; size: string | null; ingredients_text: string | null }

// Something that ran out (the last of it was used up, tossed or cooked with). Kept in view until it's back.
interface Runout { ingredient_id: number; how: "used" | "tossed"; ran_out_at: string; ingredients: Ingredient }

function since(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : days < 60 ? `${Math.round(days / 7)} weeks ago` : "a while ago";
}

export default function Pantry({ ctx, scanReq }: { ctx: Ctx; scanReq?: ScanRequest | null }) {
  const [items, setItems] = useState<PantryItem[]>([]);
  const [staples, setStaples] = useState<Set<number>>(new Set());
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<Scanned[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [runouts, setRunouts] = useState<Runout[]>([]);
  const [onList, setOnList] = useState<Set<number>>(new Set());
  const [prefs, reloadPrefs] = useItemPrefs(ctx.householdId, ctx.version);
  const [products, setProducts] = useState<Map<string, ScannedProduct>>(new Map());
  const savings = useSavings(ctx.householdId, ctx.version);
  const values = useItemValues(ctx.householdId, ctx.version);
  // Leftovers already on the meal plan: pantry item -> the first day they're planned
  const [planned, setPlanned] = useState<Map<string, { day: string; meal: string }>>(new Map());
  const fileRef = useRef<HTMLInputElement>(null);
  const tilesRef = useRef<HTMLDivElement>(null);

  // From the top bar's Scan button: open the barcode camera, or read the photo just taken.
  useEffect(() => {
    if (!scanReq || Date.now() - scanReq.at > 5000) return;
    if (scanReq.kind === "barcode") setPanel("barcode");
    else if (scanReq.kind === "voice") setPanel("voice");
    else if (scanReq.kind === "photo" && scanReq.file) scan(scanReq.file);
    else return;
    // Bring the scanner itself into view (the page banner is tall on phones).
    setTimeout(() => (tilesRef.current?.querySelector(".scanner, .voice") ?? tilesRef.current)?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
  }, [scanReq?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    supabase.from("pantry_items").select(`id, quantity, expires_on, expiry_basis, frozen_on, leftover_of, created_at, added_by, barcode, ingredients(${ING_COLS})`)
      .eq("household_id", ctx.householdId).order("created_at", { ascending: false })
      .then(({ data }) => setItems((data ?? []) as unknown as PantryItem[]));
    supabase.from("household_staples").select("ingredient_id").eq("household_id", ctx.householdId)
      .then(({ data }) => setStaples(new Set((data ?? []).map((r) => r.ingredient_id as number))));
    supabase.from("pantry_runouts").select(`ingredient_id, how, ran_out_at, ingredients(${ING_COLS})`)
      .eq("household_id", ctx.householdId).order("ran_out_at", { ascending: false })
      .then(({ data }) => setRunouts((data ?? []) as unknown as Runout[]));
    supabase.from("shopping_items").select("ingredient_id").eq("household_id", ctx.householdId)
      .then(({ data }) => setOnList(new Set((data ?? []).map((r) => r.ingredient_id as number))));
    supabase.from("household_barcodes").select("barcode, product_name, brand, size, ingredients_text").eq("household_id", ctx.householdId)
      .then(({ data }) => setProducts(new Map((data ?? []).map((r) => [r.barcode as string, r as ScannedProduct]))));
    supabase.from("meal_plan").select("pantry_item_id, day, meal_type").eq("household_id", ctx.householdId)
      .not("pantry_item_id", "is", null).gte("day", isoDate(new Date())).order("day")
      .then(({ data }) => {
        const m = new Map<string, { day: string; meal: string }>();
        for (const r of data ?? []) if (!m.has(r.pantry_item_id as string)) m.set(r.pantry_item_id as string, { day: r.day as string, meal: r.meal_type as string });
        setPlanned(m);
      });
  }, [ctx.householdId, ctx.version]);

  // Leftovers: one tap puts them on tomorrow's lunch in the meal plan.
  async function planLunch(i: PantryItem) {
    const { error } = await supabase.rpc("plan_leftovers", { p_item: i.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${i.ingredients.name.replace(/^leftover /, "Leftover ")} is on tomorrow's lunch`); ctx.refresh();
  }

  // Out of stock: one tap puts it (or all of them) on the market list.
  async function listRunouts(ids: number[] | null) {
    const { data, error } = await supabase.rpc("add_runouts_to_list", { p_household: ctx.householdId, p_ingredients: ids });
    if (error) return ctx.toast(errMsg(error));
    const n = data as number;
    ctx.toast(ids?.length === 1 ? `Added ${runouts.find((r) => r.ingredient_id === ids[0])?.ingredients.name ?? "it"} to your market list`
      : `Added ${n} item${n === 1 ? "" : "s"} to your market list`);
    ctx.refresh();
  }
  async function dismiss(r: Runout) {
    const { error } = await supabase.from("pantry_runouts").delete().eq("household_id", ctx.householdId).eq("ingredient_id", r.ingredient_id);
    if (error) return ctx.toast(errMsg(error));
    setRunouts(runouts.filter((x) => x.ingredient_id !== r.ingredient_id));
    ctx.toast(`OK, no more reminders for ${r.ingredients.name} until it’s back in your pantry`);
  }
  async function gotMore(r: Runout) {
    if (await add(r.ingredients.name, null, null)) setRunouts(runouts.filter((x) => x.ingredient_id !== r.ingredient_id));
  }
  async function makeStaple(r: Runout) {
    const { error } = await supabase.rpc("set_staples", { p_household: ctx.householdId, p_names: [r.ingredients.name], p_on: true });
    if (error) return ctx.toast(errMsg(error));
    await listRunouts([r.ingredient_id]);
    ctx.toast(`${r.ingredients.name} is a staple now: it’s on your list, and it goes back on by itself next time it runs out`);
  }

  async function add(name: string, qty: string | null, aisle: string | null) {
    const { error } = await supabase.rpc("add_to_pantry", {
      p_household: ctx.householdId, p_name: name, p_quantity: qty, p_aisle: aisle,
    });
    if (error) { ctx.toast(errMsg(error)); return false; }
    ctx.toast(`Added ${name} to the pantry`); ctx.refresh();
    return true;
  }

  // Use or toss an item. left = what's still there ("1/2 lb"); null means none.
  async function use(i: PantryItem, left: string | null, how: "used" | "tossed") {
    const { data, error } = await supabase.rpc("use_pantry_item", { p_item: i.id, p_left: left, p_how: how });
    if (error) return ctx.toast(errMsg(error));
    const name = i.ingredients.name;
    const worth = values.get(i.id);
    const plus = how === "used" && data !== "kept" && worth && worth.cents > 0 ? `+${money(worth.cents)} to food used up this month.` : "";
    const msg = (data === "kept" ? `${name}: ${left} left`
      : data === "restocked" ? `${name} ${how === "used" ? "used up" : "tossed"}. It’s a staple, so it’s back on your market list.`
      : data === "used" && !items.some((o) => o.id !== i.id && o.ingredients.id === i.ingredients.id)
        ? `${name} ${how === "used" ? "used up" : "tossed"}. It’s under Ran out at the top, one tap to add it to your list.`
      : `${name} ${how === "used" ? "used up" : "tossed"}`);
    ctx.toast(plus ? `${msg.replace(/\.?$/, ".")} ${plus}` : msg);
    ctx.refresh();
  }

  async function save(i: PantryItem, name: string, qty: string | null, staple: boolean, cents?: number | null) {
    const { error } = await supabase.rpc("update_pantry_item", { p_item: i.id, p_name: name, p_quantity: qty });
    if (error) { ctx.toast(errMsg(error)); return false; }
    if (cents !== undefined) {
      const { error: e2 } = await supabase.rpc("set_pantry_price", { p_item: i.id, p_cents: cents });
      if (e2) { ctx.toast(errMsg(e2)); return false; }
    }
    const was = staples.has(i.ingredients.id);
    if (staple !== was || (staple && name !== i.ingredients.name)) {
      await supabase.rpc("set_staples", { p_household: ctx.householdId, p_names: [name], p_on: staple });
    }
    ctx.toast(`Saved ${name}`); ctx.refresh();
    return true;
  }

  // Package date, moved to the freezer, thawed, or back to the estimate.
  async function setExpiry(i: PantryItem, basis: ExpiryBasis, date?: string) {
    const { data, error } = await supabase.rpc("set_pantry_expiry", { p_item: i.id, p_basis: basis, p_date: date ?? null });
    if (error) { ctx.toast(errMsg(error)); return false; }
    const d = shortDate(data as string, true);
    const name = i.ingredients.name;
    ctx.toast(basis === "frozen" ? `${name} is in the freezer: best by ${d}`
      : basis === "thawed" ? `${name} is thawing: use it by ${d}`
      : basis === "label" ? `${name}: use by ${d}, from the package`
      : `${name}: back to the estimate, ${d}`);
    ctx.refresh();
    return true;
  }

  // Storage + Edge Function: upload a receipt/fridge photo, let the AI chef read it
  async function scan(file: File) {
    setScanning(true); setScanned(null);
    try {
      const data = await readPhoto<{ items: { name: string; quantity: string; shelf_life_days: number }[] }>(ctx, file, "scan");
      setScanned(data.items.map((i) => {
        const q = splitQty(i.quantity);
        return { name: i.name, amount: q.amount ? formatAmount(q.amount) : "", unit: q.unit, shelf_life_days: i.shelf_life_days, keep: true };
      }));
    } catch (e) { ctx.toast(errMsg(e)); } finally { setScanning(false); if (fileRef.current) fileRef.current.value = ""; }
  }

  async function addScanned() {
    const keep = (scanned ?? []).filter((s) => s.keep && s.name.trim());
    let n = 0;
    for (const s of keep) {
      const ing = findItem(ctx, s.name);
      const amt = parseAmount(s.amount);
      const qty = amt ? formatQty(amt, s.unit ?? profileFor(ing).units[0]) : null;
      const { error } = await supabase.rpc("add_to_pantry", {
        p_household: ctx.householdId, p_name: s.name.trim(), p_quantity: qty, p_shelf_life_days: s.shelf_life_days || null,
      });
      if (error) { ctx.toast(errMsg(error)); break; }
      n++;
    }
    if (n) ctx.toast(`Added ${n} item${n === 1 ? "" : "s"} from your photo`);
    setScanned(null); ctx.refresh();
  }

  const setRow = (i: number, p: Partial<Scanned>) => setScanned((s) => s && s.map((x, j) => (j === i ? { ...x, ...p } : x)));

  // Due soon (or past its date) goes on the Use soon shelf; the rest is grouped by where it's kept,
  // soonest first. Frozen items live in the freezer whatever their usual spot; items without a guide go last.
  const soon = items.filter(isSoon).sort(bySoonest);
  const places = new Map<StoreIn | "other", PantryItem[]>();
  for (const i of items) {
    if (isSoon(i)) continue;
    const where = basisOf(i) === "frozen" ? "freezer" : guideFor(i.ingredients, ctx.guides)?.store_in ?? "other";
    places.set(where, [...(places.get(where) ?? []), i]);
  }
  for (const list of places.values()) list.sort(bySoonest);
  const order = [...STORE_ORDER, "other" as const].filter((p) => places.has(p));
  const cold = (places.get("fridge")?.length ?? 0) + (places.get("freezer")?.length ?? 0);
  const toggle = (p: Panel) => setPanel(panel === p ? null : p);

  return (
    <section>
      <PageHead title="Your pantry" lede="What’s in your kitchen, and how to keep each thing fresh" figure="pantry" tint="thu">
        <div className="summary">
          <div className="figure"><b>{items.length}</b><span>items in pantry</span></div>
          {soon.length > 0
            ? <a className="figure signal" href="#use-soon"><b>{soon.length}</b><span>to use soon</span></a>
            : <div className="figure signal"><b>{cold}</b><span>in the fridge or freezer</span></div>}
          {runouts.length > 0 && <a className="figure out" href="#ran-out"><b>{runouts.length}</b><span>ran out</span></a>}
          <button type="button" onClick={() => ctx.go("recipes")}>What can I cook?</button>
          <button type="button" onClick={() => ctx.share("haul")}>Share what I bought</button>
        </div>
      </PageHead>

      <SavingsCard ctx={ctx} s={savings} hasItems={items.length > 0} />

      <div className="col gap scroll-anchor" ref={tilesRef}>
        <ScanTiles tiles={[
          { id: "barcode", icon: "barcode", label: "Scan barcodes", sub: "Point your camera at packages as you unpack", on: panel === "barcode", onClick: () => toggle("barcode") },
          { id: "photo", icon: "camera", label: "Snap a receipt or the fridge", sub: "One photo adds everything in it", busy: scanning ? "Reading photo…" : null, onClick: () => fileRef.current?.click() },
          { id: "voice", icon: "mic", label: "Say what you've got", sub: "Talk while you unpack", on: panel === "voice", onClick: () => toggle("voice") },
          { id: "receipt", icon: "receipt", label: "Add an e-receipt", sub: "Paste an order email, a PDF or a screenshot", on: panel === "receipt", onClick: () => toggle("receipt") },
        ]} />
        {panel === "barcode" && <BarcodeScanner ctx={ctx} onClose={() => setPanel(null)} />}
        {panel === "voice" && <VoiceAdd ctx={ctx} page="pantry" onClose={() => setPanel(null)} />}
        {panel === "receipt" && <ReceiptPanel ctx={ctx} onClose={() => setPanel(null)} />}
        <ReceiptInbox ctx={ctx} />
        <AddItem ctx={ctx} placeholder="Or type anything, e.g. strawberries" kitchenUnits onAdd={add} />
        <div className="actions">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && scan(e.target.files[0])} />
          <button type="button" aria-expanded={panel === "build"} onClick={() => toggle("build")}>Build your pantry</button>
          <button type="button" aria-expanded={panel === "chef"} onClick={() => toggle("chef")}>Ask the AI chef</button>
          <button type="button" aria-expanded={panel === "longer"} onClick={() => toggle("longer")}>Make food last longer</button>
        </div>
      </div>

      {panel === "build" && (
        <div className="panel">
          <StaplesPicker ctx={ctx} embedded onDone={() => setPanel(null)} />
        </div>
      )}
      {panel === "chef" && (
        <div className="panel">
          <ChefPanel ctx={ctx} focus="pantry" />
        </div>
      )}
      {panel === "longer" && <KeepLonger />}

      {scanned && (
        <div className="panel">
          <div className="panel-head">
            <h2>Check what we found</h2>
            <small>Fix any names or amounts, untick anything that’s wrong, then add.</small>
          </div>
          {scanned.length === 0 && <p className="muted">No food found in that photo. Add items by hand below.</p>}
          {scanned.map((s, i) => {
            const ing = findItem(ctx, s.name);
            return (
              <div key={i} className="scan-row">
                <input type="checkbox" aria-label={`Add ${s.name}`} checked={s.keep} onChange={() => setRow(i, { keep: !s.keep })} />
                <ItemSearch items={ctx} label={`Item ${i + 1}`} value={s.name} onChange={(v) => setRow(i, { name: v })} />
                <QtyPick ing={ing} amount={s.amount} unit={s.unit} onAmount={(v) => setRow(i, { amount: v })} onUnit={(v) => setRow(i, { unit: v })} />
                <button type="button" className="ghost sm" onClick={() => setScanned(scanned.filter((_, j) => j !== i))} aria-label={`Remove ${s.name}`}>Remove</button>
              </div>
            );
          })}
          <div className="row gap">
            <button type="button" className="sm" onClick={() => setScanned([...scanned, { name: "", amount: "", unit: null, shelf_life_days: 0, keep: true }])}>Add a missed item</button>
          </div>
          <div className="row gap">
            <button type="button" className="primary" disabled={!scanned.some((s) => s.keep && s.name.trim())} onClick={addScanned}>
              Add {scanned.filter((s) => s.keep && s.name.trim()).length} to pantry
            </button>
            <button type="button" className="ghost" onClick={() => setScanned(null)}>Cancel</button>
          </div>
        </div>
      )}

      {runouts.length > 0 && (
        <RanOut runouts={runouts} onList={onList} staples={staples} prefs={prefs}
          onAdd={listRunouts} onDismiss={dismiss} onGotMore={gotMore} onStaple={makeStaple} />
      )}

      {items.length === 0 && <div className="empty"><Figure name="emptyShelf" className="empty-figure" /><p>Your pantry is empty. Tap Build your pantry to tick off what you already have, or tick items off your market list and they land here automatically.</p></div>}

      {soon.length > 0 && (
        <div className="place use-soon" id="use-soon">
          <div className="place-head">
            <h2>Use soon</h2>
            <small>Due in the next {SOON_DAYS} days, counted from when you added them. Cook these first, freeze them, or tap the date to fix it.</small>
            <span className="row gap wrap">
              <button type="button" className="primary sm" onClick={() => { sessionStorage.setItem(USE_IT_UP_FLAG, "1"); ctx.go("plan"); }}>Plan a Use it up week</button>
              <button type="button" className="sm" onClick={() => ctx.go("recipes")}>Recipes that use them</button>
            </span>
          </div>
          <div className="shelf">
            {soon.map((i) => (
              <PantryLabel key={i.id} ctx={ctx} item={i} product={i.barcode ? products.get(i.barcode) : undefined} staple={staples.has(i.ingredients.id)} prefs={prefs} value={values.get(i.id)} onPrefs={reloadPrefs} onUse={use} onSave={save} onExpiry={setExpiry}
                lunch={planned.get(i.id)} onLunch={planLunch} />
            ))}
          </div>
        </div>
      )}

      {order.map((p) => (
        <div key={p} className="place">
          <div className="place-head">
            <h2>{p === "other" ? "Everything else" : STORE_IN_LABEL[p]}</h2>
            <small>{p === "other" ? "No storage tip for these yet" : PLACE_NOTE[p]}</small>
          </div>
          <div className="shelf">
            {places.get(p)!.map((i) => (
              <PantryLabel key={i.id} ctx={ctx} item={i} product={i.barcode ? products.get(i.barcode) : undefined} staple={staples.has(i.ingredients.id)} prefs={prefs} value={values.get(i.id)} onPrefs={reloadPrefs} onUse={use} onSave={save} onExpiry={setExpiry}
                lunch={planned.get(i.id)} onLunch={planLunch} />
            ))}
          </div>
        </div>
      ))}
      {items.length > 0 && <p className="hint">Use-by dates are estimates counted from the day each item was added, based on USDA FoodKeeper and FoodSafety.gov storage times. Tap a date to use the one on the package. When in doubt, throw it out.</p>}
    </section>
  );
}

// Out of stock: the last of these left the pantry. Each one is a tap away from the market list.
function RanOut({ runouts, onList, staples, prefs, onAdd, onDismiss, onGotMore, onStaple }: {
  runouts: Runout[]; onList: Set<number>; staples: Set<number>; prefs: Prefs;
  onAdd: (ids: number[] | null) => void; onDismiss: (r: Runout) => void; onGotMore: (r: Runout) => void; onStaple: (r: Runout) => void;
}) {
  const toAdd = runouts.filter((r) => !onList.has(r.ingredient_id));
  return (
    <div className="place ran-out" id="ran-out">
      <div className="place-head">
        <h2>Ran out</h2>
        <small>{toAdd.length ? "Used up or tossed. Add them to the market list so they don’t slip your mind." : "All on your market list. They leave this spot once they’re back in the pantry."}</small>
        {toAdd.length > 1 && <button type="button" className="primary sm" onClick={() => onAdd(null)}>Add all {toAdd.length} to list</button>}
      </div>
      <div className="shelf">
        {runouts.map((r) => {
          const listed = onList.has(r.ingredient_id);
          const staple = staples.has(r.ingredient_id);
          return (
            <div key={r.ingredient_id} className="label is-out">
              <div className="label-main">
                <div className="grow">
                  <div className="name">{r.ingredients.name}<span className="pill out">Out of stock</span>
                    <small>{r.how === "tossed" ? "Tossed" : "Used up"} {since(r.ran_out_at)}, {r.ingredients.category}{staple ? ", staple" : ""}</small>
                  </div>
                  <PrefLine pref={prefs.get(r.ingredient_id)} />
                  {!staple && !listed && <button type="button" className="link sm keep-stocked" onClick={() => onStaple(r)}>Always keep it stocked</button>}
                </div>
              </div>
              <div className="label-foot">
                {listed ? <span className="on-list">On your list</span>
                  : <button type="button" className="primary sm" onClick={() => onAdd([r.ingredient_id])}>Add to list</button>}
                <div className="actions">
                  <button type="button" className="ghost sm" title="You have some again" onClick={() => onGotMore(r)}>Got more</button>
                  <button type="button" className="ghost sm" title="Stop reminding me" onClick={() => onDismiss(r)}>Dismiss</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PantryLabel({ ctx, item: i, product, staple, prefs, value, onPrefs, onUse, onSave, onExpiry, lunch, onLunch }: {
  ctx: Ctx; item: PantryItem; product?: ScannedProduct; staple: boolean; prefs: Prefs; value?: ItemValue; onPrefs: () => void;
  lunch?: { day: string; meal: string }; onLunch: (i: PantryItem) => Promise<void>;
  onUse: (i: PantryItem, left: string | null, how: "used" | "tossed") => Promise<void>;
  onSave: (i: PantryItem, name: string, qty: string | null, staple: boolean, cents?: number | null) => Promise<boolean>;
  onExpiry: (i: PantryItem, basis: ExpiryBasis, date?: string) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<null | "use" | "edit" | "buy" | "product" | "date">(null);
  const due = useBy(i);
  const q = splitQty(i.quantity);
  const shown = shownQty(i.ingredients, i.quantity).main;
  const unitId = q.unit ?? profileFor(i.ingredients).units[0];

  function used() {
    // More than one of something: ask how much was used instead of clearing it.
    if (q.amount !== null && q.amount > 1) setMode(mode === "use" ? null : "use");
    else onUse(i, null, "used");
  }

  return (
    <div className={`label ${due.cls === "is-urgent" ? "is-urgent" : ""}`}>
      <div className="label-main">
        <div className="grow">
          <div className="name">{i.ingredients.name}<Who people={ctx.people} id={i.added_by} /><small>{shown ? `${shown}, ` : ""}{i.ingredients.category}{staple ? ", staple" : ""}</small></div>
          <button type="button" className={`use-by ${due.cls}`} aria-expanded={mode === "date"} onClick={() => setMode(mode === "date" ? null : "date")}
            title="Change the use-by date">
            <span className="use-by-label">{due.label}</span><span className="use-by-basis">{due.basis}</span>
          </button>
          <PrefLine pref={prefs.get(i.ingredients.id)} />
          {i.leftover_of != null && (
            <div className="leftover-line">
              <span className="pill leftover">Leftovers</span>
              {lunch ? <span className="small">On the plan: {lunch.meal} {planDay(lunch.day)}</span>
                : <button type="button" className="sm" onClick={() => onLunch(i)}>Have it for lunch tomorrow</button>}
            </div>
          )}
          {i.barcode && <button type="button" className="link sm scanned-link" aria-expanded={mode === "product"} onClick={() => setMode(mode === "product" ? null : "product")}>
            {mode === "product" ? "Hide product details" : `Scanned${product?.product_name ? `: ${product.product_name}` : ""}`}</button>}
        </div>
      </div>
      {basisOf(i) !== "frozen" && <StorageNote ing={i.ingredients} guides={ctx.guides} />}
      {mode === "use" && q.amount !== null && (
        <UsePop amount={q.amount} unit={unitId} onCancel={() => setMode(null)}
          onDone={(left) => { setMode(null); onUse(i, left > 0 ? formatQty(left, unitId) : null, "used"); }} />
      )}
      {mode === "date" && <ExpiryPop ctx={ctx} item={i} onCancel={() => setMode(null)}
        onSet={async (basis, date) => { if (await onExpiry(i, basis, date)) setMode(null); }} />}
      {mode === "edit" && <EditRow ctx={ctx} item={i} staple={staple} value={value} onCancel={() => setMode(null)} onSave={async (n, qty, s, c) => { if (await onSave(i, n, qty, s, c)) setMode(null); }} />}
      {mode === "product" && i.barcode && (
        <div className="product-info">
          {product?.product_name && <b>{product.product_name}</b>}
          {(product?.brand || product?.size) && <span>{[product.brand, product.size].filter(Boolean).join(", ")}</span>}
          <span className="sku">Barcode {i.barcode}</span>
          {product?.ingredients_text ? <span><b>Ingredients:</b> {product.ingredients_text}</span> : <span className="muted">No ingredient list saved</span>}
        </div>
      )}
      {mode === "buy" && <PrefEditor ctx={ctx} ing={i.ingredients} prefs={prefs} onDone={(saved) => { setMode(null); if (saved) onPrefs(); }} />}
      <div className="label-foot">
        <button type="button" className="link sm" aria-expanded={mode === "buy"} onClick={() => setMode(mode === "buy" ? null : "buy")}>
          {prefs.has(i.ingredients.id) ? "Brand & store" : "Add brand & store"}</button>
        <div className="actions">
          <button type="button" className="ghost sm" aria-expanded={mode === "edit"} onClick={() => setMode(mode === "edit" ? null : "edit")}>Edit</button>
          <button type="button" className="ghost sm" title="Used it" aria-expanded={mode === "use"} onClick={used}>Used</button>
          <button type="button" className="ghost sm" title="Tossed it" onClick={() => onUse(i, null, "tossed")}>Tossed</button>
        </div>
      </div>
    </div>
  );
}

// "tomorrow", "today", or "Wed, Dec 23" for a meal plan day
function planDay(day: string) {
  const n = daysUntil(day);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  return new Date(day + "T00:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

// "How much did you use?" for items with a quantity over 1.
function UsePop({ amount, unit, onDone, onCancel }: { amount: number; unit: string; onDone: (left: number) => void; onCancel: () => void }) {
  const [used, setUsed] = useState("1");
  const n = parseAmount(used);
  const bad = used.trim() !== "" && (n === null || n > amount);
  const step = amount >= 4 ? [1, Math.round(amount / 2 * 4) / 4] : [1];
  return (
    <div className="use-pop" role="group" aria-label="How much did you use?">
      <b>How much did you use? You had {formatQty(amount, unit)}.</b>
      <div className="row">
        {[...new Set(step)].filter((s) => s < amount).map((s) => (
          <button type="button" key={s} className="sm" onClick={() => onDone(amount - s)}>{formatQty(s, unit)}</button>
        ))}
        <button type="button" className="sm" onClick={() => onDone(0)}>All of it</button>
      </div>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (n !== null && !bad) onDone(Math.max(0, amount - n)); }}>
        <label className="row">Used <input className="amount" inputMode="decimal" aria-label="Amount used" value={used} onChange={(e) => setUsed(e.target.value)} aria-invalid={bad} style={{ width: 72 }} /> {formatQty(2, unit).replace(/^2 ?/, "") || "of them"}</label>
        <button type="submit" className="primary sm" disabled={n === null || bad}>Save</button>
        <button type="button" className="ghost sm" onClick={onCancel}>Cancel</button>
      </form>
      {n !== null && !bad && <small className="muted">{amount - n > 0 ? `${formatQty(amount - n, unit)} left` : "None left: it comes off the pantry"}</small>}
    </div>
  );
}

function EditRow({ ctx, item, staple, value, onSave, onCancel }: {
  ctx: Ctx; item: PantryItem; staple: boolean; value?: ItemValue;
  onSave: (name: string, qty: string | null, staple: boolean, cents?: number | null) => void; onCancel: () => void;
}) {
  const paid = value?.basis === "paid" ? (value.cents / 100).toFixed(2) : "";
  const [price, setPrice] = useState(paid);
  const cents = price.trim() === "" ? null : toCents(price);
  const badPrice = price.trim() !== "" && cents === null;
  const q = splitQty(item.quantity);
  const [name, setName] = useState(item.ingredients.name);
  const [amount, setAmount] = useState(q.amount ? formatAmount(q.amount) : "");
  const [unit, setUnit] = useState<string | null>(q.unit);
  const [isStaple, setIsStaple] = useState(staple);
  const ing = findItem(ctx, name);
  const amt = parseAmount(amount);
  // Keep a quantity the parser didn't understand ("a handful") unless it's changed.
  const keepRaw = !q.amount && item.quantity && amount === "";
  return (
    <form className="edit-row" onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return;
      onSave(name.trim(), keepRaw ? item.quantity : amt ? formatQty(amt, unit ?? profileFor(ing).units[0]) : null, isStaple,
        price === paid ? undefined : cents);
    }}>
      <ItemSearch items={ctx} label="Item name" value={name} onChange={setName} />
      <QtyPick ing={ing} amount={amount} unit={unit} onAmount={setAmount} onUnit={setUnit} />
      <PriceInput value={price} onChange={setPrice} label="What you paid"
        placeholder={value && value.basis !== "paid" ? money(value.cents, true).slice(1) : "paid"} />
      <label className="check-row plain small"><input type="checkbox" checked={isStaple} onChange={(e) => setIsStaple(e.target.checked)} /> Staple: restock when it runs out</label>
      {value && value.basis !== "paid" && <small className="muted price-note">Counted at {money(value.cents, true)} ({BASIS_LABEL[value.basis]}) unless you type what you paid.</small>}
      <button type="submit" className="primary sm" disabled={!name.trim() || (amount.trim() !== "" && amt === null) || badPrice}>Save</button>
      <button type="button" className="ghost sm" onClick={onCancel}>Cancel</button>
    </form>
  );
}

// Where the date came from, and ways to change it: the package date, the freezer, thawing, or the estimate.
function ExpiryPop({ ctx, item: i, onSet, onCancel }: {
  ctx: Ctx; item: PantryItem; onSet: (basis: ExpiryBasis, date?: string) => void; onCancel: () => void;
}) {
  const basis = basisOf(i);
  const g = guideFor(i.ingredients, ctx.guides);
  const [date, setDate] = useState(i.expires_on ?? isoDate(new Date()));
  const added = shortDate(i.created_at.slice(0, 10));
  const where = g ? STORE_IN_LABEL[basis === "frozen" ? "freezer" : g.store_in].toLowerCase() : null;
  const canFreeze = basis !== "frozen" && (!g || (g.store_in !== "freezer" && g.freezer_days != null));
  return (
    <div className="use-pop expiry-pop" role="group" aria-label={`Use-by date for ${i.ingredients.name}`}>
      {basis === "estimate" && <p>Added {added}. {g ? <>Usual time for {g.label.toLowerCase()}{where ? ` in the ${where}` : ""}: <b>{g.keeps.replace(/\s*\(.*\)$/, "")}</b></> : "Most foods like this keep about two weeks"}, so we estimate <b>{i.expires_on ? shortDate(i.expires_on, true) : "no date"}</b>.</p>}
      {basis === "label" && <p>Using the date from the package: <b>{i.expires_on ? shortDate(i.expires_on, true) : "none"}</b>.</p>}
      {basis === "frozen" && <p>In the freezer since {i.frozen_on ? shortDate(i.frozen_on) : "recently"}. Best quality until about <b>{i.expires_on ? shortDate(i.expires_on, true) : "a few months"}</b>; food kept frozen at 0°F stays safe.</p>}
      {basis === "thawed" && <p>Taken out to thaw. Keep it in the fridge and use it by <b>{i.expires_on ? shortDate(i.expires_on, true) : "soon"}</b>.</p>}
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (date) onSet("label", date); }}>
        <label className="row">Date on the package <input type="date" className="mini-date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date on the package" /></label>
        <button type="submit" className="primary sm" disabled={!date}>Use this date</button>
      </form>
      <div className="row">
        {canFreeze && <button type="button" className="sm" onClick={() => onSet("frozen")}>Moved it to the freezer</button>}
        {basis === "frozen" && <button type="button" className="sm" onClick={() => onSet("thawed")}>Took it out to thaw</button>}
        {basis !== "estimate" && <button type="button" className="ghost sm" onClick={() => onSet("estimate")}>Go back to the estimate</button>}
        <button type="button" className="ghost sm" onClick={onCancel}>Close</button>
      </div>
      {canFreeze && g?.freezer_keeps && <small className="muted">Freezer: {g.freezer_keeps}.</small>}
    </div>
  );
}

function KeepLonger() {
  const [tips, setTips] = useState<{ title: string; tip: string }[]>([]);
  useEffect(() => {
    supabase.from("keep_longer_tips").select("title,tip").order("position").then(({ data }) => setTips(data ?? []));
  }, []);
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>Make food last longer</h2>
        <small>Every item’s Tips also says how long it keeps frozen and how to freeze it.</small>
      </div>
      <ul className="keep-longer">
        {tips.map((t) => <li key={t.title}><b>{t.title}</b>{t.tip}</li>)}
      </ul>
      <p className="hint">Food kept at 0°F stays safe indefinitely; freezer times are for best taste. Adapted from USDA FSIS, FoodSafety.gov and the National Center for Home Food Preservation.</p>
    </div>
  );
}
