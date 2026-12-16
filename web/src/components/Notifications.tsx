import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";
import { ago } from "../social";

interface Note {
  id: number; type: string; created_at: string; read: boolean; actor_handle: string | null; actor_name: string | null;
  post_id: string | null; post_title: string | null; event_id: string | null; event_title: string | null; detail: string | null;
  group_id: string | null;
  guest_name?: string | null;   // someone invited by email, without an account
}

function text(n: Note) {
  const who = n.actor_name || (n.actor_handle ? "@" + n.actor_handle : n.guest_name ? `${n.guest_name} (by email)` : "Someone");
  switch (n.type) {
    case "follow": return `${who} followed you`;
    case "follow_request": return `${who} asked to follow you`;
    case "follow_accepted": return `${who} approved your follow request`;
    case "like": return `${who} liked "${n.post_title ?? "your post"}"`;
    case "invite": return `${who} invited you to ${n.event_title ?? "an event"}`;
    case "rsvp": return `${who} ${n.detail === "going" ? "is coming to" : n.detail === "maybe" ? "might come to" : "can't make"} ${n.event_title ?? "your event"}`;
    case "dish_claimed": return `${who} is bringing ${n.detail ?? "a dish"} to ${n.event_title ?? "your event"}`;
    case "task_claimed": return `${who} signed up for "${n.detail ?? "a job"}" at ${n.event_title ?? "your event"}`;
    case "task_assigned": return `${who} asked you to take "${n.detail ?? "something"}" for ${n.event_title ?? "an event"}`;
    case "task_dropped": return `${who} can't do "${n.detail ?? "their part"}" for ${n.event_title ?? "your event"} anymore. It's open again`;
    case "event_message": return `${who} in ${n.event_title ?? "an event"}: ${n.detail ?? ""}`;
    case "event_updated": return `${n.event_title ?? "An event"} changed time or place`;
    case "group_invite": return `${who} invited you to the group ${n.detail ?? ""}`;
    case "group_request": return `${who} asked to join ${n.detail ?? "your group"}`;
    case "group_accepted": return `You're in ${n.detail ?? "the group"}`;
    case "recipe_submitted": return `${who} submitted "${n.detail ?? "a recipe"}" to the catalog`;
    case "recipe_approved": return `"${n.detail ?? "Your recipe"}" is now in the catalog`;
    case "recipe_rejected": return `"${n.detail ?? "Your recipe"}" wasn't accepted. See the reviewer's note`;
    default: return "Something new";
  }
}

// In-app only: nothing here sends email or push notifications.
export default function Notifications({ onOpen }: { onOpen: (target: { event?: string; handle?: string; tab?: "social"; recipes?: "mine" | "review"; group?: string }) => void }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    supabase.rpc("my_notifications", { p_limit: 40 }).then(({ data }) => setNotes((data ?? []) as Note[]));
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let ch: ReturnType<typeof supabase.channel> | null = null;
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      ch = supabase.channel(`notes-${data.user.id}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${data.user.id}` }, () => load())
        .subscribe();
    });
    return () => { if (ch) supabase.removeChannel(ch); };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  const unread = notes.filter((n) => !n.read).length;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread) {
      await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
      setTimeout(() => setNotes((all) => all.map((n) => ({ ...n, read: true }))), 1500);
    }
  }
  function go(n: Note) {
    setOpen(false);
    if (n.type === "recipe_submitted") onOpen({ recipes: "review" });
    else if (n.type === "recipe_approved" || n.type === "recipe_rejected") onOpen({ recipes: "mine" });
    else if (n.event_id) onOpen({ event: n.event_id });
    else if (n.group_id) onOpen({ group: n.group_id });
    else if (n.type === "follow_request") onOpen({ tab: "social", handle: n.actor_handle ?? undefined });
    else if (n.actor_handle) onOpen({ handle: n.actor_handle });
  }
  async function clear() {
    await supabase.from("notifications").delete().not("id", "is", null);
    setNotes([]);
  }

  return (
    <div className="bell" ref={box}>
      <button type="button" className="ghost bell-btn" aria-expanded={open} aria-haspopup="true" onClick={toggle}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 3.5a2 2 0 0 0 4 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {unread > 0 && <span className="bell-count">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="bell-panel" role="dialog" aria-label="Notifications">
          <div className="panel-head"><h2>Notifications</h2>{notes.length > 0 && <button type="button" className="link small" onClick={clear}>Clear all</button>}</div>
          {notes.length === 0 && <p className="muted small">Nothing yet. Follows, likes, invites, group requests, RSVPs, dish sign-ups, event messages and recipe reviews show up here.</p>}
          <ul>
            {notes.map((n) => (
              <li key={n.id}>
                <button type="button" className={`note-row ${n.read ? "" : "unread"}`} onClick={() => go(n)}>
                  <span className="grow">{text(n)}</span>
                  <span className="small muted">{ago(n.created_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
