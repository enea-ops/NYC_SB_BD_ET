import Illustration, { type IllName } from "./Illustrations";

export default function Figure({ name, className = "" }: { name: IllName; className?: string }) {
  return <Illustration name={name} className={className} />;
}

export function PageHead({ title, lede, figure, tint, children }: {
  title: string; lede: string; figure: IllName; tint: string; children?: React.ReactNode;
}) {
  return (
    <header className={`page-head tint-${tint}`}>
      <div className="page-head-text">
        <h1>{title}</h1>
        <p className="lead">{lede}</p>
        {children}
      </div>
      <Figure name={figure} className="page-figure" />
    </header>
  );
}
