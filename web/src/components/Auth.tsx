import { useEffect, useState } from "react";
import Captcha, { captchaOn } from "./Captcha";
import { supabase, errMsg } from "../supabase";
import { track } from "../analytics";
import Illustration from "./Illustrations";

// Where links in sign-up, confirm and reset emails send people back to: this app, keeping
// ?invite=… so someone who signs up from an event invite lands back on it, but without any #hash.
const here = () => window.location.origin + window.location.pathname + window.location.search;

// The last email that signed in on this device. If there is one, the screen opens on Sign in
// with it filled in, rather than on Create an account.
const LAST_EMAIL_KEY = "tote.lastEmail";
export const rememberSignIn = (email: string) => { try { localStorage.setItem(LAST_EMAIL_KEY, email); } catch { /* private mode */ } };
const lastEmail = () => { try { return localStorage.getItem(LAST_EMAIL_KEY) ?? ""; } catch { return ""; } };

// A short label for why sign-in or sign-up failed (never the email or message text itself).
function reasonOf(m: string) {
  return /already registered|already exists/i.test(m) ? "exists" : /invalid login/i.test(m) ? "wrong_password"
    : /not confirmed/i.test(m) ? "unconfirmed" : /captcha/i.test(m) ? "captcha" : /rate limit|too many/i.test(m) ? "rate_limit"
    : /email/i.test(m) ? "bad_email" : /password/i.test(m) ? "weak_password" : "other";
}

// saving: the title of a public recipe or event page someone pressed "Save to Tote and Table" on.
export default function Auth({ invite, saving, onBack }: { invite?: string | null; saving?: string | null; onBack?: () => void } = {}) {
  const [email, setEmail] = useState(lastEmail);
  const [password, setPassword] = useState("");
  // Sign in is the default. Only someone arriving from an event invite who has never signed in
  // on this device starts on Create an account, since they're most likely new.
  // "check" = signed up (or tried to sign in) but the email isn't confirmed yet.
  const [mode, setMode] = useState<"in" | "up" | "forgot" | "check">(() => ((invite || saving) && !lastEmail() ? "up" : "in"));
  // An expired or already-used email link comes back with the reason in the URL hash.
  const [msg, setMsg] = useState<string | null>(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    if (!h.get("error")) return null;
    history.replaceState(null, "", window.location.pathname);
    return h.get("error_code") === "otp_expired"
      ? "That email link has expired or was already used. Sign in, or ask for a new link below."
      : h.get("error_description") ?? "That link didn’t work. Please try again.";
  });
  const [busy, setBusy] = useState(false);
  // CAPTCHA: each token works once, so the widget is remounted (new key) after every attempt.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const freshCaptcha = () => setCaptchaKey((k) => k + 1);
  // Resend cooldown, in seconds. Supabase also limits how often one address can get mail.
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const go = (m: typeof mode) => { setMode(m); setMsg(null); };
  // Sign-up funnel: which screen of the sign-in page people reach.
  useEffect(() => {
    track(mode === "in" ? "auth_viewed" : mode === "up" ? "signup_viewed" : mode === "forgot" ? "reset_viewed" : "signup_check_email", { invite: !!invite, public_page: !!saving });
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const captchaToken = captchaOn ? captcha ?? undefined : undefined;
  const needCaptcha = () => {
    if (captchaOn && !captcha) { setMsg("One moment: we’re checking you’re not a bot. Try again when the check below shows a tick."); return true; }
    return false;
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (needCaptcha()) return;
    setBusy(true); setMsg(null);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here(), captchaToken });
        if (error) throw error;
        setMsg("If there’s an account for that email, a reset link is on its way. Open it on this device to choose a new password.");
      } else if (mode === "up") {
        track("signup_submitted");
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: here(), captchaToken },
        });
        if (error) throw error;
        // With email confirmation on, Supabase doesn't say "already registered" for an email that
        // already has a confirmed account (so strangers can't probe for accounts). It returns a
        // stand-in user with no identities and sends no email. Treat that as "you have an account".
        if (data.user && !data.session && data.user.identities?.length === 0) {
          setMode("in");
          setMsg("You already have an account with that email, so there’s nothing to confirm. Press Sign in, or use “Forgot your password?” if you don’t remember it.");
          return;
        }
        // A new account has no session yet: it works once the link in the email is opened.
        if (!data.session) { setMode("check"); setPassword(""); setWait(60); }
      } else if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } });
        if (error) throw error;
        track("signin_done");
      }
    } catch (err) {
      const m = errMsg(err);
      track(mode === "up" ? "signup_failed" : mode === "in" ? "signin_failed" : "reset_failed", { reason: reasonOf(m) });
      if (/already registered|already exists/i.test(m)) { setMode("in"); setMsg("You already have an account with that email. Sign in, or use “Forgot your password?” to reset it."); }
      else if (/invalid login credentials/i.test(m)) setMsg("That email and password don’t match. Try again, or use “Forgot your password?” below.");
      else if (/email not confirmed/i.test(m)) { setMode("check"); setMsg("You need to confirm your email before you can sign in. Open the link we sent, or send a new one."); }
      else if (/captcha/i.test(m)) setMsg("We couldn’t check that you’re not a bot. Please wait for the check below and try again.");
      else if (/rate limit|too many/i.test(m)) setMsg("Too many tries for now. Please wait a few minutes and try again.");
      else if (/invalid.*email|email.*invalid/i.test(m)) setMsg("That doesn’t look like a working email address. Please check it and try again.");
      else setMsg(m);
    } finally { setBusy(false); freshCaptcha(); }
  }

  async function resend() {
    if (needCaptcha()) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: here(), captchaToken } });
    setBusy(false); freshCaptcha();
    if (error) return setMsg(/rate limit|security purposes/i.test(error.message)
      ? "We just sent one. Please wait a minute before asking for another."
      : errMsg(error));
    setWait(60);
    setMsg("Sent. It can take a minute or two to arrive, and it may land in spam or promotions.");
  }

  return (
    <div className="auth">
      <div className="auth-hero">
        <Illustration name="market" className="auth-ill" />
        <h1>Tote &amp; Table</h1>
        <p>Build your market list, track what’s in your pantry, and see which recipes you can cook as you shop. Learn how to keep food fresh and plan meals for the whole family, from adults to infants.</p>
      </div>
      {mode === "check" ? (
        <div className="auth-card">
          <h2>Check your inbox</h2>
          <p>We sent a link to <b>{email}</b>. Open it to confirm your email, and you’re in. You’ll need to do this before you can sign in.</p>
          <p className="hint">Nothing there? Look in spam or promotions, or send it again.</p>
          <Captcha key={captchaKey} onToken={setCaptcha} />
          <button type="button" className="primary" disabled={busy || wait > 0} onClick={resend}>
            {busy ? "Sending…" : wait > 0 ? `Send again in ${wait}s` : "Send the link again"}
          </button>
          <button type="button" className="link" onClick={() => { go("up"); setEmail(""); }}>Wrong email? Start over</button>
          <button type="button" className="ghost" onClick={() => go("in")}>I’ve confirmed it. Sign in</button>
          {msg && <p className="note" role="status">{msg}</p>}
        </div>
      ) : (
      <form className="auth-card" onSubmit={submit}>
        {saving && <p className="note invite-note">Create a free account (or sign in) to save <b>{saving}</b> to Tote and Table. {onBack && <button type="button" className="link" onClick={onBack}>Back to the page</button>}</p>}
        {invite && <p className="note invite-note">Join to add <b>{invite}</b> to your events. Your answer and dishes come with you. {onBack && <button type="button" className="link" onClick={onBack}>Back to the invite</button>}</p>}
        <h2>{mode === "up" ? "Create your kitchen" : mode === "in" ? "Welcome back" : "Reset your password"}</h2>
        {mode === "forgot" && <p className="hint">Enter the email you signed up with and we’ll send you a link to choose a new password.</p>}
        <label>Email<input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {mode !== "forgot" && (
          <label>Password<input type="password" name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder="6+ characters" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        )}
        {mode === "up" && <p className="hint">We’ll email you a link to confirm your address before you start.</p>}
        {/* Above the button, so it's on screen on a phone without scrolling. */}
        {msg && <p className="note" role="status">{msg}</p>}
        <Captcha key={captchaKey} onToken={setCaptcha} />
        <button type="submit" className="primary" disabled={busy}>{mode === "up" ? "Sign up" : mode === "in" ? "Sign in" : "Send reset link"}</button>
        {mode === "in" && <button type="button" className="link" onClick={() => go("forgot")}>Forgot your password?</button>}
        <button type="button" className="ghost" onClick={() => go(mode === "up" ? "in" : mode === "in" ? "up" : "in")}>
          {mode === "up" ? "Have an account? Sign in" : mode === "in" ? "New here? Create an account" : "Back to sign in"}
        </button>
      </form>
      )}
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
