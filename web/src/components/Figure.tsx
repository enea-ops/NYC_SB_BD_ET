import Illustration, { type IllName } from "./Illustrations";

export default function Figure({ name, className = "" }: { name: IllName; className?: string }) {
  return <Illustration name={name} className={className} />;
}

// Compact by default: people open these sections many times a day, so the title and numbers sit on one
// short card. The sentence and full illustration show when the section is empty (pass full), to explain it.
export function PageHead({ title, lede, figure, tint, full = false, children }: {
  title: string; lede: string; figure: IllName; tint: string; full?: boolean; children?: React.ReactNode;
}) {
  return (
    <header className={`page-head tint-${tint}${full ? "" : " compact"}`}>
      <div className="page-head-text">
        <h1>{title}</h1>
        <p className="lead">{lede}</p>
        {children}
      </div>
      <Figure name={figure} className="page-figure" />
    </header>
  );
}
