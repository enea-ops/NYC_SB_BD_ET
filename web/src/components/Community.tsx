import { useCallback, useEffect, useState } from "react";
import type { Ctx } from "../App";
import { PageHead } from "./Figure";
import { supabase, errMsg, MEAL_LABEL, type Meal } from "../supabase";
import {
  ago, BOROUGHS, COOKS_FOR, DIETS, dietLabel, MARKET_SUGGESTIONS, tagify, useCuisines, useMyGroups, useNeighborhoods,
  type Post, type Profile, type PublicProfile, type SharedDish,
} from "../social";
import ShareComposer, { SHARE_KINDS, type ShareKind } from "./ShareComposer";
import Groups from "./Groups";
import { PLAN_OUT_LABEL, type PlanOutKind } from "../eatingOut";
import { GOOD_FOR_LABEL, SPOT_KIND_LABEL, mapsLink, priceLabel, type GoodFor, type SpotKind } from "../eatingOut";

type View = { name: "feed" } | { name: "groups"; open?: string | null } | { name: "people" } | { name: "me" } | { name: "person"; handle: string };

export type CommunityView = "feed" | "groups" | "people" | "me" | "person";

// The section bar above (Feed, Events, Groups, People, My profile) picks the view; this reports it back so the bar can show where you are.
export default function Community({ ctx, openHandle, openShare, openGroup, pick, onView }: {
  ctx: Ctx; openHandle: string | null; openShare?: { kind: ShareKind; at: number } | null; openGroup?: { id: string; at: number } | null;
  pick?: { name: Exclude<CommunityView, "person">; at: number } | null; onView?: (v: CommunityView) => void;
}) {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);
  const [view, setView] = useState<View>({ name: "feed" });

  const loadMe = useCallback(async () => {
    const { data: u } = await supabase.auth.getUser();
    const { data } = await supabase.from("profiles").select("*").eq("user_id", u.user?.id ?? "").maybeSingle();
    setMe((data as Profile | null) ?? null);
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => { if (openShare) setView({ name: "feed" }); }, [openShare]);
  useEffect(() => { if (openGroup) setView({ name: "groups", open: openGroup.id }); }, [openGroup]);
  useEffect(() => {
    if (openHandle) setView(me && openHandle === me.handle ? { name: "me" } : { name: "person", handle: openHandle });
  }, [openHandle, me?.handle]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (pick) setView({ name: pick.name } as View); }, [pick]);
  useEffect(() => { onView?.(view.name); }, [view.name, onView]);

  const openPerson = (handle: string) => setView(me && handle === me.handle ? { name: "me" } : { name: "person", handle });

  if (me === undefined) return <section><p className="muted">Loading…</p></section>;

  return (
    <section>
      <PageHead full={!me} title="Community" lede="See what people near you are cooking and buying. Your profile stays private until you say otherwise" figure="table" tint="fri" />
      {!me ? (
        <div className="panel">
          <h2>Set up your profile</h2>
          <p className="hint">Pick a handle so people can find you. Your profile starts private: only people you approve see your posts, and nothing about your household is shown unless you switch it on.</p>
          <ProfileForm ctx={ctx} initial={null} onSaved={(p) => { setMe(p); setView({ name: "feed" }); }} />
        </div>
      ) : (
        <>
          {view.name === "feed" && <Feed ctx={ctx} me={me} openPerson={openPerson} openShare={openShare ?? null} />}
          {view.name === "groups" && <Groups key={view.open ?? "list"} ctx={ctx} me={me} openPerson={openPerson} initial={view.open ?? null} />}
          {view.name === "people" && <People ctx={ctx} openPerson={openPerson} />}
          {view.name === "me" && <MyProfile ctx={ctx} me={me} onSaved={setMe} openPerson={openPerson} />}
          {view.name === "person" && <Person ctx={ctx} handle={view.handle} openPerson={openPerson} back={() => setView({ name: "people" })} />}
        </>
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- feed */

function Feed({ ctx, me, openPerson, openShare }: { ctx: Ctx; me: Profile; openPerson: (h: string) => void; openShare: { kind: ShareKind; at: number } | null }) {
  const hoods = useNeighborhoods();
  const [scope, setScope] = useState<"following" | "discover" | "mine">("following");
  const [tag, setTag] = useState<string | null>(null);
  const [hood, setHood] = useState("");
  const [posts, setPosts] = useState<Post[]>([]);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [composing, setComposing] = useState<ShareKind | null | false>(openShare && Date.now() - openShare.at < 5000 ? openShare.kind : false);
  useEffect(() => { if (openShare && Date.now() - openShare.at < 5000) setComposing(openShare.kind); }, [openShare]);

  const load = useCallback(async (before?: string) => {
    setBusy(true);
    const { data, error } = await supabase.rpc("get_feed", {
      p_scope: scope, p_tag: tag, p_neighborhood: hood || null, p_before: before ?? null, p_limit: 20,
    });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    const rows = (data ?? []) as Post[];
    setPosts((prev) => (before ? [...prev, ...rows] : rows));
    setMore(rows.length === 20);
  }, [scope, tag, hood, ctx]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="feed-layout">
      <div className="col feed-col">
        {composing !== false
          ? <ShareComposer ctx={ctx} me={me} initial={composing} onDone={(posted) => { setComposing(false); if (posted) load(); }} />
          : (
            <div className="share-bar">
              <span className="share-bar-label">Share</span>
              {SHARE_KINDS.map((k) => (
                <button type="button" key={k.id} className={k.id === "recipe" ? "sm primary" : "sm"} onClick={() => setComposing(k.id)}>{k.label}</button>
              ))}
            </div>
          )}

        <div className="feed-filters">
          <div className="chips" role="group" aria-label="Whose posts">
            {([["following", "Following"], ["discover", "Discover"], ["mine", "Mine"]] as const).map(([id, label]) => (
              <button type="button" key={id} className={scope === id ? "chip on" : "chip"} aria-pressed={scope === id} onClick={() => setScope(id)}>{label}</button>
            ))}
          </div>
          <select className="chip-select" aria-label="Neighborhood" value={hood} onChange={(e) => setHood(e.target.value)}>
            <option value="">All neighborhoods</option>
            {BOROUGHS.map((b) => (
              <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>
            ))}
          </select>
          {tag && <button type="button" className="chip on" onClick={() => setTag(null)}>#{tag} <span aria-hidden="true">×</span><span className="sr-only">clear tag</span></button>}
        </div>

        {posts.length === 0 && !busy && (
          <div className="empty">
            {scope === "following"
              ? <p>Nothing here yet. Share something, or find people in <b>Discover</b> and <b>People</b>.</p>
              : scope === "discover" ? <p>No public posts match yet. Public posts come from public profiles only.</p>
              : <p>You haven't posted yet.</p>}
          </div>
        )}
        {posts.map((p) => (
          <PostCard key={p.id} ctx={ctx} post={p} openPerson={openPerson} onTag={setTag}
            onChange={(next) => setPosts((all) => next ? all.map((x) => x.id === next.id ? next : x) : all.filter((x) => x.id !== p.id))} />
        ))}
        {more && <button type="button" className="ghost" disabled={busy} onClick={() => load(posts[posts.length - 1]?.created_at)}>{busy ? "Loading…" : "Older posts"}</button>}
      </div>
      <aside className="col feed-side">
        <Suggestions ctx={ctx} openPerson={openPerson} compact />
      </aside>
    </div>
  );
}

const REASONS = [
  ["spam", "Spam"], ["harassment", "Harassment or hate"], ["unsafe_food", "Unsafe food advice"],
  ["privacy", "Shares someone's private info"], ["other", "Something else"],
] as const;

function ReportForm({ ctx, post, handle, event, onDone }: { ctx: Ctx; post?: string; handle?: string; event?: string; onDone: () => void }) {
  const [reason, setReason] = useState<string>("spam");
  const [details, setDetails] = useState("");
  async function send() {
    const { error } = await supabase.rpc("report", { p_reason: reason, p_details: details || null, p_post: post ?? null, p_handle: handle ?? null, p_event: event ?? null });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Thanks. We'll take a look"); onDone();
  }
  return (
    <div className="report">
      <select aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select>
      <input aria-label="Details (optional)" placeholder="Details (optional)" maxLength={500} value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="actions"><button type="button" className="sm primary" onClick={send}>Send report</button><button type="button" className="sm ghost" onClick={onDone}>Cancel</button></div>
    </div>
  );
}
export { ReportForm };

export function PostCard({ ctx, post, openPerson, onTag, onChange, inGroup }: {
  ctx: Ctx; post: Post; openPerson: (h: string) => void; onTag: (t: string) => void; onChange: (p: Post | null) => void;
  // the group this card is shown in, so it isn't offered as a place to share to
  inGroup?: string;
}) {
  const [reporting, setReporting] = useState(false);
  const [open, setOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  // Yours, or a public post from a public profile (the server checks the profile part)
  const canShare = post.is_mine || (post.audience === "public" && !post.payload.shared_from);

  async function like() {
    const next = { ...post, liked_by_me: !post.liked_by_me, like_count: post.like_count + (post.liked_by_me ? -1 : 1) };
    onChange(next);
    const { error } = post.liked_by_me
      ? await supabase.from("post_likes").delete().eq("post_id", post.id)
      : await supabase.from("post_likes").insert({ post_id: post.id });
    if (error) { onChange(post); ctx.toast(errMsg(error)); }
  }
  async function remove() {
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) return ctx.toast(errMsg(error));
    onChange(null); ctx.toast("Post deleted");
  }
  async function saveRecipe() {
    const p = post.payload;
    const { error } = await supabase.rpc("save_recipe", {
      p_household: ctx.householdId, p_source: "user",
      p_recipe: { title: post.title, description: p.description ?? null, meal_type: p.meal_type, minutes: p.minutes, servings: p.servings, cuisine: p.cuisine, ingredients: p.ingredients ?? [], steps: p.steps ?? [] },
    });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Saved to your recipes"); ctx.refresh();
  }
  async function saveSpot() {
    const { error } = await supabase.rpc("save_shared_spot", { p_post: post.id, p_household: ctx.householdId });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Saved ${post.title} to your spots as want to try`); ctx.refresh();
  }
  async function planIt() {
    const { data, error } = await supabase.rpc("plan_from_post", { p_post: post.id, p_household: ctx.householdId });
    if (error) return ctx.toast(errMsg(error));
    const n = data as number;
    ctx.toast(n ? `Added ${n} ${n === 1 ? "recipe" : "recipes"} to your meal plan's To schedule tray` : "Those recipes are already waiting in your meal plan");
    if (n) ctx.refresh();
  }
  async function saveDish(d: SharedDish) {
    const { error } = await supabase.rpc("save_recipe", {
      p_household: ctx.householdId, p_source: "user",
      p_recipe: { title: d.title, meal_type: d.meal_type, minutes: d.minutes, servings: d.servings, ingredients: d.ingredients ?? [], steps: d.steps ?? [] },
    });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Saved ${d.title} to your recipes`); ctx.refresh();
  }
  async function addList() {
    let n = 0;
    for (const i of post.payload.items ?? []) {
      const { error } = await supabase.rpc("add_to_list", { p_household: ctx.householdId, p_name: i.name, p_quantity: i.quantity, p_for_recipe: null });
      if (!error) n++;
    }
    ctx.toast(`Added ${n} ${n === 1 ? "item" : "items"} to your market list`); ctx.refresh();
  }

  const items = post.payload.items ?? [];
  const ings = post.payload.ingredients ?? [];
  const dishes = post.kind === "cooked" ? (post.payload.dishes ?? []) as SharedDish[] : [];
  const meals = post.payload.meals ?? [];
  const plannable = [...dishes, ...meals].filter((d) => d.recipe_id).length;
  return (
    <article className="post">
      <header className="post-head">
        <button type="button" className="link author" onClick={() => openPerson(post.author_handle)}>
          <span className="avatar" aria-hidden="true">{(post.author_name || post.author_handle).slice(0, 1).toUpperCase()}</span>
          <span><b>{post.author_name || post.author_handle}</b> <span className="muted">@{post.author_handle}</span></span>
        </button>
        <span className="muted small">{ago(post.created_at)}</span>
      </header>
      <div className="meta">
        <span className="pill">{KIND_LABEL[post.kind] ?? "Note"}</span>
        {post.neighborhood_label && <span>{post.neighborhood_label}</span>}
        {post.market && <span>at {post.market}</span>}
        {post.is_mine && post.audience !== "group" && <span className="pill">{post.audience === "public" ? "Everyone" : "Followers"}</span>}
      </div>
      {post.payload.shared_from && (
        <p className="small muted shared-from">Shared from <button type="button" className="link" onClick={() => openPerson(post.payload.shared_from!.handle)}>{post.payload.shared_from.display_name || "@" + post.payload.shared_from.handle}</button></p>
      )}
      <h3 className="post-title">{post.title}</h3>
      {(post.body || post.payload.description) && <p className="post-body">{post.body || post.payload.description}</p>}

      {post.kind === "haul" && (
        <div className="detail">
          <ul className="post-items">{(open ? items : items.slice(0, 10)).map((i) => <li key={i.name}>{i.name} {i.quantity && <small className="muted">{i.quantity}</small>}</li>)}</ul>
          {items.length > 10 && <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? "Show less" : `All ${items.length} things`}</button>}
        </div>
      )}
      {post.kind === "cooked" && (
        <ul className="dish-list">
          {dishes.map((d, j) => <DishRow key={j} d={d} mine={post.is_mine} onSave={() => saveDish(d)} />)}
        </ul>
      )}
      {post.kind === "plan" && <PlanPost meals={meals} />}
      {post.kind === "list" && (
        <div className="detail">
          <ul className="post-items">{(open ? items : items.slice(0, 8)).map((i) => <li key={i.name}>{i.name} {i.quantity && <small className="muted">{i.quantity}</small>}</li>)}</ul>
          {items.length > 8 && <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? "Show less" : `All ${items.length} items`}</button>}
        </div>
      )}
      {post.kind === "spot" && (
        <div className="detail">
          <div className="meta">
            {post.payload.kind && <span>{SPOT_KIND_LABEL[post.payload.kind as SpotKind] ?? post.payload.kind}</span>}
            {post.payload.cuisine && <span>{post.payload.cuisine}</span>}
            {post.payload.price ? <span className="mono">{priceLabel(post.payload.price)}</span> : null}
          </div>
          {(post.payload.dishes ?? []).length > 0 && <p className="small"><b>Order:</b> {(post.payload.dishes as string[]).join(", ")}</p>}
          {(post.payload.good_for ?? []).length > 0 && <div className="tags">{post.payload.good_for!.map((g) => <span key={g} className="pill">{GOOD_FOR_LABEL[g as GoodFor] ?? g}</span>)}</div>}
          <a className="small" href={mapsLink(post.title, post.neighborhood_label)} target="_blank" rel="noreferrer">Look up on a map</a>
        </div>
      )}
      {post.kind === "recipe" && (
        <div className="detail">
          <div className="meta">{post.payload.minutes ? <span className="mono">{post.payload.minutes} min</span> : null}{post.payload.servings ? <span>serves {post.payload.servings}</span> : null}<span>{ings.length} ingredients</span></div>
          {open && <>
            <ul>{ings.map((i) => <li key={i.name}>{i.name} {i.quantity && <small className="muted">{i.quantity}</small>}</li>)}</ul>
            {(post.payload.steps ?? []).length > 0 && <ol>{post.payload.steps!.map((s, j) => <li key={j}>{s}</li>)}</ol>}
          </>}
          <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? "Hide recipe" : "Show recipe"}</button>
        </div>
      )}
      {post.tags.length > 0 && <div className="tags">{post.tags.map((t) => <button type="button" key={t} className="pill tag" onClick={() => onTag(t)}>#{t}</button>)}</div>}

      <footer className="post-foot">
        <button type="button" className={`sm like ${post.liked_by_me ? "on" : ""}`} aria-pressed={post.liked_by_me} onClick={like}>
          {post.liked_by_me ? "Liked" : "Like"} <span className="mono">{post.like_count}</span>
        </button>
        {post.kind === "recipe" && !post.is_mine && <button type="button" className="sm" onClick={saveRecipe}>Save to my recipes</button>}
        {(post.kind === "list" || post.kind === "haul") && !post.is_mine && <button type="button" className="sm" onClick={addList}>Add to my list</button>}
        {(post.kind === "plan" || post.kind === "cooked") && !post.is_mine && plannable > 0 && (
          <button type="button" className="sm" onClick={planIt} title="Library recipes go into your meal plan's To schedule tray">
            {post.kind === "plan" ? "Plan these" : "Plan it"} <span className="mono">{plannable}</span>
          </button>
        )}
        {post.kind === "spot" && !post.is_mine && <button type="button" className="sm" onClick={saveSpot}>Save to my spots</button>}
        <span className="grow" />
        {canShare && <button type="button" className="sm ghost" aria-expanded={sharing} onClick={() => setSharing(!sharing)}>Share to a group</button>}
        {post.is_mine
          ? <button type="button" className="sm ghost" onClick={remove}>Delete</button>
          : <button type="button" className="sm ghost" onClick={() => setReporting(!reporting)}>Report</button>}
      </footer>
      {reporting && <ReportForm ctx={ctx} post={post.id} onDone={() => setReporting(false)} />}
      {sharing && <ShareToGroup ctx={ctx} post={post} skip={inGroup} onDone={() => setSharing(false)} />}
    </article>
  );
}

function ShareToGroup({ ctx, post, skip, onDone }: { ctx: Ctx; post: Post; skip?: string; onDone: () => void }) {
  const groups = useMyGroups().filter((g) => g.id !== skip);
  const [note, setNote] = useState("");
  async function share(g: { id: string; name: string }) {
    const { error } = await supabase.rpc("share_to_group", { p_post: post.id, p_group: g.id, p_body: note.trim() || null });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`Shared in ${g.name}`); onDone();
  }
  return (
    <div className="report share-to-group">
      {groups.length === 0
        ? <p className="small muted">You're not in any other groups yet. Start one under <b>Groups</b>.</p>
        : <>
            <input aria-label="Add a note (optional)" placeholder="Add a note (optional)" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="chips">{groups.map((g) => <button type="button" key={g.id} className="chip" onClick={() => share(g)}>{g.name}</button>)}</div>
            <p className="hint">{post.is_mine ? "Posts a copy for the group's members only." : `Posts a copy for the group's members only, credited to @${post.author_handle}.`}</p>
          </>}
      <div className="actions"><button type="button" className="sm ghost" onClick={onDone}>Cancel</button></div>
    </div>
  );
}

const KIND_LABEL: Record<Post["kind"], string> = {
  recipe: "Recipe", list: "Market list", note: "Note", spot: "Spot", haul: "Bought today", cooked: "Cooked", plan: "Meal plan",
};

function DishRow({ d, mine, onSave }: { d: SharedDish; mine: boolean; onSave: () => void }) {
  const [open, setOpen] = useState(false);
  const full = (d.ingredients ?? []).length > 0;
  return (
    <li className="dish">
      <div className="row gap wrap">
        <b className="grow">{d.title}</b>
        {d.minutes ? <span className="mono small muted">{d.minutes} min</span> : null}
      </div>
      {d.credit && <p className="small muted">Recipe from {d.credit}</p>}
      {!d.credit && d.recipe_id && <p className="small muted">From the Tote &amp; Table library</p>}
      {full && (
        <>
          {open && (
            <div className="detail">
              <ul>{d.ingredients!.map((i) => <li key={i.name}>{i.name} {i.quantity && <small className="muted">{i.quantity}</small>}</li>)}</ul>
              {(d.steps ?? []).length > 0 && <ol>{d.steps!.map((x, j) => <li key={j}>{x}</li>)}</ol>}
            </div>
          )}
          <div className="row gap">
            <button type="button" className="link" onClick={() => setOpen(!open)}>{open ? "Hide recipe" : "Show recipe"}</button>
            {!mine && <button type="button" className="link" onClick={onSave}>Save to my recipes</button>}
          </div>
        </>
      )}
    </li>
  );
}

function PlanPost({ meals }: { meals: NonNullable<Post["payload"]["meals"]> }) {
  const days = [...new Set(meals.map((m) => m.day))];
  return (
    <div className="plan-post">
      {days.map((day) => (
        <div key={day} className="plan-post-day">
          <h4>{new Date(day + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</h4>
          <ul>
            {meals.filter((m) => m.day === day).map((m, j) => (
              <li key={j}>
                <small className="muted">{MEAL_LABEL[m.meal as Meal] ?? m.meal}</small>
                <span>{m.out ? PLAN_OUT_LABEL[m.out as PlanOutKind] ?? m.out : m.title}
                  {m.credit && <small className="muted"> from {m.credit}</small>}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- people */

interface Suggestion { handle: string; display_name: string | null; neighborhood_label: string | null; reasons: string[] }

function Suggestions({ ctx, openPerson, compact }: { ctx: Ctx; openPerson: (h: string) => void; compact?: boolean }) {
  const [rows, setRows] = useState<Suggestion[] | null>(null);
  const load = useCallback(() => {
    supabase.rpc("suggest_people", { p_limit: compact ? 5 : 12 }).then(({ data }) => setRows((data ?? []) as Suggestion[]));
  }, [compact]);
  useEffect(() => { load(); }, [load]);
  async function follow(h: string) {
    const { data, error } = await supabase.rpc("follow", { p_handle: h });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data === "pending" ? "Request sent" : `Following @${h}`); load();
  }
  return (
    <div className="panel">
      <h2>Cooks like you</h2>
      <p className="hint">Public profiles that share your diets, cuisines, markets, neighborhood or who you cook for. Fill in your profile for better matches.</p>
      {rows && rows.length === 0 && <p className="muted small">No matches yet. As more people make their profiles public they'll show up here.</p>}
      <ul className="people">
        {(rows ?? []).map((s) => (
          <li key={s.handle}>
            <button type="button" className="link person" onClick={() => openPerson(s.handle)}>
              <b>{s.display_name || s.handle}</b> <span className="muted">@{s.handle}</span>
            </button>
            <div className="small muted">{s.reasons.join(" · ")}</div>
            <button type="button" className="sm" onClick={() => follow(s.handle)}>Follow</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Conn { handle: string; display_name: string | null; relation: "request" | "follower" | "requested" | "following" | "blocked" }

function People({ ctx, openPerson }: { ctx: Ctx; openPerson: (h: string) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ handle: string; display_name: string | null; is_public: boolean; neighborhood_label: string | null; follow_status: string }[]>([]);
  const [conns, setConns] = useState<Conn[]>([]);

  const loadConns = useCallback(() => {
    supabase.rpc("my_connections").then(({ data }) => setConns((data ?? []) as Conn[]));
  }, []);
  useEffect(() => { loadConns(); }, [loadConns, ctx.version]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setResults([]); return; }
    const id = window.setTimeout(() => {
      supabase.rpc("search_people", { p_query: t }).then(({ data }) => setResults((data ?? []) as typeof results));
    }, 250);
    return () => window.clearTimeout(id);
  }, [q]);

  async function act(fn: string, args: Record<string, unknown>, msg: string) {
    const { error } = await supabase.rpc(fn, args);
    if (error) { ctx.toast(errMsg(error)); return false; }
    ctx.toast(msg); loadConns(); return true;
  }

  const group = (r: Conn["relation"]) => conns.filter((c) => c.relation === r);
  const requests = group("request");

  return (
    <div className="two-col">
      <div className="col gap-lg">
        <div className="panel">
          <h2>Find people</h2>
          <input type="search" aria-label="Search by name or handle" placeholder="Name or @handle" value={q} onChange={(e) => setQ(e.target.value.replace(/^@/, ""))} />
          <p className="hint">Private profiles only turn up when you type their exact handle.</p>
          <ul className="people">
            {results.map((r) => (
              <li key={r.handle}>
                <button type="button" className="link person" onClick={() => openPerson(r.handle)}><b>{r.display_name || r.handle}</b> <span className="muted">@{r.handle}</span></button>
                <div className="small muted">{r.is_public ? r.neighborhood_label ?? "Public profile" : "Private profile"}</div>
                {r.follow_status === "none"
                  ? <button type="button" className="sm" onClick={() => act("follow", { p_handle: r.handle }, r.is_public ? `Following @${r.handle}` : "Request sent")
                      .then((ok) => ok && setResults((all) => all.map((x) => x.handle === r.handle ? { ...x, follow_status: x.is_public ? "accepted" : "pending" } : x)))}>{r.is_public ? "Follow" : "Ask to follow"}</button>
                  : <span className="pill">{r.follow_status === "pending" ? "Requested" : "Following"}</span>}
              </li>
            ))}
          </ul>
        </div>
        {requests.length > 0 && (
          <div className="panel">
            <h2>Follow requests</h2>
            <ul className="people">
              {requests.map((c) => (
                <li key={c.handle}>
                  <button type="button" className="link person" onClick={() => openPerson(c.handle)}><b>{c.display_name || c.handle}</b> <span className="muted">@{c.handle}</span></button>
                  <div className="actions">
                    <button type="button" className="sm primary" onClick={() => act("respond_follow", { p_handle: c.handle, p_accept: true }, "Approved")}>Approve</button>
                    <button type="button" className="sm ghost" onClick={() => act("respond_follow", { p_handle: c.handle, p_accept: false }, "Declined")}>Decline</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Suggestions ctx={ctx} openPerson={openPerson} />
      </div>
      <div className="panel">
        <h2>Your people</h2>
        {(["following", "requested", "follower", "blocked"] as const).map((r) => group(r).length > 0 && (
          <div key={r}>
            <h3>{{ following: "Following", requested: "Waiting for approval", follower: "Followers", blocked: "Blocked" }[r]}</h3>
            <ul className="people">
              {group(r).map((c) => (
                <li key={c.handle}>
                  <button type="button" className="link person" onClick={() => r !== "blocked" && openPerson(c.handle)}><b>{c.display_name || c.handle}</b> <span className="muted">@{c.handle}</span></button>
                  {r === "following" && <button type="button" className="sm ghost" onClick={() => act("unfollow", { p_handle: c.handle }, "Unfollowed")}>Unfollow</button>}
                  {r === "requested" && <button type="button" className="sm ghost" onClick={() => act("unfollow", { p_handle: c.handle }, "Request withdrawn")}>Withdraw</button>}
                  {r === "follower" && <button type="button" className="sm ghost" onClick={() => act("respond_follow", { p_handle: c.handle, p_accept: false }, "Removed")}>Remove</button>}
                  {r === "blocked" && <button type="button" className="sm ghost" onClick={() => act("unblock_user", { p_handle: c.handle }, "Unblocked")}>Unblock</button>}
                </li>
              ))}
            </ul>
          </div>
        ))}
        {conns.filter((c) => c.relation !== "request").length === 0 && <p className="muted small">You're not following anyone yet.</p>}
      </div>
    </div>
  );
}

function ProfileFacts({ p }: { p: PublicProfile }) {
  return (
    <div className="facts">
      {p.neighborhood && <p className="small">{p.neighborhood}, {p.borough}</p>}
      {p.bio && <p>{p.bio}</p>}
      <div className="tags">
        {(p.diets ?? []).map((d) => <span key={d} className="pill diet">{dietLabel(d)}</span>)}
        {(p.cuisines ?? []).map((c) => <span key={c} className="pill">{c.replace(/_/g, " ")}</span>)}
        {(p.cooks_for ?? []).map((c) => <span key={c} className="pill">Cooks for {c}</span>)}
      </div>
      {(p.markets ?? []).length > 0 && <p className="small muted">Shops at {p.markets!.join(", ")}</p>}
    </div>
  );
}

function Person({ ctx, handle, openPerson, back }: { ctx: Ctx; handle: string; openPerson: (h: string) => void; back: () => void }) {
  const [p, setP] = useState<PublicProfile | null | undefined>(undefined);
  const [posts, setPosts] = useState<Post[]>([]);
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("get_profile", { p_handle: handle });
    if (error) return ctx.toast(errMsg(error));
    const prof = data as PublicProfile | null;
    setP(prof);
    if (prof?.can_view) {
      const { data: rows } = await supabase.rpc("get_feed", { p_scope: "person", p_handle: handle, p_limit: 30 });
      setPosts((rows ?? []) as Post[]);
    } else setPosts([]);
  }, [handle, ctx]);
  useEffect(() => { load(); }, [load]);

  async function rpc(fn: string, args: Record<string, unknown>, msg: string) {
    const { error } = await supabase.rpc(fn, args);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(msg); load();
  }

  if (p === undefined) return <p className="muted">Loading…</p>;
  if (p === null) return <div className="empty"><p>That profile isn't available.</p><button type="button" className="ghost" onClick={back}>Back to people</button></div>;

  return (
    <div className="col gap-lg">
      <div className="panel profile-card">
        <div className="row gap wrap">
          <span className="avatar lg" aria-hidden="true">{(p.display_name || p.handle).slice(0, 1).toUpperCase()}</span>
          <div className="grow">
            <h2>{p.display_name || p.handle}</h2>
            <p className="muted small">@{p.handle} · {p.is_public ? "Public" : "Private"} profile{p.follows_me ? " · Follows you" : ""}</p>
          </div>
          {p.follow_status === "none" && <button type="button" className="primary" onClick={() => rpc("follow", { p_handle: p.handle }, p.is_public ? "Following" : "Request sent")}>{p.is_public ? "Follow" : "Ask to follow"}</button>}
          {p.follow_status === "pending" && <button type="button" onClick={() => rpc("unfollow", { p_handle: p.handle }, "Request withdrawn")}>Requested</button>}
          {p.follow_status === "accepted" && <button type="button" onClick={() => rpc("unfollow", { p_handle: p.handle }, "Unfollowed")}>Following</button>}
        </div>
        <div className="summary">
          <div className="figure"><b>{p.followers}</b><span>followers</span></div>
          <div className="figure"><b>{p.following}</b><span>following</span></div>
          {p.posts !== null && <div className="figure"><b>{p.posts}</b><span>posts</span></div>}
        </div>
        {p.can_view ? <ProfileFacts p={p} /> : <p className="hint">This profile is private. Once @{p.handle} approves your request you'll see their posts.</p>}
        <div className="actions">
          <button type="button" className="sm ghost" onClick={() => setReporting(!reporting)}>Report</button>
          <button type="button" className="sm ghost" onClick={() => rpc("block_user", { p_handle: p.handle }, `Blocked @${p.handle}`).then(back)}>Block</button>
        </div>
        {reporting && <ReportForm ctx={ctx} handle={p.handle} onDone={() => setReporting(false)} />}
      </div>
      {posts.map((x) => <PostCard key={x.id} ctx={ctx} post={x} openPerson={openPerson} onTag={() => {}} onChange={(n) => setPosts((all) => n ? all.map((y) => y.id === n.id ? n : y) : all.filter((y) => y.id !== x.id))} />)}
    </div>
  );
}

function MyProfile({ ctx, me, onSaved, openPerson }: { ctx: Ctx; me: Profile; onSaved: (p: Profile) => void; openPerson: (h: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [p, setP] = useState<PublicProfile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  useEffect(() => {
    supabase.rpc("get_profile", { p_handle: me.handle }).then(({ data }) => setP(data as PublicProfile));
    supabase.rpc("get_feed", { p_scope: "mine", p_limit: 30 }).then(({ data }) => setPosts((data ?? []) as Post[]));
  }, [me]);

  if (editing) return (
    <div className="panel">
      <h2>Edit profile</h2>
      <ProfileForm ctx={ctx} initial={me} onSaved={(x) => { onSaved(x); setEditing(false); }} onCancel={() => setEditing(false)} />
    </div>
  );
  return (
    <div className="col gap-lg">
      <div className="panel profile-card">
        <div className="row gap wrap">
          <span className="avatar lg" aria-hidden="true">{(me.display_name || me.handle).slice(0, 1).toUpperCase()}</span>
          <div className="grow">
            <h2>{me.display_name || me.handle}</h2>
            <p className="muted small">@{me.handle} · {me.is_public ? "Public profile: anyone signed in can see your public posts" : "Private profile: only followers you approve see your posts"}</p>
          </div>
          <button type="button" onClick={() => setEditing(true)}>Edit profile</button>
        </div>
        {p && (
          <>
            <div className="summary">
              <div className="figure"><b>{p.followers}</b><span>followers</span></div>
              <div className="figure"><b>{p.following}</b><span>following</span></div>
              <div className="figure"><b>{posts.length}</b><span>posts</span></div>
            </div>
            <ProfileFacts p={{ ...p, cooks_for: me.show_cooks_for ? p.cooks_for : null }} />
            {!me.show_cooks_for && me.cooks_for.length > 0 && <p className="hint">Who you cook for is hidden from others. It's only used to match you if you switch it on.</p>}
          </>
        )}
      </div>
      {posts.map((x) => <PostCard key={x.id} ctx={ctx} post={x} openPerson={openPerson} onTag={() => {}} onChange={(n) => setPosts((all) => n ? all.map((y) => y.id === n.id ? n : y) : all.filter((y) => y.id !== x.id))} />)}
    </div>
  );
}

function Toggle<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => {
        const on = value.includes(o.id);
        return <button type="button" key={o.id} className={on ? "chip on" : "chip"} aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.id) : [...value, o.id])}>{o.label}</button>;
      })}
    </div>
  );
}

export function ProfileForm({ ctx, initial, onSaved, onCancel }: { ctx: Ctx; initial: Profile | null; onSaved: (p: Profile) => void; onCancel?: () => void }) {
  const hoods = useNeighborhoods();
  const cuisines = useCuisines();
  const [handle, setHandle] = useState(initial?.handle ?? "");
  const [name, setName] = useState(initial?.display_name ?? "");
  const [bio, setBio] = useState(initial?.bio ?? "");
  const [isPublic, setPublic] = useState(initial?.is_public ?? false);
  const [hood, setHood] = useState(initial?.neighborhood ?? "");
  const [markets, setMarkets] = useState<string[]>(initial?.markets ?? []);
  const [market, setMarket] = useState("");
  const [diets, setDiets] = useState<string[]>(initial?.diets ?? []);
  const [cuis, setCuis] = useState<string[]>(initial?.cuisines ?? []);
  const [cooksFor, setCooksFor] = useState<string[]>(initial?.cooks_for ?? []);
  const [showCooks, setShowCooks] = useState(initial?.show_cooks_for ?? false);
  const [busy, setBusy] = useState(false);

  function addMarket() {
    const m = market.trim().slice(0, 60);
    if (m && !markets.includes(m) && markets.length < 8) setMarkets([...markets, m]);
    setMarket("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const h = handle.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,24}$/.test(h)) return ctx.toast("Handles are 3 to 24 letters, numbers or underscores");
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const row = {
      user_id: u.user!.id, handle: h, display_name: name.trim() || null, bio: bio.trim() || null, is_public: isPublic,
      neighborhood: hood || null, markets, diets, cuisines: cuis, cooks_for: cooksFor, show_cooks_for: showCooks,
    };
    const { data, error } = await supabase.from("profiles").upsert(row).select().single();
    setBusy(false);
    if (error) return ctx.toast(/duplicate|unique/i.test(error.message) ? "That handle is taken" : errMsg(error));
    ctx.toast("Profile saved"); onSaved(data as Profile);
  }

  return (
    <form className="col profile-form" onSubmit={save}>
      <div className="filter-grid">
        <label>Handle<input value={handle} maxLength={24} onChange={(e) => setHandle(e.target.value)} placeholder="lentil_lover" autoCapitalize="none" autoCorrect="off" required /></label>
        <label>Display name<input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Optional" /></label>
        <label>Neighborhood
          <select value={hood} onChange={(e) => setHood(e.target.value)}>
            <option value="">Don't say</option>
            {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((x) => x.borough === b).map((x) => <option key={x.slug} value={x.slug}>{x.label}</option>)}</optgroup>)}
          </select>
        </label>
      </div>
      <label className="field">Bio<textarea rows={2} maxLength={280} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Weeknight cook, Saturday greenmarket regular" /></label>

      <fieldset className="privacy">
        <legend>Who can see you</legend>
        <label className="check-row"><input type="radio" name="vis" checked={!isPublic} onChange={() => setPublic(false)} /> <span><b>Private</b>. Only followers you approve see your posts and details. You won't show up in search or suggestions; people need your exact handle.</span></label>
        <label className="check-row"><input type="radio" name="vis" checked={isPublic} onChange={() => setPublic(true)} /> <span><b>Public</b>. Anyone signed in can follow you and see posts you share with everyone. You can still post to followers only.</span></label>
      </fieldset>

      <p className="filter-label">How you eat</p>
      <Toggle label="Diets" options={DIETS} value={diets} onChange={setDiets} />
      <p className="filter-label">Cuisines you cook</p>
      <Toggle label="Cuisines" options={cuisines.map((c) => ({ id: c.slug, label: c.label }))} value={cuis} onChange={setCuis} />

      <p className="filter-label">Markets you shop at</p>
      <div className="row gap wrap">
        <input className="grow" list="profile-markets" value={market} maxLength={60} onChange={(e) => setMarket(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addMarket(); } }} placeholder="Union Square Greenmarket" />
        <button type="button" onClick={addMarket}>Add</button>
      </div>
      <datalist id="profile-markets">{MARKET_SUGGESTIONS.map((m) => <option key={m} value={m} />)}</datalist>
      {markets.length > 0 && <div className="tags">{markets.map((m) => <button type="button" key={m} className="pill tag" onClick={() => setMarkets(markets.filter((x) => x !== m))}>{m}<span aria-hidden="true">&nbsp;×</span></button>)}</div>}

      <p className="filter-label">Who you cook for</p>
      <Toggle label="Who you cook for" options={COOKS_FOR} value={cooksFor} onChange={setCooksFor} />
      <label className="check-row toggles"><input type="checkbox" checked={showCooks} onChange={(e) => setShowCooks(e.target.checked)} /> Show this on my profile and use it to match me with similar households</label>
      <p className="hint">Off by default. Only the age groups are ever shared, never names, ages or anything about your household members.</p>

      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
        {onCancel && <button type="button" className="ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}
