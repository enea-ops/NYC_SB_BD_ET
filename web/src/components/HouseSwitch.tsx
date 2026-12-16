import { useEffect, useRef, useState } from "react";
import type { HouseholdSummary } from "../household";

/** Next to the bell: the household you're looking at. With more than one, it opens a menu to switch. */
export default function HouseSwitch({ houses, live, onSwitch, onManage }: {
  houses: HouseholdSummary[]; live: boolean; onSwitch: (id: string) => void; onManage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const current = houses.find((h) => h.is_current);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const status = live ? "Live with your household" : "Connecting";
  if (houses.length < 2) return <div className={`live ${live ? "on" : ""}`} title="Supabase Realtime" role="status">{status}</div>;

  return (
    <div className="bell house-switch" ref={box}>
      <button type="button" className={`ghost sm house-btn ${live ? "on" : ""}`} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}
        title={status} aria-label={`Household: ${current?.name ?? ""}. Switch household`}>
        <span className="live-dot" aria-hidden="true" />
        <span className="house-name">{current?.name ?? "Household"}</span>
        <span className="caret" aria-hidden="true" />
      </button>
      {open && (
        <div className="bell-panel house-panel" role="menu" aria-label="Switch household">
          <p className="small muted house-panel-head">Your households</p>
          <ul>
            {houses.map((h) => (
              <li key={h.id}>
                <button type="button" role="menuitemradio" aria-checked={h.is_current} className={`note-row ${h.is_current ? "unread" : ""}`}
                  onClick={() => { setOpen(false); if (!h.is_current) onSwitch(h.id); }}>
                  <span className="grow">{h.name}</span>
                  <span className="small muted">{h.members === 1 ? "just you" : `${h.members} people`}{h.role === "owner" ? ", owner" : ""}</span>
                </button>
              </li>
            ))}
            <li><button type="button" role="menuitem" className="note-row" onClick={() => { setOpen(false); onManage(); }}><span className="grow">Manage households</span></button></li>
          </ul>
        </div>
      )}
    </div>
  );
}
