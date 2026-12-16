import { useId, useMemo, useRef, useState } from "react";
import type { Ingredient } from "../supabase";

// Type-ahead for item names. Shows a short list of matches as you type (catalog names and the other names people
// use, such as "rotel" or "green onions"), best first, plus an option to keep exactly what you typed as a new item.
// Replaces the browser datalist, which dropped the whole 1,300-item catalog under the box.

export interface Searchable { catalog: Ingredient[]; aliases: Record<string, number> }

interface Hit { name: string; via: string | null }

const MAX = 8;

// Built once per catalog: every name and alias, lowercased, with the catalog name it stands for.
export function useItemIndex({ catalog, aliases }: Searchable) {
  return useMemo(() => {
    const byId = new Map(catalog.map((i) => [i.id, i.name]));
    const rows: { key: string; name: string; via: string | null; own: boolean }[] = [];
    for (const i of catalog) rows.push({ key: i.name.toLowerCase(), name: i.name, via: null, own: !!i.household_id });
    for (const [a, id] of Object.entries(aliases)) {
      const name = byId.get(id);
      if (name && name.toLowerCase() !== a) rows.push({ key: a, name, via: a, own: false });
    }
    return rows;
  }, [catalog, aliases]);
}

export function searchItems(index: ReturnType<typeof useItemIndex>, q: string, max = MAX): Hit[] {
  const t = q.trim().toLowerCase().replace(/\s+/g, " ");
  if (!t) return [];
  const words = t.split(" ");
  const scored: { hit: Hit; score: number }[] = [];
  for (const r of index) {
    let score: number;
    if (r.key === t) score = 0;
    else if (r.key.startsWith(t)) score = 1;
    else if (r.key.split(/[\s,-]+/).some((w) => w.startsWith(t))) score = 2;
    else if (words.every((w) => r.key.split(/[\s,-]+/).some((k) => k.startsWith(w)))) score = 3;
    else if (r.key.includes(t)) score = 4;
    else continue;
    // Prefer the household's own items and catalog names over aliases, then shorter names
    scored.push({ hit: { name: r.name, via: r.via }, score: score * 1000 + (r.via ? 100 : 0) - (r.own ? 50 : 0) + r.key.length });
  }
  scored.sort((a, b) => a.score - b.score);
  const out: Hit[] = [];
  const seen = new Set<string>();
  for (const s of scored) {
    if (seen.has(s.hit.name)) continue;
    seen.add(s.hit.name);
    out.push(s.hit);
    if (out.length >= max) break;
  }
  return out;
}

export default function ItemSearch({ value, onChange, onPick, items, placeholder, label = "Item", className, allowNew = true, autoFocus }: {
  value: string; onChange: (v: string) => void; onPick?: (name: string) => void;
  items: Searchable; placeholder?: string; label?: string; className?: string; allowNew?: boolean; autoFocus?: boolean;
}) {
  const index = useItemIndex(items);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const id = useId();
  const box = useRef<HTMLInputElement>(null);

  const hits = useMemo(() => searchItems(index, value), [index, value]);
  const typed = value.trim().toLowerCase();
  const exact = hits.some((h) => h.name.toLowerCase() === typed || h.via === typed);
  const options = [...hits.map((h) => ({ ...h, isNew: false })), ...(allowNew && typed.length >= 2 && !exact ? [{ name: value.trim(), via: null, isNew: true }] : [])];
  const show = open && options.length > 0;

  function pick(name: string) {
    onChange(name);
    onPick?.(name);
    setOpen(false);
  }

  function key(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!show) { if (e.key === "ArrowDown" && options.length) { setOpen(true); setActive(0); e.preventDefault(); } return; }
    if (e.key === "ArrowDown") { setActive((a) => (a + 1) % options.length); e.preventDefault(); }
    else if (e.key === "ArrowUp") { setActive((a) => (a - 1 + options.length) % options.length); e.preventDefault(); }
    else if (e.key === "Escape") { setOpen(false); e.preventDefault(); }
    else if (e.key === "Enter" || e.key === "Tab") {
      const o = options[active];
      // Enter on a highlighted suggestion fills it in; on the "new item" row it keeps the text (and lets the form submit).
      if (o && !o.isNew && o.name !== value) { pick(o.name); e.preventDefault(); }
      else setOpen(false);
    }
  }

  return (
    <div className={`itemsearch ${className ?? ""}`}>
      <input ref={box} role="combobox" aria-label={label} aria-expanded={show} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-activedescendant={show ? `${id}-${active}` : undefined} autoComplete="off" autoFocus={autoFocus}
        placeholder={placeholder} value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(0); }}
        onFocus={() => value && setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={key} />
      {show && (
        <ul id={`${id}-list`} role="listbox" className="itemsearch-list" aria-label={`${label} suggestions`}>
          {options.map((o, n) => (
            <li key={`${o.isNew ? "new" : "hit"}-${o.name}`} id={`${id}-${n}`} role="option" aria-selected={n === active}
              className={`${n === active ? "on" : ""} ${o.isNew ? "is-new" : ""}`}
              onMouseDown={(e) => { e.preventDefault(); pick(o.name); }} onMouseEnter={() => setActive(n)}>
              {o.isNew
                ? <><span>Add “{o.name}”</span><small>new item</small></>
                : <><span>{highlight(o.name, typed)}</span>{o.via && <small>also called {o.via}</small>}</>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function highlight(name: string, q: string) {
  const at = q ? name.toLowerCase().indexOf(q) : -1;
  if (at < 0) return name;
  return <>{name.slice(0, at)}<b>{name.slice(at, at + q.length)}</b>{name.slice(at + q.length)}</>;
}
