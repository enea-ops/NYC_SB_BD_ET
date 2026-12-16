import { useState } from "react";
import { supabase, errMsg } from "../supabase";
import type { RecipePayload } from "./RecipeEditor";

// Where an imported recipe came from. Saved with it and shown as its source.
export interface RecipeSource { url: string | null; name: string | null; author: string | null }
export interface ImportDraft { recipe: RecipePayload; source: RecipeSource; warnings: string[]; method: string }

const MAX_PDF_MB = 8;

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("We couldn't read that file"));
    r.readAsDataURL(file);
  });
}

// Step one of an import: read a web page or a PDF into a draft. Nothing is saved until the
// person checks the draft in the recipe editor.
export default function ImportRecipe({ onDraft, onCancel }: { onDraft: (d: ImportDraft) => void; onCancel: () => void }) {
  const [from, setFrom] = useState<"url" | "pdf">("url");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function read(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    let body: Record<string, string>;
    if (from === "url") {
      if (!/^https?:\/\/\S+\.\S+/i.test(url.trim())) { setError("Paste the full link to the recipe, starting with https://"); return; }
      body = { action: "url", url: url.trim() };
    } else {
      if (!file) { setError("Pick a PDF"); return; }
      if (file.type && file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) { setError("That file isn't a PDF"); return; }
      if (file.size > MAX_PDF_MB * 1024 * 1024) { setError(`That PDF is too big. Try one under ${MAX_PDF_MB} MB`); return; }
      body = { action: "pdf", file_name: file.name, pdf_base64: await fileToBase64(file) };
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("recipe-import", { body });
      if (error) throw new Error((await error.context?.json?.())?.error ?? error.message);
      onDraft(data as ImportDraft);
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  }

  return (
    <form className="tray import-recipe" onSubmit={read} noValidate>
      <div className="row gap wrap">
        <h2 className="grow">Import a recipe</h2>
        <button type="button" className="ghost sm" onClick={onCancel}>Cancel</button>
      </div>
      <p>Bring in a recipe you found online or have as a PDF. You'll see it in the editor to check and fix before it's saved.</p>
      <div className="seg" role="radiogroup" aria-label="Import from">
        <button type="button" role="radio" aria-checked={from === "url"} className={from === "url" ? "on" : ""} onClick={() => { setFrom("url"); setError(null); }}>From a website</button>
        <button type="button" role="radio" aria-checked={from === "pdf"} className={from === "pdf" ? "on" : ""} onClick={() => { setFrom("pdf"); setError(null); }}>From a PDF</button>
      </div>
      {from === "url" ? (
        <label className="field">Link to the recipe
          <input type="url" inputMode="url" autoComplete="off" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.example.com/lemon-chicken" />
        </label>
      ) : (
        <label className="field">PDF file (up to {MAX_PDF_MB} MB)
          <input type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
      )}
      <p className="hint">Imported recipes stay private to your household and keep a credit to where they came from. Because they're someone else's work, they can't be shared to the Community or the catalog, unless it's a recipe you wrote yourself.</p>
      {error && <p className="note error" role="alert">{error}</p>}
      <div className="row gap">
        <button type="submit" className="primary" disabled={busy}>{busy ? "Reading the recipe…" : "Read recipe"}</button>
        {busy && <span className="hint">This can take up to a minute.</span>}
      </div>
    </form>
  );
}
