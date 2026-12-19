import { useState } from "react";
import { PICKY_LEDE, PICKY_TIPS, PICKY_DOCTOR, PICKY_SOURCES, TODDLER_SAFETY } from "../picky";

// "Picky eaters" help on the Recipes page: shown when cooking for kids or toddlers, or when the Picky eaters
// filter is on. One button filters to picky-eater friendly meals; the other opens tips and tricks.
export default function PickyEaters({ on, onToggle, startOpen = false }: { on: boolean; onToggle: () => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <div className="panel picky">
      <div className="row gap wrap picky-head">
        <div className="grow">
          <h2>Picky eaters</h2>
          <small className="muted">Meals kids can build, dip or eat in parts, plus what actually helps at the table.</small>
        </div>
        <button type="button" className={on ? "chip on" : "chip"} aria-pressed={on} onClick={onToggle}>Picky-eater meals</button>
        <button type="button" className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide tips" : "Tips and tricks"}</button>
      </div>
      {open && (
        <>
          <p className="picky-lede">{PICKY_LEDE}</p>
          <div className="picky-grid">
            {PICKY_TIPS.map((g) => (
              <section key={g.title} className="picky-group">
                <h3>{g.title}</h3>
                <ul>{g.tips.map((t) => <li key={t}>{t}</li>)}</ul>
              </section>
            ))}
          </div>
          <section className="picky-group picky-doctor">
            <h3>{PICKY_DOCTOR.title}</h3>
            <ul>{PICKY_DOCTOR.tips.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
          <p className="note">{TODDLER_SAFETY}</p>
          <p className="hint">{PICKY_SOURCES}</p>
        </>
      )}
    </div>
  );
}
