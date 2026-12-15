import { lazy, Suspense } from "react";

// hairline line figures. The module loads on first use, in its own chunk.
type Name = "Drawer" | "Basket" | "Riffle" | "Lockers" | "Phosphor" | "Hub";
const load = (n: Name) => lazy(() => import("@lucasmarkes/hairline/react").then((m) => ({ default: m[n] })));
const FIGURES = {
  Drawer: load("Drawer"), Basket: load("Basket"), Riffle: load("Riffle"),
  Lockers: load("Lockers"), Phosphor: load("Phosphor"), Hub: load("Hub"),
};

export default function Figure({ name, label, className = "", play = false, intensity = 0.6 }: {
  name: Name; label: string; className?: string; play?: boolean; intensity?: number;
}) {
  const F = FIGURES[name];
  return (
    <Suspense fallback={<div className={`figure-slot ${className}`} />}>
      <F className={`figure-slot ${className}`} aria-label={label} play={play} intensity={intensity} />
    </Suspense>
  );
}

export function PageHead({ title, lede, figure, label, tint, children }: {
  title: string; lede: string; figure: Name; label: string; tint: string; children?: React.ReactNode;
}) {
  return (
    <header className={`page-head tint-${tint}`}>
      <div className="window-light" aria-hidden="true"><span /><span /><span /></div>
      <div className="page-head-text">
        <h1>{title}</h1>
        <p className="lead">{lede}</p>
        {children}
      </div>
      <Figure name={figure} label={label} className="page-figure" play />
    </header>
  );
}
