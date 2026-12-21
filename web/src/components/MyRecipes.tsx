import { useCallback, useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg, MEAL_LABEL, type Meal } from "../supabase";
import { SKILL_LABEL, fmtMinutes, useTaxonomy } from "../library";
import { tagify } from "../social";
import RecipeEditor, { type RecipePayload } from "./RecipeEditor";
import RecipePreview from "./RecipePreview";
import ImportRecipe, { type ImportDraft, type ImportStart } from "./ImportRecipe";
import type { ScanRequest } from "./Scan";
import Who from "./Who";
import ShareLink from "./ShareLink";
import CookMode from "./CookMode";

interface Mine {
  id: number; title: string; meal_type: Meal; skill_level: string; total_minutes: number; overnight: boolean; source: string;
  author_is_me: boolean | null; updated_at: string; submission_id: number | null; submission_status: string | null;
  review_note: string | null; submitted_at: string | null; catalog_recipe_id: number | null; edited_since_submission: boolean;
  imported: boolean; source_name: string | null; source_url: string | null; source_author: string | null;
  added_by: string | null;
}

// Shown to the author and stored with each submission, so we know exactly what they agreed to.
export const CONSENT_VERSION = "2026-12-15";
export const CONSENT_TEXT =
  "I wrote this recipe myself, or it is a family recipe I have the right to share. It is not copied from a cookbook, " +
  "website or other published source. I keep ownership of it, and I give Tote & Table a free, non-exclusive, worldwide " +
  "license to publish, display and lightly edit it (for measurements, spelling and safety notes) in the app's recipe " +
  "catalog, credited to the name I give. Tote & Table may decline or remove it, and I can ask for it to be taken down at any time.";

const STATUS: Record<string, string> = {
  pending: "Waiting for review", approved: "In the catalog", rejected: "Not accepted", withdrawn: "Withdrawn",
};

export default function MyRecipes({ ctx, scanReq }: { ctx: Ctx; scanReq?: ScanRequest | null }) {
  const tax = useTaxonomy();
  const [rows, setRows] = useState<Mine[] | null>(null);
  const [editing, setEditing] = useState<number | "new" | null>(null);
  const [panel, setPanel] = useState<{ id: number; kind: "share" | "submit" | "view" | "own" } | null>(null);
  const [importing, setImporting] = useState(false);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [start, setStart] = useState<ImportStart | null>(null);
  const [cook, setCook] = useState<{ id: number; title: string; p: RecipePayload } | null>(null);

  async function cookMode(r: Mine) {
    const { data, error } = await supabase.rpc("get_recipe_for_edit", { p_id: r.id });
    if (error) return ctx.toast(errMsg(error));
    const p = data as RecipePayload;
    if (!p?.steps?.length) return ctx.toast("Add some steps to this recipe to cook from it.");
    setCook({ id: r.id, title: p.title || r.title, p });
  }
  // "Snap a cookbook page" in the Scan menu, or a link shared to the app: open the import with it.
  useEffect(() => {
    if (!scanReq || scanReq.kind !== "recipe" || Date.now() - scanReq.at > 5000) return;
    setDraft(null); setEditing(null);
    setStart(scanReq.link ? { from: "url", url: scanReq.link } : { from: "photos", files: scanReq.files ?? (scanReq.file ? [scanReq.file] : []) });
    setImporting(true);
  }, [scanReq?.at]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    supabase.rpc("my_recipes", { p_household: ctx.householdId }).then(({ data, error }) => {
      if (error) ctx.toast(errMsg(error));
      setRows((data ?? []) as Mine[]);
    });
  }, [ctx]);
  useEffect(() => { load(); }, [load, ctx.version]);

  if (draft) {
    return <RecipeEditor ctx={ctx} recipeId={null} draft={draft} onDone={() => { setDraft(null); setImporting(false); setStart(null); load(); }} />;
  }
  if (importing) {
    return <ImportRecipe key={start ? JSON.stringify([start.from, scanReq?.at]) : "new"} start={start} onDraft={setDraft} onCancel={() => { setImporting(false); setStart(null); }} />;
  }
  if (editing !== null) {
    return <RecipeEditor ctx={ctx} recipeId={editing === "new" ? null : editing} onDone={() => { setEditing(null); load(); }} />;
  }

  async function withdraw(id: number) {
    const { error } = await supabase.rpc("withdraw_submission", { p_id: id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Submission withdrawn"); load();
  }
  async function remove(r: Mine) {
    if (!window.confirm(`Delete "${r.title}" from your household? A copy already in the catalog stays there.`)) return;
    const { error } = await supabase.from("recipes").delete().eq("id", r.id);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Recipe deleted"); load(); ctx.refresh();
  }

  return (
    <section className="my-recipes">
      <div className="section">
        <h2>Your household's recipes</h2>
        <div className="row gap wrap">
          <button type="button" onClick={() => { setStart(null); setImporting(true); }}>Import: link, photo or PDF</button>
          <button type="button" className="primary" onClick={() => setEditing("new")}>Write a recipe</button>
        </div>
      </div>
      <p className="hint">Everyone in your household sees and can cook these{ctx.people.length > 1 ? ", and the initials show who added each one" : ""}. Nobody else does. Share one with your followers, or submit it to the main catalog for everyone. Catalog submissions are checked by the Tote & Table team first.</p>
      {rows === null && <p className="hint">Loading…</p>}
      {rows?.length === 0 && (
        <div className="empty"><p>No recipes of your own yet. Write down a family favorite, and it will show up in your recipe matches alongside the library.</p></div>
      )}
      <ul className="mine-list">
        {rows?.map((r) => (
          <li key={r.id} className="panel mine-row">
            <div className="row gap wrap">
              <div className="grow">
                <b>{r.title}</b><Who people={ctx.people} id={r.added_by} verb={r.imported ? "Imported" : "Added"} />
                <div className="small muted mono">
                  {MEAL_LABEL[r.meal_type]} · {SKILL_LABEL[r.skill_level] ?? r.skill_level} · {r.overnight ? "overnight" : fmtMinutes(r.total_minutes)}
                  {r.source === "ai" ? " · from the AI chef" : ""}
                </div>
                {r.imported && (
                  <div className="small muted">Imported from {r.source_url
                    ? <a href={r.source_url} target="_blank" rel="noreferrer">{r.source_name || r.source_url.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0]}</a>
                    : r.source_name}{r.source_author ? `, recipe by ${r.source_author}` : ""}</div>
                )}
              </div>
              {r.submission_status && <span className={`pill status-${r.submission_status}`}>{STATUS[r.submission_status]}</span>}
              {!r.submission_status && r.catalog_recipe_id && <span className="pill status-approved">In the catalog</span>}
            </div>
            {r.submission_status === "rejected" && r.review_note && <p className="note">Reviewer: {r.review_note}</p>}
            {r.submission_status === "approved" && r.edited_since_submission && <p className="hint">You've edited this since it was accepted. Submit again to update the catalog copy.</p>}
            {r.submission_status === "pending" && r.edited_since_submission && <p className="hint">Edits made after submitting aren't part of the review. Withdraw and submit again to include them.</p>}
            <div className="actions row gap wrap">
              <button type="button" className="sm" onClick={() => setPanel(panel?.id === r.id && panel.kind === "view" ? null : { id: r.id, kind: "view" })}>View</button>
              <button type="button" className="sm" onClick={() => cookMode(r)}>Cook mode</button>
              <button type="button" className="sm" onClick={() => setEditing(r.id)}>Edit</button>
              {r.imported
                ? <button type="button" className="sm ghost" onClick={() => setPanel({ id: r.id, kind: "own" })}>It's my own recipe</button>
                : <>
                  <button type="button" className="sm" onClick={() => setPanel({ id: r.id, kind: "share" })}>Share with followers</button>
                  <ShareLink ctx={ctx} target={{ kind: "recipe", recipeId: r.id, title: r.title }} />
                  {r.submission_status === "pending"
                    ? <button type="button" className="sm ghost" onClick={() => withdraw(r.submission_id!)}>Withdraw from review</button>
                    : r.source !== "ai" && <button type="button" className="sm" onClick={() => setPanel({ id: r.id, kind: "submit" })}>{r.catalog_recipe_id ? "Submit an update" : "Submit to catalog"}</button>}
                </>}
              <button type="button" className="sm ghost" onClick={() => remove(r)}>Delete</button>
            </div>
            {panel?.id === r.id && panel.kind === "view" && <Preview id={r.id} tax={tax} />}
            {panel?.id === r.id && panel.kind === "share" && <SharePanel ctx={ctx} recipe={r} onDone={() => setPanel(null)} />}
            {panel?.id === r.id && panel.kind === "submit" && <SubmitPanel ctx={ctx} recipe={r} onDone={() => { setPanel(null); load(); }} />}
            {panel?.id === r.id && panel.kind === "own" && <OwnPanel ctx={ctx} recipe={r} onDone={(changed) => { setPanel(null); if (changed) load(); }} />}
          </li>
        ))}
      </ul>
      {cook && (
        <CookMode title={cook.title} steps={cook.p.steps} saveKey={`recipe-${cook.id}`}
          ingredients={cook.p.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, note: i.note, optional: i.optional }))}
          servingsNote={cook.p.servings ? `Serves ${cook.p.servings}` : undefined}
          onClose={() => setCook(null)} />
      )}
    </section>
  );
}

// Imported recipes stay in the household. Someone who imported their own recipe (from their blog,
// or a PDF they wrote) can say so, which lets them share it like any other recipe.
function OwnPanel({ ctx, recipe, onDone }: { ctx: Ctx; recipe: Mine; onDone: (changed: boolean) => void }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    const { error } = await supabase.rpc("set_my_recipe_source", {
      p_recipe: recipe.id, p_own: true,
      p_source: { url: recipe.source_url, name: recipe.source_name, author: recipe.source_author },
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Marked as your own recipe. You can share it now");
    onDone(true);
  }
  return (
    <div className="tray">
      <p>Imported recipes stay in your household because they're usually someone else's work. If you wrote this one yourself (say it's from your own blog or your family's recipe file), you can mark it as yours, and then share it with followers or submit it to the catalog.</p>
      <label className="check-row"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I wrote this recipe myself, or it's my family's. It isn't copied from someone else's website, book or magazine.</label>
      <div className="row gap">
        <button type="button" className="primary sm" disabled={!sure || busy} onClick={confirm}>{busy ? "Saving…" : "Mark as my own"}</button>
        <button type="button" className="ghost sm" onClick={() => onDone(false)}>Cancel</button>
      </div>
    </div>
  );
}

function Preview({ id, tax }: { id: number; tax: ReturnType<typeof useTaxonomy> }) {
  const [p, setP] = useState<RecipePayload | null>(null);
  useEffect(() => { supabase.rpc("get_recipe_for_edit", { p_id: id }).then(({ data }) => setP(data as RecipePayload)); }, [id]);
  return p ? <RecipePreview p={p} tax={tax} /> : <p className="hint">Loading…</p>;
}

function SharePanel({ ctx, recipe, onDone }: { ctx: Ctx; recipe: Mine; onDone: () => void }) {
  const [audience, setAudience] = useState<"followers" | "public">("followers");
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  async function share() {
    setBusy(true);
    const { error } = await supabase.rpc("publish_post", {
      p_kind: "recipe", p_title: recipe.title, p_body: note.trim() || null,
      p_tags: tags.split(/[,\s]+/).map(tagify).filter(Boolean).slice(0, 8),
      p_audience: audience, p_household: ctx.householdId, p_recipe: recipe.id,
    });
    setBusy(false);
    if (error) { if (/profile/i.test(error.message)) setNeedsProfile(true); else ctx.toast(errMsg(error)); return; }
    ctx.toast(audience === "public" ? "Shared in the Community feed" : "Shared with your followers");
    onDone();
  }
  if (needsProfile) return (
    <div className="tray">
      <p>Set up your Community profile first, then you can share recipes with your followers.</p>
      <div className="row gap"><button type="button" className="primary sm" onClick={() => ctx.go("social")}>Go to Community</button><button type="button" className="ghost sm" onClick={onDone}>Cancel</button></div>
    </div>
  );
  return (
    <div className="tray">
      <p>Posts a copy of the recipe (ingredients, amounts and steps) to the Community feed. Later edits don't change the post.</p>
      <label className="field">Who sees it
        <select value={audience} onChange={(e) => setAudience(e.target.value as "followers" | "public")}>
          <option value="followers">Your followers</option>
          <option value="public">Everyone (if your profile is public)</option>
        </select>
      </label>
      <label className="field">Note<textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional: a tip or the story behind it" /></label>
      <label className="field">Tags<input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="weeknight, budget" /></label>
      <div className="row gap"><button type="button" className="primary sm" disabled={busy} onClick={share}>{busy ? "Sharing…" : "Share"}</button><button type="button" className="ghost sm" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

function SubmitPanel({ ctx, recipe, onDone }: { ctx: Ctx; recipe: Mine; onDone: () => void }) {
  const [credit, setCredit] = useState("");
  const [original, setOriginal] = useState(false);
  const [license, setLicense] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    supabase.from("profiles").select("display_name,handle").maybeSingle()
      .then(({ data }) => { if (data) setCredit((data as { display_name: string | null; handle: string }).display_name || "@" + (data as { handle: string }).handle); });
  }, []);
  async function submit() {
    setBusy(true); setError(null);
    const { error } = await supabase.rpc("submit_recipe", {
      p_recipe: recipe.id, p_credit_name: credit.trim(), p_original: original, p_license: license,
      p_consent_version: CONSENT_VERSION, p_consent_text: CONSENT_TEXT,
    });
    setBusy(false);
    if (error) { setError(errMsg(error)); return; }
    ctx.toast("Submitted. We'll let you know when it's reviewed"); onDone();
  }
  return (
    <div className="tray">
      <p>The catalog is the shared library everyone in Tote & Table can browse. A person on the Tote & Table team checks each recipe before it goes in. You'll get a notification either way.</p>
      <label className="field">Credit it to<input maxLength={60} value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="Your name or handle" /></label>
      <fieldset className="privacy">
        <legend>Contributor terms</legend>
        <label className="check-row"><input type="checkbox" checked={original} onChange={(e) => setOriginal(e.target.checked)} /> This is my own recipe (or my family's), not copied from a cookbook or website.</label>
        <label className="check-row"><input type="checkbox" checked={license} onChange={(e) => setLicense(e.target.checked)} /> <span>{CONSENT_TEXT}</span></label>
      </fieldset>
      <p className="hint">The catalog needs a description, prep and cook times, and who it's for. Baby recipes need complete safety notes.</p>
      {error && <p className="note error" role="alert">{error}</p>}
      <div className="row gap">
        <button type="button" className="primary sm" disabled={busy || !original || !license || !credit.trim()} onClick={submit}>{busy ? "Submitting…" : "Submit for review"}</button>
        <button type="button" className="ghost sm" onClick={onDone}>Cancel</button>
      </div>
    </div>
  );
}
