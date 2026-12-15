import { useState } from "react";
import { supabase, errMsg } from "../supabase";
import Illustration from "./Illustrations";

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"in" | "up">("up");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: window.location.href },
        });
        if (error) throw error;
        if (!data.session) setMsg("Check your inbox to confirm your email, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) { setMsg(errMsg(err)); } finally { setBusy(false); }
  }

  async function guest() {
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInAnonymously();
    if (error) setMsg(`Guest mode is off for this project (${error.message}). Sign up with email instead.`);
    setBusy(false);
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <Illustration name="market" className="auth-ill" />
        <h1>Tote &amp; Table</h1>
        <p>Build your market list, track what’s in your pantry, and see which recipes you can cook as you shop. Use food before it expires and plan meals for the whole family, from adults to infants.</p>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <h2>{mode === "up" ? "Create your kitchen" : "Welcome back"}</h2>
        <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder="6+ characters" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button type="submit" className="primary" disabled={busy}>{mode === "up" ? "Sign up" : "Sign in"}</button>
        <button type="button" className="ghost" onClick={() => setMode(mode === "up" ? "in" : "up")}>
          {mode === "up" ? "Have an account? Sign in" : "New here? Create an account"}
        </button>
        <div className="divider">or</div>
        <button type="button" onClick={guest} disabled={busy}>Try it as a guest</button>
        {msg && <p className="note" role="status">{msg}</p>}
      </form>
    </div>
  );
}
