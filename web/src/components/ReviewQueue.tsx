import { useCallback, useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { useTaxonomy } from "../library";
import { ago } from "../social";
import type { RecipePayload } from "./RecipeEditor";
import RecipePreview from "./RecipePreview";

interface Submission {
  id: number; title: string; status: string; created_at: string; credit_name: string; submitter_handle: string | null;
  snapshot: RecipePayload; warnings: string[]; blockers: string[]; catalog_recipe_id: number | null;
  review_note: string | null; reviewed_at: string | null; consent_version: string;
}

// App admins only. The database refuses every call here for anyone else.
export default function ReviewQueue({ ctx }: { ctx: Ctx }) {
  const tax = useTaxonomy();
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState<Submission[] | null>(null);

  const load = useCallback(() => {
    supabase.rpc("review_queue", { p_status: status }).then(({ data, error }) => {
      if (error) ctx.toast(errMsg(error));
      setRows((data ?? []) as Submission[]);
    });
  }, [status, ctx]);
  useEffect(() => { load(); }, [load]);

  return (
    <section className="review-queue">
      <div className="section"><h2>Catalog submissions</h2><small>Only app admins see this</small></div>
      <div className="seg" role="group" aria-label="Status">
        {[["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Not accepted"], ["withdrawn", "Withdrawn"]].map(([id, l]) => (
          <button type="button" key={id} className={status === id ? "on" : ""} aria-pressed={status === id} onClick={() => setStatus(id)}>{l}</button>
        ))}
      </div>
      {rows === null && <p className="hint">Loading…</p>}
      {rows?.length === 0 && <div className="empty"><p>{status === "pending" ? "Nothing waiting for review." : "Nothing here."}</p></div>}
      <ul className="mine-list">
        {rows?.map((s) => <Item key={s.id} s={s} tax={tax} ctx={ctx} onDone={load} />)}
      </ul>
    </section>
  );
}

function Item({ s, tax, ctx, onDone }: { s: Submission; tax: ReturnType<typeof useTaxonomy>; ctx: Ctx; onDone: () => void }) {
  const [open, setOpen] = useState(s.status === "pending");
  const [note, setNote] = useState("");
  const [against, setAgainst] = useState("");
  const [busy, setBusy] = useState(false);
  const infant = !!s.snapshot.infant;

  async function decide(approve: boolean) {
    setBusy(true);
    const { error } = await supabase.rpc("review_submission", {
      p_id: s.id, p_approve: approve, p_note: note.trim() || null, p_reviewed_against: infant ? against.trim() || null : null,
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(approve ? "Approved and added to the catalog" : "Sent back to the author");
    ctx.refresh(); onDone();
  }
  async function unpublish() {
    const reason = window.prompt("Why remove it from the catalog? The author will see this.");
    if (!reason || !s.catalog_recipe_id) return;
    const { error } = await supabase.rpc("unpublish_catalog_recipe", { p_recipe: s.catalog_recipe_id, p_note: reason });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Removed from the catalog"); ctx.refresh(); onDone();
  }

  return (
    <li className="panel mine-row">
      <div className="row gap wrap">
        <div className="grow">
          <b>{s.title}</b>
          <div className="small muted">By {s.credit_name}{s.submitter_handle ? ` (@${s.submitter_handle})` : ""} · <span className="mono">{ago(s.created_at)}</span> · terms {s.consent_version}</div>
        </div>
        {infant && <span className="pill">Infant recipe</span>}
        <button type="button" className="sm ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"}</button>
      </div>
      {s.blockers.map((b) => <p key={b} className="note error">{b}</p>)}
      {s.warnings.map((w) => <p key={w} className="note">{w}</p>)}
      {s.review_note && <p className="hint">Review note: {s.review_note}</p>}
      {open && <RecipePreview p={s.snapshot} tax={tax} />}
      {s.status === "pending" && (
        <div className="tray">
          <p>Check that it reads as the author's own recipe, the amounts are in US measures, the steps are safe (cooking temperatures, raw egg, allergens), and the tags match.</p>
          {infant && (
            <label className="field">Checked against (required for infant recipes)
              <input value={against} maxLength={300} onChange={(e) => setAgainst(e.target.value)} placeholder="CDC infant and toddler nutrition guidance; AAP HealthyChildren.org" />
            </label>
          )}
          <label className="field">Note to the author<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Required if you send it back" /></label>
          <div className="row gap">
            <button type="button" className="primary sm" disabled={busy || s.blockers.length > 0 || (infant && !against.trim())} onClick={() => decide(true)}>Approve</button>
            <button type="button" className="sm" disabled={busy || !note.trim()} onClick={() => decide(false)}>Send back</button>
          </div>
        </div>
      )}
      {s.status === "approved" && s.catalog_recipe_id && <div className="actions"><button type="button" className="sm ghost" onClick={unpublish}>Remove from catalog</button></div>}
    </li>
  );
}
