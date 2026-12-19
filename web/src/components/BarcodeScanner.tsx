import { useEffect, useRef, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { QtyPick, findItem } from "./AddItem";
import ItemSearch from "./ItemSearch";
import { formatQty, parseAmount, profileFor } from "../storeUnits";
import { allergenInfo, checkDigitOk, getDetector, guessItem, lookUp, normalizeBarcode, sizeToQty, type Product } from "../barcode";

type Phase = "camera" | "looking" | "product";

// Scan a package's barcode, see what it is (name, brand, size, ingredients, allergens), pick which pantry item it
// counts as, and add it to the pantry or the market list. Stays open for the next item, so a whole grocery bag
// can be scanned in one go. Works without a camera too: take a photo of the barcode or type the numbers.
export default function BarcodeScanner({ ctx, to = "pantry", onClose }: { ctx: Ctx; to?: "pantry" | "list"; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("camera");
  const [camError, setCamError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [added, setAdded] = useState(0);
  // The package just added is usually still in front of the camera: don't read it again for a few seconds.
  const [skip, setSkip] = useState<{ code: string; until: number } | null>(null);
  const photoRef = useRef<HTMLInputElement>(null);

  async function found(raw: string) {
    const code = normalizeBarcode(raw);
    if (!code) return ctx.toast("That barcode should be 8 to 14 digits");
    if (!checkDigitOk(code)) return ctx.toast("Those numbers don’t add up. Check the digits under the barcode and try again.");
    setPhase("looking");
    try {
      setProduct(await lookUp(ctx.householdId, code));
      setPhase("product");
    } catch (e) {
      // The lookup failed (busy or offline): carry on with a blank product the person fills in.
      ctx.toast(errMsg(e));
      setProduct({ barcode: code, found: false, name: null, brand: null, size: null, ingredients_text: null, allergens: [], categories: [], image_url: null, source: null });
      setPhase("product");
    }
  }

  async function fromPhoto(file: File) {
    try {
      const det = await getDetector();
      const hits = await det.detect(await createImageBitmap(file));
      if (!hits.length) ctx.toast("No barcode found in that photo. Get closer so the barcode fills most of the picture, or type the numbers.");
      else await found(hits[0].rawValue);
    } catch (e) { ctx.toast(errMsg(e)); } finally { if (photoRef.current) photoRef.current.value = ""; }
  }

  const next = () => { setProduct(null); setTyped(""); setPhase("camera"); };

  return (
    <div className="panel scanner" role="region" aria-label="Barcode scanner">
      <div className="scanner-head">
        <div className="grow">
          <h2>Scan barcodes</h2>
          <small className="muted">{added ? `${added} added so far. Keep going, or close when you’re done.` : "Point your camera at the barcode on a package. It reads it by itself."}</small>
        </div>
        <button type="button" className="sm" onClick={onClose}>Close</button>
      </div>

      {phase === "camera" && (
        <>
          {!camError && <Camera skip={skip} onCode={found} onError={setCamError} />}
          {camError && <p className="hint">{camError}</p>}
          <div className="scan-other">
            <button type="button" className="sm" onClick={() => photoRef.current?.click()}>Take a photo of the barcode</button>
            <input ref={photoRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && fromPhoto(e.target.files[0])} />
            <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) found(typed); }}>
              <input inputMode="numeric" autoComplete="off" aria-label="Barcode numbers" placeholder="Or type the numbers under the barcode"
                value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^\d ]/g, ""))} />
              <button type="submit" className="sm" disabled={typed.replace(/\D/g, "").length < 8}>Look up</button>
            </form>
          </div>
        </>
      )}

      {phase === "looking" && <p className="muted" role="status">Looking up that product…</p>}

      {phase === "product" && product && (
        <ProductForm key={product.barcode} ctx={ctx} product={product} to={to} onCancel={next}
          onAdded={() => { setAdded((n) => n + 1); setSkip({ code: product.barcode, until: Date.now() + 4000 }); next(); }} />
      )}
    </div>
  );
}

// Live camera with a barcode guide box. Calls onCode once the same code is read twice in a row (fewer misreads).
export function Camera({ skip, onCode, onError }: { skip: { code: string; until: number } | null; onCode: (code: string) => void; onError: (msg: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stop = false;
    let timer = 0;
    let last = "";
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        onError("This browser can’t use the camera here. Take a photo of the barcode or type its numbers instead.");
        return;
      }
      try {
        const [s, det] = await Promise.all([
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
          getDetector(),
        ]);
        stream = s;
        if (stop || !video.current) return s.getTracks().forEach((t) => t.stop());
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
        setReady(true);
        const tick = async () => {
          if (stop || !video.current) return;
          if (video.current.readyState >= 2) {
            try {
              const hits = await det.detect(video.current);
              let code: string | undefined = hits[0]?.rawValue;
              if (code && skip && Date.now() < skip.until && normalizeBarcode(code) === skip.code) code = undefined;
              if (code && code === last) { stop = true; return onCode(code); }
              last = code ?? "";
            } catch { /* a frame that couldn't be read */ }
          }
          if (!stop) timer = window.setTimeout(tick, 180);
        };
        tick();
      } catch (e) {
        const name = (e as { name?: string }).name;
        onError(name === "NotAllowedError"
          ? "Camera access is off for this app. Allow the camera in your browser or phone settings, or take a photo of the barcode or type its numbers."
          : name === "NotFoundError" ? "No camera found. Take a photo of the barcode or type its numbers instead."
          : "Couldn’t start the camera. Take a photo of the barcode or type its numbers instead.");
      }
    })();
    return () => { stop = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="scan-view">
      <video ref={video} muted playsInline aria-label="Camera view" />
      <div className="scan-guide" aria-hidden="true" />
      {!ready && <p className="scan-wait">Starting the camera…</p>}
    </div>
  );
}

function ProductForm({ ctx, product: p, to: main, onAdded, onCancel }: { ctx: Ctx; product: Product; to: "pantry" | "list"; onAdded: () => void; onCancel: () => void }) {
  const known = p.found;
  const [item, setItem] = useState(p.saved_as ?? guessItem(ctx, p) ?? "");
  const size = sizeToQty(p.size);
  const [amount, setAmount] = useState(size.amount);
  const [unit, setUnit] = useState<string | null>(size.unit);
  const [name, setName] = useState(p.name ?? "");
  const [brand, setBrand] = useState(p.brand ?? "");
  const [pack, setPack] = useState(p.size ?? "");
  const [ingredients, setIngredients] = useState(p.ingredients_text ?? "");
  const [showIngredients, setShowIngredients] = useState(false);
  const [busy, setBusy] = useState(false);

  const ing = findItem(ctx, item);
  const amt = parseAmount(amount);
  const badAmount = amount.trim() !== "" && amt === null;
  const { labels, clash } = allergenInfo(p.allergens, ctx.cooking.avoid_allergens ?? []);

  async function add(to: "pantry" | "list") {
    if (!item.trim() || busy || badAmount) return;
    setBusy(true);
    const { error } = await supabase.rpc("add_scanned_item", {
      p_household: ctx.householdId, p_barcode: p.barcode, p_name: item.trim(),
      p_quantity: amt ? formatQty(amt, unit ?? profileFor(ing).units[0]) : null,
      p_product_name: name.trim() || null, p_brand: brand.trim() || null, p_size: pack.trim() || null,
      p_ingredients_text: ingredients.trim() || null, p_to: to,
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Added ${item.trim()}${brand.trim() ? ` (${brand.trim()})` : ""} to ${to === "pantry" ? "the pantry" : "your market list"}`);
    ctx.refresh();
    onAdded();
  }

  return (
    <form className="scan-product" onSubmit={(e) => { e.preventDefault(); add(main); }}>
      <div className="scan-product-head">
        {p.image_url && <img src={p.image_url} alt="" width={72} height={72} loading="lazy" referrerPolicy="no-referrer" />}
        <div className="grow">
          {known ? (
            <>
              <b className="scan-name">{name || "Unnamed product"}</b>
              <small className="muted">{[brand, pack].filter(Boolean).join(", ")}</small>
            </>
          ) : (
            <>
              <b className="scan-name">New to us</b>
              <small className="muted">This barcode isn’t in the product database yet. Say what it is once and the app remembers it next time.</small>
            </>
          )}
          <small className="muted sku">Barcode {p.barcode}</small>
        </div>
      </div>

      {clash.length > 0 && <p className="scan-warn" role="alert">Contains {clash.join(" and ")}, which your cooking settings say to avoid.</p>}
      {labels.length > 0 && clash.length === 0 && <p className="hint">Contains {labels.join(", ")}</p>}

      <div className="scan-fields">
        <label className="field">
          <span>Counts as</span>
          <ItemSearch items={ctx} label="Counts as" placeholder="e.g. spaghetti" value={item} onChange={setItem} />
          <small className="muted">The pantry item recipes look for. {p.saved_as ? "You picked this last time." : item ? "Our best guess, change it if it’s wrong." : "Pick or type one."}</small>
        </label>
        <div className="field">
          <span>How much</span>
          <QtyPick ing={ing} amount={amount} unit={unit} onAmount={setAmount} onUnit={setUnit} />
        </div>
        {!known && (
          <>
            <label className="field"><span>Product name</span>
              <input value={name} maxLength={200} placeholder="e.g. Organic Spaghetti" onChange={(e) => setName(e.target.value)} /></label>
            <label className="field"><span>Brand</span>
              <input value={brand} maxLength={200} placeholder="e.g. Barilla" onChange={(e) => setBrand(e.target.value)} /></label>
            <label className="field"><span>Size on the package</span>
              <input value={pack} maxLength={80} placeholder="e.g. 16 oz" onChange={(e) => setPack(e.target.value)} /></label>
          </>
        )}
      </div>

      {known ? (
        ingredients ? (
          <div className="scan-ingredients">
            <button type="button" className="link sm" aria-expanded={showIngredients} onClick={() => setShowIngredients(!showIngredients)}>
              {showIngredients ? "Hide ingredients" : "Show ingredients"}</button>
            {showIngredients && <p className="small">{ingredients}</p>}
          </div>
        ) : null
      ) : (
        <label className="field"><span>Ingredients (optional)</span>
          <textarea rows={3} maxLength={4000} value={ingredients} placeholder="Copy them from the label if you like"
            onChange={(e) => setIngredients(e.target.value)} /></label>
      )}

      <div className="row gap">
        <button type="submit" className="primary" disabled={!item.trim() || busy || badAmount}>{main === "pantry" ? "Add to pantry" : "Add to market list"}</button>
        <button type="button" disabled={!item.trim() || busy || badAmount} onClick={() => add(main === "pantry" ? "list" : "pantry")}>{main === "pantry" ? "Add to market list" : "Add to pantry"}</button>
        <button type="button" className="ghost" onClick={onCancel}>Scan another</button>
      </div>
      {p.source === "openfoodfacts" && (
        <p className="hint credit">Product info from <a href={`https://world.openfoodfacts.org/product/${p.barcode}`} target="_blank" rel="noreferrer">Open Food Facts</a>, open data (ODbL).</p>
      )}
    </form>
  );
}
