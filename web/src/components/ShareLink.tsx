import { useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { appBase } from "../social";
import { track } from "../analytics";

// Public pages (…/?p=<token>): a page anyone can open without an account. The owner turns a link
// on, copies or shares it, sees how many people opened and saved it, and can stop it.
// Recipes use the button below; events have their own panel (EventAccess.tsx).
export const PENDING_PUBLIC_KEY = "tote-pending-public";
export const PENDING_ANSWER_KEY = "tote-pending-public-answer";   // the answer to an event's question, until signed in
export const publicLink = (token: string) => `${appBase()}?p=${token}`;

export interface LinkInfo { token: string; opens: number; saves: number }
export type LinkTarget = { kind: "recipe"; recipeId: number; title: string } | { kind: "event"; eventId: string; title: string };

// Phones get the share sheet (Messages, WhatsApp…); computers get the link copied.
export const hasShareSheet = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

const args = (t: LinkTarget) => t.kind === "recipe"
  ? { p_kind: "recipe", p_recipe: t.recipeId, p_event: null }
  : { p_kind: "event", p_recipe: null, p_event: t.eventId };

export async function shareLink(ctx: Pick<Ctx, "toast">, target: LinkTarget, token: string) {
  const url = publicLink(token);
  if (hasShareSheet()) {
    try { await navigator.share({ title: target.title, text: target.kind === "event" ? `Come to ${target.title}` : target.title, url }); return; }
    catch { /* closed the share sheet */ return; }
  }
  try { await navigator.clipboard.writeText(url); ctx.toast("Link copied. Paste it anywhere: a text, a group chat, an email."); }
  catch { ctx.toast("Couldn't copy. Press and hold the link to copy it."); }
}

// The live link for one recipe or event. undefined = still checking, null = none.
export function usePublicLink(ctx: Ctx, target: LinkTarget) {
  const [link, setLink] = useState<LinkInfo | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  async function check() {
    const { data } = await supabase.rpc("my_public_link", args(target));
    setLink((data as LinkInfo | null) ?? null);
  }
  async function make() {
    setBusy(true);
    const { data, error } = await supabase.rpc("make_public_link", args(target));
    setBusy(false);
    if (error) { ctx.toast(errMsg(error)); return; }
    const l = data as LinkInfo;
    setLink(l);
    track("public_link_made", { kind: target.kind });
    await shareLink(ctx, target, l.token);
  }
  async function stop() {
    if (!link) return;
    const { error } = await supabase.rpc("stop_public_link", { p_token: link.token });
    if (error) return ctx.toast(errMsg(error));
    setLink(null);
    ctx.toast("Stopped. The link doesn't open anymore.");
  }
  return { link, busy, check, make, stop, share: (token: string) => shareLink(ctx, target, token) };
}

export function LinkRow({ link, onShare, onStop }: { link: LinkInfo; onShare: () => void; onStop: () => void }) {
  return (
    <>
      <input className="mono small public-link-url" readOnly value={publicLink(link.token)} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />
      <div className="row gap wrap">
        <button type="button" className="sm primary" onClick={onShare}>{hasShareSheet() ? "Share link" : "Copy link"}</button>
        <a className="button sm ghost" href={publicLink(link.token)} target="_blank" rel="noreferrer">See the page</a>
        <button type="button" className="sm ghost" onClick={onStop}>Stop sharing</button>
      </div>
    </>
  );
}

// A small "Public page" button on a recipe that opens a panel under it.
export default function ShareLink({ ctx, target, className = "sm ghost" }: { ctx: Ctx; target: Extract<LinkTarget, { kind: "recipe" }>; className?: string }) {
  const [open, setOpen] = useState(false);
  const { link, busy, check, make, stop, share } = usePublicLink(ctx, target);

  function toggle() {
    setOpen(!open);
    if (!open && link === undefined) check();
  }

  return (
    <>
      <button type="button" className={className} aria-expanded={open} onClick={toggle}>Public page</button>
      {open && (
        <div className="public-link-panel" role="region" aria-label="Public page">
          {link === undefined ? <p className="muted small">Checking…</p> : link ? (
            <>
              <p className="small"><b>Anyone with this link</b> can see this recipe, no account needed.</p>
              <LinkRow link={link} onShare={() => share(link.token)} onStop={stop} />
              <p className="hint mono">Opened {link.opens} {link.opens === 1 ? "time" : "times"} · saved {link.saves} {link.saves === 1 ? "time" : "times"}</p>
            </>
          ) : (
            <>
              <p className="small">Make a page anyone can open without an account, with a <b>Save to Tote and Table</b> button at the end.
                {" "}Your display name shows as who shared it. Your photos stay in your household.</p>
              <button type="button" className="sm primary" disabled={busy} onClick={make}>{busy ? "Making…" : "Make a public link"}</button>
            </>
          )}
        </div>
      )}
    </>
  );
}
