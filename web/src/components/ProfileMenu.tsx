import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";
import type { HouseholdSummary } from "../household";

export type AccountSection = "profile" | "cooking" | "alerts" | "account" | "insights";

export interface Me { email: string | null; handle: string | null; name: string | null }

/** The avatar next to the bell: one place to reach your household, profile, cooking needs and account. */
export default function ProfileMenu({ me, household, onHousehold, onOpen, onPublic }: {
  me: Me; household: HouseholdSummary | null; onHousehold: () => void; onOpen: (s: AccountSection) => void; onPublic: (handle: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const label = me.name || me.handle || me.email || "You";
  const pick = (fn: () => void) => () => { setOpen(false); fn(); };

  return (
    <div className="bell" ref={box}>
      <button type="button" className="ghost me-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)} aria-label="Your profile and settings">
        <span className="avatar" aria-hidden="true">{label.slice(0, 1).toUpperCase()}</span>
      </button>
      {open && (
        <div className="bell-panel me-panel" role="menu" aria-label="Your profile and settings">
          <div className="me-head">
            <span className="avatar lg" aria-hidden="true">{label.slice(0, 1).toUpperCase()}</span>
            <div className="grow">
              <b>{label}</b>
              <div className="small muted">{me.handle ? `@${me.handle}` : "No public handle yet"}</div>
              {me.email && <div className="small muted">{me.email}</div>}
            </div>
          </div>
          <ul>
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(onHousehold)}><span className="grow">Household</span><span className="small muted">{household ? `${household.name}, ${household.members === 1 ? "just you" : `${household.members} people`}` : "Members, invite code"}</span></button></li>
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => onOpen("profile"))}><span className="grow">Edit profile</span><span className="small muted">Name, bio, privacy</span></button></li>
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => onOpen("cooking"))}><span className="grow">Cooking and diet</span><span className="small muted">Level, allergies</span></button></li>
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => onOpen("alerts"))}><span className="grow">Alerts</span><span className="small muted">Phone, email, calendar</span></button></li>
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => onOpen("account"))}><span className="grow">Account</span><span className="small muted">Email, password</span></button></li>
            {me.handle && <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => onPublic(me.handle!))}><span className="grow">See my profile as others do</span></button></li>}
            <li><button type="button" role="menuitem" className="note-row" onClick={pick(() => supabase.auth.signOut())}><span className="grow">Sign out</span></button></li>
          </ul>
        </div>
      )}
    </div>
  );
}
