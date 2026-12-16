import { useCallback, useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import { ago, BOROUGHS, useNeighborhoods, type MyGroup, type Post, type Profile } from "../social";
import ShareComposer, { SHARE_KINDS, type ShareKind } from "./ShareComposer";
import { PostCard } from "./Community";

interface Member { handle: string; display_name: string | null; role: "owner" | "member"; status: "member" | "invited" | "requested"; is_me: boolean }
interface Detail {
  id: string; name: string; about: string | null; is_listed: boolean; neighborhood: string | null; neighborhood_label: string | null;
  my_role: "owner" | "member" | null; my_status: "member" | "invited" | "requested" | null; members_count: number;
  invited_by: { handle: string; display_name: string | null } | null; members: Member[] | null;
}
interface Found { id: string; name: string; about: string | null; neighborhood_label: string | null; members: number; my_status: string | null }

const who = (p: { handle: string; display_name: string | null }) => p.display_name || "@" + p.handle;

export default function Groups({ ctx, me, openPerson, initial }: { ctx: Ctx; me: Profile; openPerson: (h: string) => void; initial: string | null }) {
  const [open, setOpen] = useState<string | null>(initial);
  const [mine, setMine] = useState<MyGroup[] | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    supabase.rpc("my_groups").then(({ data, error }) => { if (error) ctx.toast(errMsg(error)); setMine((data ?? []) as MyGroup[]); });
  }, [ctx]);
  useEffect(() => { load(); }, [load, ctx.version]);

  async function answer(id: string, accept: boolean) {
    const { error } = await supabase.rpc("respond_group_invite", { p_group: id, p_accept: accept });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(accept ? "You're in" : "Invite declined"); load();
    if (accept) setOpen(id);
  }

  if (open) return <GroupView ctx={ctx} me={me} id={open} openPerson={openPerson} back={() => { setOpen(null); load(); }} />;

  const invites = (mine ?? []).filter((g) => g.status === "invited");
  const member = (mine ?? []).filter((g) => g.status === "member");
  const asked = (mine ?? []).filter((g) => g.status === "requested");

  return (
    <div className="two-col">
      <div className="col gap-lg">
        {invites.length > 0 && (
          <div className="panel">
            <h2>Invites</h2>
            <ul className="people">
              {invites.map((g) => (
                <li key={g.id}>
                  <span><b>{g.name}</b> <span className="small muted">{g.invited_by_handle ? `from @${g.invited_by_handle}` : ""} · {g.members} {g.members === 1 ? "member" : "members"}</span></span>
                  <div className="actions">
                    <button type="button" className="sm primary" onClick={() => answer(g.id, true)}>Join</button>
                    <button type="button" className="sm ghost" onClick={() => answer(g.id, false)}>Decline</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {creating
          ? <CreateGroup ctx={ctx} me={me} onDone={(id) => { setCreating(false); load(); if (id) setOpen(id); }} />
          : (
            <div className="panel">
              <div className="panel-head"><h2>Your groups</h2><button type="button" className="sm primary" onClick={() => setCreating(true)}>Start a group</button></div>
              {mine === null && <p className="muted small">Loading…</p>}
              {mine && member.length === 0 && (
                <p className="muted small">Groups are small circles for cooking together: your building, a CSA pickup, a parents' group, a supper club. Posts in a group are only for its members.</p>
              )}
              <ul className="group-list">
                {member.map((g) => (
                  <li key={g.id}>
                    <button type="button" className="group-row" onClick={() => setOpen(g.id)}>
                      <span className="group-mark" aria-hidden="true">{g.name.slice(0, 1).toUpperCase()}</span>
                      <span className="grow">
                        <b>{g.name}</b>
                        <span className="small muted">
                          {g.members} {g.members === 1 ? "member" : "members"}
                          {g.neighborhood_label ? ` · ${g.neighborhood_label}` : ""}
                          {g.last_post_at ? ` · last post ${ago(g.last_post_at)}` : ""}
                        </span>
                      </span>
                      {g.requests > 0 && <span className="pill diet">{g.requests} to approve</span>}
                      <span className="pill">{g.is_listed ? "Listed" : "Private"}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {asked.length > 0 && (
                <>
                  <h3>Waiting for approval</h3>
                  <ul className="people">
                    {asked.map((g) => (
                      <li key={g.id}><b>{g.name}</b><LeaveButton ctx={ctx} id={g.id} label="Withdraw" onDone={load} /></li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
      </div>
      <FindGroups ctx={ctx} onChange={load} />
    </div>
  );
}

function LeaveButton({ ctx, id, label, onDone }: { ctx: Ctx; id: string; label: string; onDone: () => void }) {
  return (
    <button type="button" className="sm ghost" onClick={async () => {
      const { error } = await supabase.rpc("leave_group", { p_group: id });
      if (error) return ctx.toast(errMsg(error));
      onDone();
    }}>{label}</button>
  );
}

/* ---------------------------------------------------------------- start a group */

function CreateGroup({ ctx, me, onDone }: { ctx: Ctx; me: Profile; onDone: (id: string | null) => void }) {
  const hoods = useNeighborhoods();
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [hood, setHood] = useState(me.neighborhood ?? "");
  const [listed, setListed] = useState(false);
  const [busy, setBusy] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return ctx.toast("Give it a name");
    setBusy(true);
    const { data, error } = await supabase.rpc("create_group", { p_name: name.trim(), p_about: about.trim() || null, p_listed: listed, p_neighborhood: hood || null });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Group started. Now invite people"); onDone(data as string);
  }

  return (
    <form className="tray composer" onSubmit={create}>
      <div className="row gap wrap"><h2 className="grow">Start a group</h2><button type="button" className="ghost sm" onClick={() => onDone(null)}>Cancel</button></div>
      <label className="field">Name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="4th floor cooks, Sunday soup club" /></label>
      <label className="field">What it's for (optional)<textarea rows={2} maxLength={280} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="Swapping extras, splitting bulk buys, a potluck every month" /></label>
      <label className="field">Neighborhood
        <select value={hood} onChange={(e) => setHood(e.target.value)}>
          <option value="">Don't say</option>
          {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>)}
        </select>
      </label>
      <label className="check-row toggles"><input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} /> List it, so people can find it and ask to join</label>
      <p className="hint">{listed
        ? "Anyone signed in can see its name, what it's for, neighborhood and size, and ask to join. You approve each request. Posts stay members-only."
        : "Private: nobody can find it. People join only when a member invites them."}</p>
      <button type="submit" className="primary" disabled={busy}>{busy ? "Starting…" : "Start group"}</button>
    </form>
  );
}

/* ---------------------------------------------------------------- find listed groups */

function FindGroups({ ctx, onChange }: { ctx: Ctx; onChange: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Found[]>([]);
  const load = useCallback(() => {
    supabase.rpc("find_groups", { p_query: q.trim() || null, p_neighborhood: null }).then(({ data }) => setRows((data ?? []) as Found[]));
  }, [q]);
  useEffect(() => { const t = window.setTimeout(load, 250); return () => window.clearTimeout(t); }, [load]);

  async function ask(g: Found) {
    const { data, error } = await supabase.rpc("request_to_join", { p_group: g.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(data === "member" ? `You're in ${g.name}` : "Request sent. An owner will let you in");
    load(); onChange();
  }

  return (
    <div className="panel">
      <h2>Find groups</h2>
      <input type="search" aria-label="Search groups" placeholder="Search by name or what it's for" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="hint">Only listed groups show here. Private groups are invite-only.</p>
      {rows.length === 0 && <p className="muted small">{q.trim() ? "No listed groups match." : "No listed groups yet."}</p>}
      <ul className="people">
        {rows.map((g) => (
          <li key={g.id}>
            <span>
              <b>{g.name}</b>
              <span className="small muted"> {g.members} {g.members === 1 ? "member" : "members"}{g.neighborhood_label ? ` · ${g.neighborhood_label}` : ""}</span>
              {g.about && <span className="small block">{g.about}</span>}
            </span>
            {g.my_status === "requested"
              ? <span className="pill">Requested</span>
              : <button type="button" className="sm" onClick={() => ask(g)}>{g.my_status === "invited" ? "Join" : "Ask to join"}</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- one group */

function GroupView({ ctx, me, id, openPerson, back }: { ctx: Ctx; me: Profile; id: string; openPerson: (h: string) => void; back: () => void }) {
  const [g, setG] = useState<Detail | null>(null);
  const [missing, setMissing] = useState(false);
  const load = useCallback(() => {
    supabase.rpc("group_detail", { p_group: id }).then(({ data, error }) => {
      if (error) { setMissing(true); return; }
      setG(data as Detail);
    });
  }, [id]);
  useEffect(() => { load(); }, [load, ctx.version]);

  if (missing) return (
    <div className="empty"><p>This group isn't available. It may be private, or it was deleted.</p><button type="button" className="ghost" onClick={back}>Back to groups</button></div>
  );
  if (!g) return <p className="muted">Loading…</p>;

  const head = (
    <div className="group-head">
      <button type="button" className="link" onClick={back}>All groups</button>
      <div className="row gap wrap">
        <span className="group-mark lg" aria-hidden="true">{g.name.slice(0, 1).toUpperCase()}</span>
        <div className="grow">
          <h2>{g.name}</h2>
          <p className="small muted">{g.members_count} {g.members_count === 1 ? "member" : "members"}{g.neighborhood_label ? ` · ${g.neighborhood_label}` : ""} · {g.is_listed ? "Listed" : "Private"}</p>
        </div>
      </div>
      {g.about && <p>{g.about}</p>}
    </div>
  );

  if (g.my_status !== "member") return (
    <div className="panel">
      {head}
      <Outside ctx={ctx} g={g} reload={load} back={back} />
    </div>
  );

  return (
    <>
      {head}
      <div className="feed-layout">
        <div className="col feed-col"><GroupFeed ctx={ctx} me={me} g={g} openPerson={openPerson} /></div>
        <aside className="col feed-side gap-lg">
          <Members ctx={ctx} g={g} reload={load} openPerson={openPerson} />
          <GroupSettings ctx={ctx} g={g} reload={load} back={back} />
        </aside>
      </div>
    </>
  );
}

function Outside({ ctx, g, reload, back }: { ctx: Ctx; g: Detail; reload: () => void; back: () => void }) {
  async function rpc(fn: string, args: Record<string, unknown>, msg: string, after: () => void) {
    const { error } = await supabase.rpc(fn, args);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(msg); after();
  }
  if (g.my_status === "invited") return (
    <>
      <p>{g.invited_by ? `${who(g.invited_by)} invited you.` : "You're invited."} Posts here are only for members.</p>
      <div className="actions">
        <button type="button" className="primary" onClick={() => rpc("respond_group_invite", { p_group: g.id, p_accept: true }, "You're in", reload)}>Join</button>
        <button type="button" className="ghost" onClick={() => rpc("respond_group_invite", { p_group: g.id, p_accept: false }, "Invite declined", back)}>Decline</button>
      </div>
    </>
  );
  if (g.my_status === "requested") return (
    <>
      <p className="muted">You asked to join. An owner will let you in.</p>
      <button type="button" className="ghost" onClick={() => rpc("leave_group", { p_group: g.id }, "Request withdrawn", back)}>Withdraw request</button>
    </>
  );
  return (
    <>
      <p className="muted">Posts in this group are only for members.</p>
      <button type="button" className="primary" onClick={() => rpc("request_to_join", { p_group: g.id }, "Request sent", reload)}>Ask to join</button>
    </>
  );
}

function GroupFeed({ ctx, me, g, openPerson }: { ctx: Ctx; me: Profile; g: Detail; openPerson: (h: string) => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [composing, setComposing] = useState<ShareKind | null | false>(false);

  const load = useCallback(async (before?: string) => {
    setBusy(true);
    const { data, error } = await supabase.rpc("group_feed", { p_group: g.id, p_before: before ?? null, p_limit: 20 });
    setBusy(false);
    if (error) return ctx.toast(errMsg(error));
    const rows = (data ?? []) as Post[];
    setPosts((prev) => (before ? [...prev, ...rows] : rows));
    setMore(rows.length === 20);
  }, [g.id, ctx]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      {composing !== false
        ? <ShareComposer ctx={ctx} me={me} initial={composing} group={{ id: g.id, name: g.name }} onDone={(posted) => { setComposing(false); if (posted) load(); }} />
        : (
          <div className="share-bar">
            <span className="share-bar-label">Share</span>
            {SHARE_KINDS.map((k) => (
              <button type="button" key={k.id} className={k.id === "note" ? "sm primary" : "sm"} onClick={() => setComposing(k.id)}>{k.label}</button>
            ))}
          </div>
        )}
      {posts.length === 0 && !busy && (
        <div className="empty"><p>Nothing here yet. Share a note, a recipe or what you picked up today, or share a post from the main feed with <b>Share to a group</b>.</p></div>
      )}
      {posts.map((p) => (
        <PostCard key={p.id} ctx={ctx} post={p} openPerson={openPerson} onTag={() => {}} inGroup={g.id}
          onChange={(next) => setPosts((all) => next ? all.map((x) => x.id === next.id ? next : x) : all.filter((x) => x.id !== p.id))} />
      ))}
      {more && <button type="button" className="ghost" disabled={busy} onClick={() => load(posts[posts.length - 1]?.created_at)}>{busy ? "Loading…" : "Older posts"}</button>}
    </>
  );
}

function Members({ ctx, g, reload, openPerson }: { ctx: Ctx; g: Detail; reload: () => void; openPerson: (h: string) => void }) {
  const [people, setPeople] = useState<{ handle: string; display_name: string | null; relation: string }[]>([]);
  const [handle, setHandle] = useState("");
  const owner = g.my_role === "owner";
  useEffect(() => {
    supabase.rpc("my_connections").then(({ data }) => setPeople(((data ?? []) as typeof people).filter((p) => p.relation === "following" || p.relation === "follower")));
  }, []);
  const all = g.members ?? [];
  const inGroup = new Set(all.map((m) => m.handle));
  const choices = [...new Map(people.filter((p) => !inGroup.has(p.handle)).map((p) => [p.handle, p])).values()];
  const members = all.filter((m) => m.status === "member");
  const requests = all.filter((m) => m.status === "requested");
  const invited = all.filter((m) => m.status === "invited");

  async function rpc(fn: string, args: Record<string, unknown>, msg: string) {
    const { data, error } = await supabase.rpc(fn, args);
    if (error) { ctx.toast(errMsg(error)); return; }
    ctx.toast(typeof data === "string" && data === "requested" ? "They've asked to join. An owner can let them in" : msg); reload();
  }
  const invite = (h: string) => rpc("invite_to_group", { p_group: g.id, p_handle: h.replace(/^@/, "") }, `Invited @${h.replace(/^@/, "")}`).then(() => setHandle(""));

  return (
    <div className="panel">
      <div className="panel-head"><h2>Members</h2><small>{members.length}</small></div>
      {owner && requests.length > 0 && (
        <>
          <h3>Asking to join</h3>
          <ul className="people">
            {requests.map((m) => (
              <li key={m.handle}>
                <button type="button" className="link person" onClick={() => openPerson(m.handle)}><b>{who(m)}</b> <span className="muted">@{m.handle}</span></button>
                <div className="actions">
                  <button type="button" className="sm primary" onClick={() => rpc("respond_join_request", { p_group: g.id, p_handle: m.handle, p_accept: true }, `${who(m)} is in`)}>Let in</button>
                  <button type="button" className="sm ghost" onClick={() => rpc("respond_join_request", { p_group: g.id, p_handle: m.handle, p_accept: false }, "Declined")}>Decline</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <ul className="people">
        {members.map((m) => (
          <li key={m.handle}>
            <button type="button" className="link person" onClick={() => openPerson(m.handle)}><b>{who(m)}</b> <span className="muted">@{m.handle}</span></button>
            {m.role === "owner" && <span className="pill">Owner</span>}
            {owner && !m.is_me && m.role !== "owner" && (
              <details className="member-more">
                <summary className="sm ghost">More</summary>
                <div className="actions">
                  <button type="button" className="sm ghost" onClick={() => rpc("make_group_owner", { p_group: g.id, p_handle: m.handle }, `${who(m)} is now an owner`)}>Make owner</button>
                  <button type="button" className="sm ghost" onClick={() => rpc("remove_from_group", { p_group: g.id, p_handle: m.handle }, `Removed ${who(m)}`)}>Remove</button>
                </div>
              </details>
            )}
          </li>
        ))}
      </ul>
      {invited.length > 0 && (
        <>
          <h3>Invited</h3>
          <ul className="people">
            {invited.map((m) => (
              <li key={m.handle}>
                <span><b>{who(m)}</b> <span className="muted">@{m.handle}</span></span>
                {owner && <button type="button" className="sm ghost" onClick={() => rpc("remove_from_group", { p_group: g.id, p_handle: m.handle }, "Invite canceled")}>Cancel</button>}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Invite</h3>
      {choices.length > 0 && <div className="chips">{choices.map((p) => <button type="button" key={p.handle} className="chip" onClick={() => invite(p.handle)}>+ {who(p)}</button>)}</div>}
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); if (handle.trim()) invite(handle.trim()); }}>
        <input className="grow" aria-label="Handle" placeholder="@handle" value={handle} onChange={(e) => setHandle(e.target.value)} autoCapitalize="none" />
        <button type="submit" className="sm">Invite</button>
      </form>
      <p className="hint">You can invite people you follow, people who follow you, your household, and people in your other groups.</p>
    </div>
  );
}

function GroupSettings({ ctx, g, reload, back }: { ctx: Ctx; g: Detail; reload: () => void; back: () => void }) {
  const hoods = useNeighborhoods();
  const owner = g.my_role === "owner";
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(g.name);
  const [about, setAbout] = useState(g.about ?? "");
  const [hood, setHood] = useState(g.neighborhood ?? "");
  const [listed, setListed] = useState(g.is_listed);
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
  const others = (g.members ?? []).filter((m) => m.status === "member" && !m.is_me).length;
  const otherOwners = (g.members ?? []).some((m) => m.role === "owner" && !m.is_me);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("groups").update({ name: name.trim(), about: about.trim() || null, neighborhood: hood || null, is_listed: listed }).eq("id", g.id);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast("Saved"); setEditing(false); reload();
  }
  async function leave() {
    const { error } = await supabase.rpc("leave_group", { p_group: g.id });
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(others ? `You left ${g.name}` : `${g.name} was deleted`); back();
  }
  async function remove() {
    const { error } = await supabase.from("groups").delete().eq("id", g.id);
    if (error) return ctx.toast(errMsg(error));
    ctx.toast(`${g.name} was deleted`); back();
  }

  return (
    <div className="panel">
      <h2>{owner ? "Group settings" : "Your membership"}</h2>
      {owner && !editing && (
        <>
          <p className="small">{g.is_listed ? "Listed: people can find it and ask to join. You approve each request." : "Private: only people a member invites can join."}</p>
          <button type="button" className="sm" onClick={() => setEditing(true)}>Edit group</button>
        </>
      )}
      {owner && editing && (
        <form className="col gap" onSubmit={save}>
          <label className="field">Name<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field">What it's for<textarea rows={2} maxLength={280} value={about} onChange={(e) => setAbout(e.target.value)} /></label>
          <label className="field">Neighborhood
            <select value={hood} onChange={(e) => setHood(e.target.value)}>
              <option value="">Don't say</option>
              {BOROUGHS.map((b) => <optgroup key={b} label={b}>{hoods.filter((h) => h.borough === b).map((h) => <option key={h.slug} value={h.slug}>{h.label}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="check-row toggles"><input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} /> Listed in Find groups</label>
          <div className="actions"><button type="submit" className="sm primary">Save</button><button type="button" className="sm ghost" onClick={() => setEditing(false)}>Cancel</button></div>
        </form>
      )}
      <hr />
      {confirm === null && (
        <div className="actions">
          <button type="button" className="sm ghost" onClick={() => setConfirm("leave")}>Leave group</button>
          {owner && <button type="button" className="sm ghost danger" onClick={() => setConfirm("delete")}>Delete group</button>}
        </div>
      )}
      {confirm === "leave" && (
        <div className="confirm">
          <p className="small">{others === 0
            ? "You're the only member, so leaving deletes the group and its posts."
            : owner && !otherOwners
              ? "You're the only owner, so the longest-standing member becomes owner. Your posts stay in the group."
              : "You'll stop seeing the group's posts. Your posts stay in the group."}</p>
          <div className="actions"><button type="button" className="sm primary" onClick={leave}>Leave</button><button type="button" className="sm ghost" onClick={() => setConfirm(null)}>Cancel</button></div>
        </div>
      )}
      {confirm === "delete" && (
        <div className="confirm">
          <p className="small">Deletes {g.name} and every post in it for all {g.members_count} members. This can't be undone.</p>
          <div className="actions"><button type="button" className="sm primary" onClick={remove}>Delete for everyone</button><button type="button" className="sm ghost" onClick={() => setConfirm(null)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}
