import type { Person } from "../household";

// Small round initials showing who added a shared item. Only shown in households
// with more than one person, where it actually tells you something.
const TINTS = 6;

export function initials(name: string) {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (!parts.length) return "?";
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

export function tintOf(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % TINTS;
}

export default function Who({ people, id, verb = "Added" }: { people: Person[]; id: string | null | undefined; verb?: string }) {
  if (!id || people.length < 2) return null;
  const p = people.find((x) => x.user_id === id);
  const label = p ? `${verb} by ${p.is_me ? "you" : p.name}` : `${verb} by someone who left`;
  return (
    <span className={`who ${p ? `t${tintOf(id)}` : "gone"}${p?.is_me ? " me" : ""}`} title={label} role="img" aria-label={label}>
      {p ? initials(p.name) : "·"}
    </span>
  );
}
