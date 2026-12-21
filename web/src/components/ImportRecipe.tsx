import { useEffect, useMemo, useRef, useState } from "react";
import { supabase, errMsg } from "../supabase";
import type { RecipePayload } from "./RecipeEditor";
import { shrinkPhoto } from "./Scan";

// Where an imported recipe came from. Saved with it and shown as its source.
export interface RecipeSource { url: string | null; name: string | null; author: string | null }
export interface ImportDraft { recipe: RecipePayload; source: RecipeSource; warnings: string[]; method: string }

// How to open the import: straight to photos (from the Scan menu) or with a shared link filled in.
export type ImportStart = { from: "photos"; files: File[] } | { from: "url"; url: string };

type From = "url" | "photos" | "pdf" | "text";
const MAX_PDF_MB = 8;
const MAX_PHOTOS = 8;

function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("We couldn't read that file"));
    r.readAsDataURL(file);
  });
}

// Which social site a link is from, so we can set expectations before reading it.
export function socialSite(link: string): string | null {
  let h = "";
  try { h = new URL(link.trim()).hostname.toLowerCase().replace(/^(www|m|vm|vt)\./, ""); } catch { return null; }
  if (/^(youtube\.com|youtu\.be)$/.test(h)) return "YouTube";
  if (/(^|\.)tiktok\.com$/.test(h)) return "TikTok";
  if (/^(instagram\.com|instagr\.am)$/.test(h)) return "Instagram";
  if (/^(facebook\.com|fb\.watch|fb\.com)$/.test(h)) return "Facebook";
  if (/^(pinterest\.[a-z.]+|pin\.it)$/.test(h)) return "Pinterest";
  return null;
}
const SITE_TIP: Record<string, string> = {
  YouTube: "We'll read the video's description, a recipe link in it, or what's said in the video.",
  TikTok: "We'll read the caption, or a recipe link in it.",
  Instagram: "Instagram often hides posts from apps. If it doesn't work, copy the caption and paste it, or screenshot the recipe.",
  Facebook: "Facebook often hides posts from apps. If it doesn't work, copy the post text and paste it.",
  Pinterest: "We'll follow the pin to the site it was saved from.",
};

// Step one of an import: read a web page, social post, photos or a PDF into a draft. Nothing is saved
// until the person checks the draft in the recipe editor.
export default function ImportRecipe({ onDraft, onCancel, start }: { onDraft: (d: ImportDraft) => void; onCancel: () => void; start?: ImportStart | null }) {
  const [from, setFrom] = useState<From>(start?.from ?? "url");
  const [text, setText] = useState("");
  const [url, setUrl] = useState(start?.from === "url" ? start.url : "");
  const [file, setFile] = useState<File | null>(null);
  const [photos, setPhotos] = useState<File[]>(start?.from === "photos" ? start.files.slice(0, MAX_PHOTOS) : []);
  const [book, setBook] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ msg: string; next?: From } | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const thumbs = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => thumbs.forEach((t) => URL.revokeObjectURL(t)), [thumbs]);
  const site = from === "url" ? socialSite(url) : null;

  const go = (f: From) => { setFrom(f); setError(null); };
  function addPhotos(list: FileList | null) {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!picked.length) return;
    const all = [...photos, ...picked];
    if (all.length > MAX_PHOTOS) setError({ msg: `Up to ${MAX_PHOTOS} photos at a time. We kept the first ${MAX_PHOTOS}.` });
    else setError(null);
    setPhotos(all.slice(0, MAX_PHOTOS));
  }
  const movePhoto = (i: number, by: -1 | 1) => setPhotos((ps) => {
    const out = [...ps]; const j = i + by;
    if (j < 0 || j >= out.length) return ps;
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  });

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let body: Record<string, unknown>;
    setBusy(true);
    try {
      if (from === "url") {
        if (!/^https?:\/\/\S+\.\S+/i.test(url.trim())) throw new Error("Paste the full link to the recipe or post, starting with https://");
        body = { action: "url", url: url.trim() };
      } else if (from === "text") {
        if (text.trim().length < 40) throw new Error("Paste the whole recipe: the ingredients and the steps");
        body = { action: "text", text: text.trim() };
        if (/^https?:\/\/\S+/i.test(url.trim())) body.url = url.trim();
      } else if (from === "photos") {
        if (!photos.length) throw new Error("Add a photo of the recipe");
        // Phone photos are big and often HEIC: send each as a JPEG no wider than 2000px.
        const small = await Promise.all(photos.map((p) => shrinkPhoto(p, 2000)));
        body = {
          action: "photos",
          photos: await Promise.all(small.map(async (p) => ({ media_type: /png|webp|gif/.test(p.type) ? p.type : "image/jpeg", data: await fileToBase64(p) }))),
          ...(book.trim() ? { book: book.trim() } : {}),
          ...(bookAuthor.trim() ? { author: bookAuthor.trim() } : {}),
        };
      } else {
        if (!file) throw new Error("Pick a PDF");
        if (file.type && file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) throw new Error("That file isn't a PDF");
        if (file.size > MAX_PDF_MB * 1024 * 1024) throw new Error(`That PDF is too big. Try one under ${MAX_PDF_MB} MB`);
        body = { action: "pdf", file_name: file.name, pdf_base64: await fileToBase64(file) };
      }
      const { data, error } = await supabase.functions.invoke("recipe-import", { body });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        setError({ msg: detail?.error ?? error.message, next: detail?.next });
        return;
      }
      onDraft(data as ImportDraft);
    } catch (err) { setError({ msg: errMsg(err) }); } finally { setBusy(false); }
  }

  // After an error, offer the way that will work: pasting, or photos.
  const next = error?.next ?? (from === "url" && error && /"Paste/.test(error.msg) ? "text" : undefined);

  return (
    <form className="tray import-recipe" onSubmit={read} noValidate>
      <div className="row gap wrap">
        <h2 className="grow">Import a recipe</h2>
        <button type="button" className="ghost sm" onClick={onCancel}>Cancel</button>
      </div>
      <p>Bring in a recipe from a website, a social media post, a cookbook page or a PDF. You'll see it in the editor to check and fix before it's saved.</p>
      <div className="seg import-from" role="radiogroup" aria-label="Import from">
        <button type="button" role="radio" aria-checked={from === "url"} className={from === "url" ? "on" : ""} onClick={() => go("url")}>Link</button>
        <button type="button" role="radio" aria-checked={from === "photos"} className={from === "photos" ? "on" : ""} onClick={() => go("photos")}>Photos</button>
        <button type="button" role="radio" aria-checked={from === "pdf"} className={from === "pdf" ? "on" : ""} onClick={() => go("pdf")}>PDF</button>
        <button type="button" role="radio" aria-checked={from === "text"} className={from === "text" ? "on" : ""} onClick={() => go("text")}>Paste</button>
      </div>
      {from === "text" ? (
        <>
          <label className="field">The recipe
            <textarea rows={10} maxLength={40000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Copy the ingredients and steps from a page, a post's caption or an email and paste them here" />
          </label>
          <label className="field">Where it's from (optional)
            <input type="url" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.instagram.com/p/… or a website" />
          </label>
          <p className="hint">Handy for Instagram captions and sites that don't let apps read their pages. On Instagram, tap the caption's "more", then press and hold to copy it.</p>
        </>
      ) : from === "url" ? (
        <>
          <label className="field">Link to the recipe or post
            <input type="url" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.example.com/lemon-chicken" />
          </label>
          <p className="hint">{site ? SITE_TIP[site] : "Works with recipe websites and with YouTube, TikTok, Instagram, Facebook and Pinterest posts. Use Share > Copy link in the app, then paste it here."}</p>
        </>
      ) : from === "photos" ? (
        <>
          <p className="hint">Take a photo of each cookbook or magazine page, a recipe card, or screenshots of a post or video. Shoot straight on in good light with the whole page in the frame.</p>
          {photos.length > 0 && (
            <ol className="import-photos">
              {photos.map((p, i) => (
                <li key={thumbs[i]}>
                  <img src={thumbs[i]} alt={`Page ${i + 1}`} />
                  <span className="hint">Page {i + 1}</span>
                  <span className="row">
                    {photos.length > 1 && <button type="button" className="ghost sm" disabled={i === 0} aria-label={`Move page ${i + 1} earlier`} onClick={() => movePhoto(i, -1)}>‹</button>}
                    {photos.length > 1 && <button type="button" className="ghost sm" disabled={i === photos.length - 1} aria-label={`Move page ${i + 1} later`} onClick={() => movePhoto(i, 1)}>›</button>}
                    <button type="button" className="ghost sm" aria-label={`Remove page ${i + 1}`} onClick={() => setPhotos(photos.filter((_, j) => j !== i))}>Remove</button>
                  </span>
                </li>
              ))}
            </ol>
          )}
          {photos.length < MAX_PHOTOS && (
            <button type="button" className={photos.length ? "" : "primary"} onClick={() => photoInput.current?.click()}>
              {photos.length ? "Add another page" : "Take or choose photos"}
            </button>
          )}
          <input ref={photoInput} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ""; }} />
          <div className="filter-grid">
            <label>Cookbook or magazine (optional)<input maxLength={120} value={book} onChange={(e) => setBook(e.target.value)} placeholder="So it's credited" /></label>
            <label>Author (optional)<input maxLength={120} value={bookAuthor} onChange={(e) => setBookAuthor(e.target.value)} /></label>
          </div>
        </>
      ) : (
        <label className="field">PDF file (up to {MAX_PDF_MB} MB)
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      <p className="hint">Imported recipes stay private to your household and keep a credit to where they came from. Because they're someone else's work, they can't be shared to the Community or the catalog, unless it's a recipe you wrote yourself, like a family recipe card.</p>
      {error && <p className="note error" role="alert">{error.msg}
        {next && next !== from && <> <button type="button" className="link" onClick={() => go(next)}>{next === "photos" ? "Use photos instead" : "Paste it instead"}</button></>}</p>}
      <div className="row gap">
        <button type="submit" className="primary" disabled={busy || (from === "photos" && !photos.length)}>{busy ? "Reading the recipe…" : "Read recipe"}</button>
        {busy && <span className="hint">This can take up to a minute.</span>}
      </div>
    </form>
  );
}
