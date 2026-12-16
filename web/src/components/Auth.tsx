import { useState } from "react";
import { supabase, errMsg } from "../supabase";
import Illustration from "./Illustrations";

export default function Auth({ invite, onBack }: { invite?: string | null; onBack?: () => void } = {}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up" | "forgot">("up");
  // An expired or already-used reset link comes back with the reason in the URL hash.
  const [msg, setMsg] = useState<string | null>(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    if (!h.get("error")) return null;
    history.replaceState(null, "", window.location.pathname);
    return h.get("error_code") === "otp_expired"
      ? "That reset link has expired or was already used. Request a new one below."
      : h.get("error_description") ?? "That link didn’t work. Please try again.";
  });
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin + window.location.pathname,
        });
        if (error) throw error;
        setMsg("If there’s an account for that email, a reset link is on its way. Open it on this device to choose a new password.");
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: window.location.href },
        });
        if (error) throw error;
        if (!data.session) setMsg("Check your inbox to confirm your email, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const m = errMsg(err);
      if (/already registered|already exists/i.test(m)) { setMode("in"); setMsg("You already have an account with that email. Sign in, or use “Forgot your password?” to reset it."); }
      else if (/invalid login credentials/i.test(m)) setMsg("That email and password don’t match. Try again, or use “Forgot your password?” below.");
      else setMsg(m);
    } finally { setBusy(false); }
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <Illustration name="market" className="auth-ill" />
        <h1>Tote &amp; Table</h1>
        <p>Build your market list, track what’s in your pantry, and see which recipes you can cook as you shop. Learn how to keep food fresh and plan meals for the whole family, from adults to infants.</p>
      </div>
      <form className="auth-card" onSubmit={submit}>
        {invite && <p className="note invite-note">Join to add <b>{invite}</b> to your events. Your answer and dishes come with you. {onBack && <button type="button" className="link" onClick={onBack}>Back to the invite</button>}</p>}
        <h2>{mode === "up" ? "Create your kitchen" : mode === "in" ? "Welcome back" : "Reset your password"}</h2>
        {mode === "forgot" && <p className="hint">Enter the email you signed up with and we’ll send you a link to choose a new password.</p>}
        <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {mode !== "forgot" && (
          <label>Password<input type="password" name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder="6+ characters" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        )}
        <button type="submit" className="primary" disabled={busy}>{mode === "up" ? "Sign up" : mode === "in" ? "Sign in" : "Send reset link"}</button>
        {mode === "in" && <button type="button" className="link" onClick={() => { setMode("forgot"); setMsg(null); }}>Forgot your password?</button>}
        <button type="button" className="ghost" onClick={() => { setMode(mode === "up" ? "in" : mode === "in" ? "up" : "in"); setMsg(null); }}>
          {mode === "up" ? "Have an account? Sign in" : mode === "in" ? "New here? Create an account" : "Back to sign in"}
        </button>
        {msg && <p className="note" role="status">{msg}</p>}
      </form>
    </div>
  );
}

// Shown after someone opens a reset link: Supabase has signed them in for recovery, so they set a new password.
export function SetPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return setMsg("The two passwords don’t match.");
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setMsg(errMsg(error));
    onDone();
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <Illustration name="market" className="auth-ill" />
        <h1>Tote &amp; Table</h1>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <h2>Choose a new password</h2>
        <label>New password<input type="password" name="new-password" autoComplete="new-password" placeholder="6+ characters" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <label>Type it again<input type="password" name="confirm-password" autoComplete="new-password" minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></label>
        <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save and continue"}</button>
        {msg && <p className="note" role="status">{msg}</p>}
      </form>
    </div>
  );
}
