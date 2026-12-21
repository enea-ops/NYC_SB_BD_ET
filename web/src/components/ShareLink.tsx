import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { appBase } from "../social";
import { track } from "../analytics";

// Public pages (…/?p=<token>): a page anyone can open without an account, ending with
// "Save to Tote and Table". The owner turns a link on here, copies or shares it, sees how many
// people opened and saved it, and can stop it.
export const PENDING_PUBLIC_KEY = "tote-pending-public";
export const publicLink = (token: string) => `${appBase()}?p=${token}`;

interface LinkInfo { token: string; opens: number; saves: number }
type Target = { kind: "recipe"; recipeId: number; title: string } | { kind: "event"; eventId: string; title: string };

// Phones get the share sheet (Messages, WhatsApp…); computers get the link copied.
const useSheet = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

const args = (t: Target) => t.kind === "recipe"
  ? { p_kind: "recipe", p_recipe: t.recipeId, p_event: null }
  : { p_kind: "event", p_recipe: null, p_event: t.eventId };

// A small "Public page" button that opens a panel under it.
export default function ShareLink({ ctx, target, className = "sm ghost" }: { ctx: Ctx; target: Target; className?: string }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<LinkInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && link === undefined) {
      const { data } = await supabase.rpc("my_public_link", args(target));
      setLink((data as LinkInfo | null) ?? null);
    }
  }
  async function make() {
    setBusy(true);
    const { data, error } = await supabase.rpc("make_public_link", args(target));
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    const l = data as LinkInfo;
    setLink(l);
    track("public_link_made", { kind: target.kind });
    await share(l.token);
  }
  async function share(token: string) {
    const url = publicLink(token);
    if (useSheet()) {
      try { await navigator.share({ title: target.title, text: target.kind === "event" ? `Come to ${target.title}` : target.title, url }); return; }
      catch { /* closed the share sheet */ return; }
    }
    try { await navigator.clipboard.writeText(url); ctx.toast("Link copied. Paste it anywhere: a text, a group chat, an email."); }
    catch { ctx.toast("Couldn't copy. Press and hold the link to copy it."); }
  }
  async function stop() {
    if (!link) return;
    const { error } = await supabase.rpc("stop_public_link", { p_token: link.token });
    if (error) return ctx.toast(errMsg(error));
    setLink(null);
    ctx.toast("Stopped. The link doesn't open anymore.");
  }

  return (
    <>
      <button type="button" className={className} aria-expanded={open} onClick={toggle}>Public page</button>
      {open && (
        <div className="public-link-panel" role="region" aria-label="Public page">
          {link === undefined ? <p className="muted small">Checking…</p> : link ? (
            <>
              <p className="small"><b>Anyone with this link</b> can see {target.kind === "recipe" ? "this recipe" : "the event's name, time, neighborhood and open spots"}, no account needed.
                {target.kind === "event" && " Your details, guest names and chat stay for guests."}</p>
              <input className="mono small public-link-url" readOnly value={publicLink(link.token)} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
              <div className="row gap wrap">
                <button type="button" className="sm primary" onClick={() => share(link.token)}>{useSheet() ? "Share link" : "Copy link"}</button>
                <a className="button sm ghost" href={publicLink(link.token)} target="_blank" rel="noreferrer">See the page</a>
                <button type="button" className="sm ghost" onClick={stop}>Stop sharing</button>
              </div>
              <p className="hint mono">Opened {link.opens} {link.opens === 1 ? "time" : "times"} · saved {link.saves} {link.saves === 1 ? "time" : "times"}</p>
            </>
          ) : (
            <>
              <p className="small">Make a page anyone can open without an account, with a <b>Save to Tote and Table</b> button at the end.
                {target.kind === "recipe"
                  ? " Your display name shows as who shared it. Your photos stay in your household."
                  : " It shows the name, time, neighborhood and open spots. Your details, guest names and chat stay for guests. Anyone with the link can join after they sign up."}</p>
              <button type="button" className="sm primary" disabled={busy} onClick={make}>{busy ? "Making…" : "Make a public link"}</button>
            </>
          )}
        </div>
      )}
    </>
  );
}
