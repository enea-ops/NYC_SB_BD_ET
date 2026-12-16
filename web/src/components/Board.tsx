import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";

// The event sign-up board: food, things to bring, jobs and other ways to help. Hosts add spots
// and can hand them to a guest; everyone on the list picks open spots up or drops their own.
// Guests invited by email use the same board on their no-account page (GuestEvent.tsx).

export type Kind = "dish" | "item" | "task" | "other";
export interface BoardItem {
  id: string; kind: Kind; label: string; course: string; recipe_id?: number | null; recipe_title: string | null; note: string | null;
}
export interface Spot extends BoardItem {
  claimed_by: string | null; claimed_name?: string | null; claimed_by_guest?: boolean; claimed_invite?: string | null;
  mine: boolean; assigned?: boolean; can_remove: boolean;
}
interface BoardEvent {
  id: string; kind: "potluck" | "party"; is_host: boolean;
  host: { handle: string; display_name: string | null };
  guests: { handle: string; display_name: string | null; rsvp: string; is_me: boolean }[];
  email_guests: { id: string; name: string; rsvp: string }[];
  dishes: Spot[];
}

export const COURSES = [
  ["main", "Mains"], ["side", "Sides"], ["salad", "Salads"], ["dessert", "Desserts"],
  ["drink", "Drinks"], ["snack", "Snacks"], ["supplies", "Supplies"],
] as const;

export const KINDS: { id: Kind; title: string; one: string; take: string; placeholder: string; ideas: string[]; empty: string }[] = [
  { id: "dish", title: "Food", one: "Dish", take: "I'll bring it", placeholder: "Main dish, pie, guac…",
    ideas: ["Main dish", "Side", "Salad", "Dessert", "Drinks", "Bread"], empty: "No food on the board yet." },
  { id: "item", title: "Things to bring", one: "Thing to bring", take: "I'll bring it", placeholder: "Ice, folding chairs, speaker…",
    ideas: ["Ice", "Cups and napkins", "Plates and cutlery", "Folding chairs", "Cooler", "Speaker", "Trash bags"], empty: "Nothing to bring yet." },
  { id: "task", title: "Jobs", one: "Job", take: "I'll do it", placeholder: "Set up tables at 5:30…",
    ideas: ["Set up", "Clean up", "Wash dishes", "Grill", "Greet guests", "Take out trash"], empty: "No jobs yet." },
  { id: "other", title: "Other ways to help", one: "Other", take: "Count me in", placeholder: "Make a playlist, bring a game…",
    ideas: ["Make a playlist", "Bring a game", "Take photos", "Give someone a ride", "Plan a toast"], empty: "Nothing here yet." },
];
export const kindOf = (k: string) => KINDS.find((x) => x.id === k) ?? KINDS[0];

// "Set up" x 3 shows as one card with three spots
export function groupSpots<T extends { kind: string; label: string; course: string; note: string | null; recipe_title: string | null }>(list: T[]) {
  const groups: { key: string; first: T; spots: T[] }[] = [];
  for (const d of list) {
    const key = [d.kind, d.course, d.label.toLowerCase(), d.note ?? "", d.recipe_title ?? ""].join("|");
    const g = groups.find((x) => x.key === key);
    if (g) g.spots.push(d); else groups.push({ key, first: d, spots: [d] });
  }
  return groups;
}

type Filter = "all" | "open" | "mine";

export default function Board({ ctx, ev, reload }: { ctx: Ctx; ev: BoardEvent; reload: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState<Kind | null>(null);
  const spots = ev.dishes;
  const open = spots.filter((d) => !d.claimed_by).length;
  const mine = spots.filter((d) => d.mine);
  const shown = spots.filter((d) => filter === "all" || (filter === "open" ? !d.claimed_by : d.mine));
  // Guests see a column only once something's in it; the host sees all four to fill
  const kinds = KINDS.filter((k) => ev.is_host || spots.some((d) => d.kind === k.id));

  async function claim(d: Spot) {
    const { data, error } = await supabase.rpc("claim_dish", { p_dish: d.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `You've got it: ${d.label}` : "Someone just took that one"); reload();
  }
  async function unclaim(d: Spot) {
    const { error } = await supabase.rpc("unclaim_dish", { p_dish: d.id });
    if (error) return ctx.toast(errMsg(error));
    reload();
  }
  async function remove(d: Spot) {
    const { error } = await supabase.from("event_dishes").delete().eq("id", d.id);
    if (error) return ctx.toast(errMsg(error));
    reload();
  }
  async function assign(d: Spot, pick: string) {
    const who = pick === "me" ? ev.host.handle : pick;
    const args = who.startsWith("invite:") ? { p_item: d.id, p_invite: who.slice(7) } : who ? { p_item: d.id, p_handle: who } : { p_item: d.id };
    const { error } = await supabase.rpc("assign_board_item", args);
    if (error) return ctx.toast(errMsg(error));
    reload();
  }
  async function toList(scope: "mine" | "open") {
    const { data, error } = await supabase.rpc("event_to_list", { p_event: ev.id, p_household: ctx.householdId, p_scope: scope });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data ? `Added ${data} to your market list` : "Nothing new to add"); ctx.refresh();
  }

  const people = [
    ...ev.guests.filter((g) => g.rsvp !== "declined").map((g) => ({ value: g.handle, label: g.display_name || "@" + g.handle })),
    ...ev.email_guests.filter((g) => g.rsvp !== "declined").map((g) => ({ value: `invite:${g.id}`, label: `${g.name} (email)` })),
  ];
  const shopping = mine.some((d) => d.kind === "dish" || d.kind === "item");
  const openShopping = spots.some((d) => !d.claimed_by && (d.kind === "dish" || d.kind === "item"));

  return (
    <div className="panel board-panel">
      <div className="panel-head">
        <h2>Sign-up board</h2>
        <small>{open} open · {spots.length - open} taken</small>
      </div>
      <p className="muted small">{ev.is_host
        ? "Add what you need: food, things to bring, jobs and other ways to help. Hand a spot to someone, or leave it open for guests to pick up."
        : "Pick up anything that's open, or add something you'd like to bring or do."}</p>

      {mine.length > 0 && (
        <div className="your-part">
          <b>Your part</b>
          <ul>{mine.map((d) => <li key={d.id}>{d.label}{d.assigned && <span className="pill diet">Host asked you</span>}</li>)}</ul>
        </div>
      )}

      <div className="row gap wrap board-tools">
        <div className="seg" role="group" aria-label="Show">
          {([["all", "All"], ["open", `Up for grabs (${open})`], ["mine", `Mine (${mine.length})`]] as const).map(([id, l]) =>
            <button type="button" key={id} className={filter === id ? "on" : ""} aria-pressed={filter === id} onClick={() => setFilter(id)}>{l}</button>)}
        </div>
      </div>

      <div className="board">
        {kinds.map((k) => {
          const list = shown.filter((d) => d.kind === k.id);
          const total = spots.filter((d) => d.kind === k.id);
          const groups = k.id === "dish"
            ? COURSES.map(([c, t]) => ({ title: t, items: list.filter((d) => d.course === c) })).filter((g) => g.items.length)
            : [{ title: "", items: list }];
          return (
            <section key={k.id} className={`board-col kind-${k.id}`} aria-label={k.title}>
              <header><h3>{k.title}</h3><small>{total.filter((d) => !d.claimed_by).length} open</small></header>
              {list.length === 0 && <p className="muted small">{total.length ? "Nothing to show with this filter." : k.empty}</p>}
              {groups.map((g) => (
                <div key={g.title} className="board-group">
                  {g.title && <h4>{g.title}</h4>}
                  {groupSpots(g.items).map((grp) => (
                    <SpotCard key={grp.key} spots={grp.spots} kind={k} host={ev.is_host} people={people}
                      onClaim={claim} onUnclaim={unclaim} onRemove={remove} onAssign={assign} />
                  ))}
                </div>
              ))}
              {adding !== k.id && <button type="button" className="sm ghost add-spot" onClick={() => setAdding(k.id)}>+ Add {k.one.toLowerCase()}</button>}
              {adding === k.id && <AddSpot ctx={ctx} ev={ev} kind={k.id} people={people} onDone={() => { setAdding(null); reload(); }} />}
            </section>
          );
        })}
        {!ev.is_host && kinds.length < KINDS.length && (
          <section className="board-col board-more" aria-label="Add something">
            <header><h3>Something else?</h3></header>
            <div className="chips">{KINDS.filter((k) => !kinds.includes(k)).map((k) =>
              <button type="button" key={k.id} className="chip" onClick={() => setAdding(k.id)}>+ {k.one}</button>)}</div>
            {adding && !kinds.some((k) => k.id === adding) && <AddSpot ctx={ctx} ev={ev} kind={adding} people={people} onDone={() => { setAdding(null); reload(); }} />}
          </section>
        )}
      </div>

      <hr />
      <div className="actions">
        <button type="button" className="sm" disabled={!shopping} onClick={() => toList("mine")}>Put what I'm bringing on my market list</button>
        {ev.is_host && <button type="button" className="sm" disabled={!openShopping} onClick={() => toList("open")}>Put open food and things on my list</button>}
      </div>
      <p className="hint">Linked recipes add only what's missing from your pantry. Jobs stay off the list.</p>
    </div>
  );
}

function SpotCard({ spots, kind, host, people, onClaim, onUnclaim, onRemove, onAssign }: {
  spots: Spot[]; kind: (typeof KINDS)[number]; host: boolean; people: { value: string; label: string }[];
  onClaim: (d: Spot) => void; onUnclaim: (d: Spot) => void; onRemove: (d: Spot) => void; onAssign: (d: Spot, who: string) => void;
}) {
  const d = spots[0];
  const openOne = spots.find((s) => !s.claimed_by);
  const iHaveOne = spots.some((s) => s.mine);
  return (
    <div className={`board-card ${spots.every((s) => s.claimed_by) ? "taken" : ""}`}>
      <div className="board-card-head">
        <span className="grow">
          <b>{d.label}</b>{spots.length > 1 && <span className="muted"> · {spots.length} people</span>}
          {d.recipe_title && d.recipe_title !== d.label && <small className="muted">Recipe: {d.recipe_title}</small>}
          {d.recipe_title && d.recipe_title === d.label && <small className="muted">From the recipe library</small>}
          {d.note && <small>{d.note}</small>}
        </span>
        {openOne && !iHaveOne && <button type="button" className="sm primary" onClick={() => onClaim(openOne)}>{kind.take}</button>}
      </div>
      <ul className="slots">
        {spots.map((s) => (
          <li key={s.id} className={s.claimed_by ? "filled" : "open"}>
            {host ? (
              <select className="chip-select grow" aria-label={`Who's taking ${s.label}`} value={s.mine ? "me" : s.claimed_by_guest ? `invite:${s.claimed_invite}` : s.claimed_by ?? ""}
                onChange={(e) => onAssign(s, e.target.value)}>
                <option value="">Open to anyone</option>
                <option value="me">Me</option>
                {people.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                {s.claimed_by && !s.mine && !people.some((p) => p.value === (s.claimed_by_guest ? `invite:${s.claimed_invite}` : s.claimed_by)) &&
                  <option value={s.claimed_by_guest ? `invite:${s.claimed_invite}` : s.claimed_by}>{s.claimed_name || s.claimed_by}</option>}
              </select>
            ) : (
              <span className="grow">{s.mine ? <b>You{s.assigned ? " (host asked you)" : ""}</b>
                : s.claimed_by ? <>{s.claimed_name || s.claimed_by}{s.claimed_by_guest && <span className="muted"> · by email</span>}{s.assigned && <span className="muted"> · asked by host</span>}</>
                : <span className="muted">Open</span>}</span>
            )}
            {!host && s.mine && <button type="button" className="sm ghost" onClick={() => onUnclaim(s)}>Drop</button>}
            {s.can_remove && <button type="button" className="sm ghost icon-x" aria-label={`Remove ${s.label}`} title="Remove from the board" onClick={() => onRemove(s)}>×</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AddSpot({ ctx, ev, kind, people, onDone }: { ctx: Ctx; ev: BoardEvent; kind: Kind; people: { value: string; label: string }[]; onDone: () => void }) {
  const k = kindOf(kind);
  const [label, setLabel] = useState("");
  const [course, setCourse] = useState("main");
  const [note, setNote] = useState("");
  const [count, setCount] = useState(1);
  const [who, setWho] = useState(ev.is_host ? "" : "me");
  const [recipeQ, setRecipeQ] = useState("");
  const [hits, setHits] = useState<{ id: number; title: string }[]>([]);
  const [recipe, setRecipe] = useState<{ id: number; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const q = recipeQ.trim();
    if (kind !== "dish" || q.length < 3 || recipe?.title === q) { setHits([]); return; }
    const t = window.setTimeout(() => {
      supabase.from("recipes").select("id,title").ilike("title", `%${q}%`).limit(6).then(({ data }) => setHits((data ?? []) as { id: number; title: string }[]));
    }, 250);
    return () => window.clearTimeout(t);
  }, [recipeQ, recipe, kind]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const l = label.trim() || recipe?.title || "";
    if (!l) return ctx.toast("Name it first");
    const n = who ? 1 : count;
    setBusy(true);
    const { error } = await supabase.rpc("add_board_item", {
      p_event: ev.id, p_kind: kind, p_label: l, p_course: kind === "dish" ? course : null, p_note: note.trim() || null,
      p_recipe_id: recipe?.id ?? null, p_count: n, p_claim: who === "me",
      p_assign_handle: who && who !== "me" && !who.startsWith("invite:") ? who : null,
      p_assign_invite: who.startsWith("invite:") ? who.slice(7) : null,
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    onDone();
  }

  return (
    <form className="col add-spot-form" onSubmit={add}>
      <div className="chips">{k.ideas.map((i) => <button type="button" key={i} className={`chip ${label === i ? "on" : ""}`} onClick={() => setLabel(i)}>{i}</button>)}</div>
      <input aria-label={k.one} placeholder={k.placeholder} maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} autoFocus />
      {kind === "dish" && (
        <>
          <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>{COURSES.filter(([c]) => c !== "supplies").map(([c, t]) => <option key={c} value={c}>{t}</option>)}</select>
          <input aria-label="Pick a recipe (optional)" placeholder="Pick a recipe (optional)" value={recipeQ} onChange={(e) => { setRecipeQ(e.target.value); setRecipe(null); }} />
          {hits.length > 0 && <div className="chips">{hits.map((r) => <button type="button" key={r.id} className="chip" onClick={() => { setRecipe(r); setRecipeQ(r.title); setHits([]); }}>{r.title}</button>)}</div>}
          {recipe && <p className="small muted">Linked: {recipe.title}. Whoever takes it can put the ingredients on their market list.</p>}
        </>
      )}
      <input aria-label="Note (optional)" placeholder={kind === "task" ? "When, like 5:30 (optional)" : "Note (optional)"} maxLength={140} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="row gap wrap">
        {ev.is_host ? (
          <label className="inline-field">Who
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Open to anyone</option>
              <option value="me">Me</option>
              {people.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
        ) : (
          <label className="check-row toggles"><input type="checkbox" checked={who === "me"} onChange={(e) => setWho(e.target.checked ? "me" : "")} /> I'm taking this</label>
        )}
        {!who && kind !== "dish" && (
          <label className="inline-field">People needed
            <input type="number" min={1} max={10} value={count} onChange={(e) => setCount(Math.max(1, Math.min(10, Number(e.target.value) || 1)))} />
          </label>
        )}
      </div>
      <div className="row gap">
        <button type="submit" className="sm primary" disabled={busy}>Add to board</button>
        <button type="button" className="sm ghost" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}
