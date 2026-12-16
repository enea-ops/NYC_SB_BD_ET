import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading } from "@astryxdesign/core/Heading";
import { List, ListItem } from "@astryxdesign/core/List";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import type { Ctx } from "../App";

import Figure, { PageHead } from "./Figure";
import AddItem, { QtyPick, findItem, splitQty } from "./AddItem";
import ItemSearch from "./ItemSearch";
import { StaplesPicker } from "./Onboarding";
import { ChefPanel } from "./AIChef";
import { StorageNote, STORE_ORDER, guideFor } from "./Storage";
import { formatAmount, formatQty, parseAmount, profileFor, shownQty } from "../storeUnits";
import { supabase, errMsg, ING_COLS, STORE_IN_LABEL, type PantryItem, type StoreIn } from "../supabase";

interface Scanned { name: string; amount: string; unit: string | null; shelf_life_days: number; keep: boolean }

// Expiry is paused: use-by dates are still stored (expires_on) but not shown, and the nightly alerts are off.
// The pantry is grouped by where each item lives instead, with tips on keeping it fresh.
const PLACE_NOTE: Record<StoreIn, string> = {
  fridge: "Keep at 40°F (4°C) or colder",
  freezer: "Keep at 0°F (-18°C)",
  counter: "Room temperature, out of direct sun",
  pantry: "Cool, dry and dark",
};

type Panel = null | "build" | "chef" | "longer";

export default function Pantry({ ctx }: { ctx: Ctx }) {
  const [items, setItems] = useState<PantryItem[]>([]);
  const [staples, setStaples] = useState<Set<number>>(new Set());
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<Scanned[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.from("pantry_items").select(`id, quantity, expires_on, created_at, ingredients(${ING_COLS})`)
      .eq("household_id", ctx.householdId).order("created_at", { ascending: false })
      .then(({ data }) => setItems((data ?? []) as unknown as PantryItem[]));
    supabase.from("household_staples").select("ingredient_id").eq("household_id", ctx.householdId)
      .then(({ data }) => setStaples(new Set((data ?? []).map((r) => r.ingredient_id as number))));
  }, [ctx.householdId, ctx.version]);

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
    const { data, error } = await supabase.rpc("use_pantry_item", { p_item: i.id, p_left: left });
    if (error) return ctx.toast(errMsg(error));
    const name = i.ingredients.name;
    ctx.toast(data === "kept" ? `${name}: ${left} left`
      : data === "restocked" ? `${name} ${how === "used" ? "used up" : "tossed"}. It’s a staple, so it’s back on your market list.`
      : `${name} ${how === "used" ? "used up" : "tossed"}`);
    ctx.refresh();
  }

  async function save(i: PantryItem, name: string, qty: string | null, staple: boolean) {
    const { error } = await supabase.rpc("update_pantry_item", { p_item: i.id, p_name: name, p_quantity: qty });
    if (error) { ctx.toast(errMsg(error)); return false; }
    const was = staples.has(i.ingredients.id);
    if (staple !== was || (staple && name !== i.ingredients.name)) {
      await supabase.rpc("set_staples", { p_household: ctx.householdId, p_names: [name], p_on: staple });
    }
    ctx.toast(`Saved ${name}`); ctx.refresh();
    return true;
  }

  // Storage + Edge Function: upload a receipt/fridge photo, let the AI chef read it
  async function scan(file: File) {
    setScanning(true); setScanned(null);
    try {
      const path = `${ctx.householdId}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.]/g, "_")}`;
      const up = await supabase.storage.from("receipts").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      const { data, error } = await supabase.functions.invoke("ai-chef", {
        body: { action: "scan", household_id: ctx.householdId, path },
      });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      setScanned((data.items as { name: string; quantity: string; shelf_life_days: number }[]).map((i) => {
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

  // Group by where the item is kept; items without a storage guide go last.
  const places = new Map<StoreIn | "other", PantryItem[]>();
  for (const i of items) {
    const where = guideFor(i.ingredients, ctx.guides)?.store_in ?? "other";
    places.set(where, [...(places.get(where) ?? []), i]);
  }
  for (const list of places.values()) list.sort((a, b) => a.ingredients.name.localeCompare(b.ingredients.name));
  const order = [...STORE_ORDER, "other" as const].filter((p) => places.has(p));
  const cold = (places.get("fridge")?.length ?? 0) + (places.get("freezer")?.length ?? 0);
  const toggle = (p: Panel) => setPanel(panel === p ? null : p);

  return (
    <section>
      <PageHead title="Your pantry" lede="What’s in your kitchen, and how to keep each thing fresh" figure="pantry" tint="thu">
        <div className="summary">
          <div className="figure"><b>{items.length}</b><span>items in pantry</span></div>
          <div className="figure signal"><b>{cold}</b><span>in the fridge or freezer</span></div>
          <button type="button" onClick={() => ctx.go("recipes")}>What can I cook?</button>
        </div>
      </PageHead>

      <div className="col gap">
        <AddItem ctx={ctx} placeholder="Add anything, e.g. strawberries" kitchenUnits onAdd={add} />
        <div className="actions">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={scanning}>{scanning ? "Reading photo…" : "Scan receipt or fridge photo"}</button>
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

      {items.length === 0 && <div className="empty"><Figure name="emptyShelf" className="empty-figure" /><p>Your pantry is empty. Tap Build your pantry to tick off what you already have, or tick items off your market list and they land here automatically.</p></div>}

      {order.map((p) => (
        <VStack key={p} gap={2} xstyle={styles.place}>
          <HStack gap={3} vAlign="end" wrap="wrap">
            <Heading level={2}>{p === "other" ? "Everything else" : STORE_IN_LABEL[p]}</Heading>
            <Text type="supporting" color="secondary">{p === "other" ? "No storage tip for these yet" : PLACE_NOTE[p]}</Text>
          </HStack>
          <Card padding={2} elevation="med">
            <List hasDividers density="balanced">
              {places.get(p)!.map((i) => (
                <PantryRow key={i.id} ctx={ctx} item={i} staple={staples.has(i.ingredients.id)} onUse={use} onSave={save} />
              ))}
            </List>
          </Card>
        </VStack>
      ))}
    </section>
  );
}

// One pantry item as a row: name, then amount and aisle in the Dose label mono,
// then where it keeps and the two everyday actions. Edit lives in the row menu.
function PantryRow({ ctx, item: i, staple, onUse, onSave }: {
  ctx: Ctx; item: PantryItem; staple: boolean;
  onUse: (i: PantryItem, left: string | null, how: "used" | "tossed") => Promise<void>;
  onSave: (i: PantryItem, name: string, qty: string | null, staple: boolean) => Promise<boolean>;
}) {
  const [mode, setMode] = useState<null | "use" | "edit">(null);
  const q = splitQty(i.quantity);
  const shown = shownQty(i.ingredients, i.quantity).main;
  const unitId = q.unit ?? profileFor(i.ingredients).units[0];
  const name = i.ingredients.name;

  function used() {
    // More than one of something: ask how much was used instead of clearing it.
    if (q.amount !== null && q.amount > 1) setMode(mode === "use" ? null : "use");
    else onUse(i, null, "used");
  }

  return (
    <ListItem
      itemKey={i.id}
      align="first-line"
      label={<Text weight="medium" xstyle={styles.name}>{name}</Text>}
      description={
        <VStack gap={2} xstyle={styles.detail}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Text type="code" size="sm" color="secondary">{[shown, i.ingredients.category].filter(Boolean).join(", ")}</Text>
            {staple && <Token label="Staple" size="sm" color="green" />}
          </HStack>
          <StorageNote ing={i.ingredients} guides={ctx.guides} compact />
          {mode === "use" && q.amount !== null && (
            <UsePop amount={q.amount} unit={unitId} onCancel={() => setMode(null)}
              onDone={(left) => { setMode(null); onUse(i, left > 0 ? formatQty(left, unitId) : null, "used"); }} />
          )}
          {mode === "edit" && <EditRow ctx={ctx} item={i} staple={staple} onCancel={() => setMode(null)} onSave={async (n, qty, s) => { if (await onSave(i, n, qty, s)) setMode(null); }} />}
        </VStack>
      }
      endContent={
        <HStack gap={1} vAlign="center">
          <Button label={`Used ${name}`} variant="ghost" size="sm" onClick={used}>Used</Button>
          <Button label={`Tossed ${name}`} variant="ghost" size="sm" onClick={() => onUse(i, null, "tossed")}>Tossed</Button>
          <MoreMenu label={`More for ${name}`} size="sm" alignment="end" items={[
            { label: mode === "edit" ? "Close edit" : "Edit name, amount or staple", onClick: () => setMode(mode === "edit" ? null : "edit") },
          ]} />
        </HStack>
      }
    />
  );
}

const styles = stylex.create({
  place: { marginBlockStart: "var(--spacing-10)" },
  name: { textTransform: "capitalize" },
  detail: { paddingBlockStart: "var(--spacing-1)" },
});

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

function EditRow({ ctx, item, staple, onSave, onCancel }: {
  ctx: Ctx; item: PantryItem; staple: boolean; onSave: (name: string, qty: string | null, staple: boolean) => void; onCancel: () => void;
}) {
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
      onSave(name.trim(), keepRaw ? item.quantity : amt ? formatQty(amt, unit ?? profileFor(ing).units[0]) : null, isStaple);
    }}>
      <ItemSearch items={ctx} label="Item name" value={name} onChange={setName} />
      <QtyPick ing={ing} amount={amount} unit={unit} onAmount={setAmount} onUnit={setUnit} />
      <label className="check-row plain small"><input type="checkbox" checked={isStaple} onChange={(e) => setIsStaple(e.target.checked)} /> Staple: restock when it runs out</label>
      <button type="submit" className="primary sm" disabled={!name.trim() || (amount.trim() !== "" && amt === null)}>Save</button>
      <button type="button" className="ghost sm" onClick={onCancel}>Cancel</button>
    </form>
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
