import { useEffect, useState } from "react";
import type { Ctx } from "../App";
import { supabase, errMsg } from "../supabase";
import type { Profile } from "../social";
import { PageHead } from "./Figure";
import { ProfileForm } from "./Community";
import CookingSettings from "./CookingSettings";
import AlertSettings from "./AlertSettings";
import Captcha, { captchaOn } from "./Captcha";
import type { AccountSection } from "./ProfileMenu";
import Insights from "./Insights";
import { statsOn, setStatsOn } from "../analytics";

const SECTIONS: { id: AccountSection; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "cooking", label: "Cooking and diet" },
  { id: "alerts", label: "Alerts" },
  { id: "account", label: "Account" },
];

/** One page for everything about you, opened from the avatar next to the bell. */
export default function Account({ ctx, section, setSection, onSaved, onSetup, onPublic, admin = false }: {
  ctx: Ctx; section: AccountSection; setSection: (s: AccountSection) => void; admin?: boolean;
  onSaved: () => void; onSetup: () => void; onPublic: (handle: string) => void;
}) {
  const [me, setMe] = useState<Profile | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: u }) => {
      const { data } = await supabase.from("profiles").select("*").eq("user_id", u.user?.id ?? "").maybeSingle();
      setMe((data as Profile | null) ?? null);
    });
  }, []);

  return (
    <section>
      <PageHead title="Your profile" lede="How others see you, what you cook and eat, your alerts and sign-in details, all in one place" figure="table" tint="sun" />
      <div className="seg" role="tablist" aria-label="Your profile">
        {[...SECTIONS, ...(admin ? [{ id: "insights" as const, label: "Insights" }] : [])].map((s) => (
          <button type="button" key={s.id} role="tab" aria-selected={section === s.id} className={section === s.id ? "on" : ""} onClick={() => setSection(s.id)}>{s.label}</button>
        ))}
      </div>

      {section === "profile" && (
        <div className="panel">
          <div className="panel-head">
            <h2>{me ? "Community profile" : "Set up your community profile"}</h2>
            {me && <button type="button" className="sm ghost" onClick={() => onPublic(me.handle)}>See it as others do</button>}
          </div>
          <p className="hint">{me
            ? "This is what people see in Community. Private profiles only show to followers you approve."
            : "Pick a handle so people can find you. Your profile starts private: only people you approve see your posts."}</p>
          {me === undefined ? <p className="muted">Loading…</p> : (
            <ProfileForm key={me?.handle ?? "new"} ctx={ctx} initial={me} onSaved={(p) => { setMe(p); onSaved(); }} />
          )}
        </div>
      )}

      {section === "cooking" && (
        <div className="two-col">
          <CookingSettings ctx={ctx} onSetup={onSetup} />
          <div className="panel">
            <h2>Others at your table</h2>
            <p className="muted small">Kids or anyone else who eats with you but has no account are set up under Household, so everyone in your home sees them.</p>
            <button type="button" className="sm" onClick={() => ctx.go("home")}>Go to Household</button>
          </div>
        </div>
      )}

      {section === "alerts" && <AlertSettings ctx={ctx} />}

      {section === "account" && <AccountSettings ctx={ctx} onSetup={onSetup} />}

      {section === "insights" && admin && <Insights />}
    </section>
  );
}

function AccountSettings({ ctx, onSetup }: { ctx: Ctx; onSetup: () => void }) {
  const [email, setEmail] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState<"email" | "pw" | null>(null);
  // Checking the current password is a sign-in, so it needs a CAPTCHA token when that is on.
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);

  useEffect(() => { supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null)); }, []);

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    const next = newEmail.trim();
    if (!next || next === email) return ctx.toast("Please type a new email address");
    setBusy("email");
    const { error } = await supabase.auth.updateUser({ email: next }, { emailRedirectTo: window.location.origin + window.location.pathname });
    setBusy(null);
    if (error) return ctx.toast(errMsg(error));
    setNewEmail("");
    ctx.toast("Check your inbox: your email changes once you open the confirmation link");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return ctx.toast("The two new passwords don't match");
    if (pw.length < 6) return ctx.toast("Please use at least 6 characters");
    if (!email) return;
    setBusy("pw");
    // Check the current password first, so someone at an unlocked phone can't lock you out.
    if (captchaOn && !captcha) { setBusy(null); return ctx.toast("One moment: wait for the bot check to show a tick"); }
    const check = await supabase.auth.signInWithPassword({ email, password: current, options: { captchaToken: captcha ?? undefined } });
    setCaptchaKey((k) => k + 1);
    if (check.error) { setBusy(null); return ctx.toast(/captcha/i.test(check.error.message) ? "The bot check didn’t go through. Please try again" : "That current password is not right"); }
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(null);
    if (error) return ctx.toast(errMsg(error));
    setCurrent(""); setPw(""); setPw2("");
    ctx.toast("Password changed");
  }

  return (
    <div className="two-col">
      <div className="panel">
        <h2>Sign-in</h2>
        <p className="muted small">Signed in as <b>{email ?? "…"}</b></p>
        <form className="col gap account-form" onSubmit={changeEmail}>
          <label className="field">New email<input type="email" autoComplete="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="you@example.com" required /></label>
          <button type="submit" className="sm" disabled={busy === "email"}>{busy === "email" ? "Sending…" : "Change email"}</button>
        </form>
        <hr />
        <form className="col gap account-form" onSubmit={changePassword}>
          <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
          <label className="field">Current password<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></label>
          <label className="field">New password<input type="password" autoComplete="new-password" minLength={6} placeholder="6+ characters" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
          <label className="field">Type it again<input type="password" autoComplete="new-password" minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} required /></label>
          <Captcha key={captchaKey} onToken={setCaptcha} />
          <button type="submit" className="sm" disabled={busy === "pw"}>{busy === "pw" ? "Saving…" : "Change password"}</button>
        </form>
      </div>
      <div className="panel">
        <h2>Getting started</h2>
        <p className="muted small">Go through the first-run questions again, or take the short tour of each tab.</p>
        <div className="row gap wrap">
          <button type="button" className="sm" onClick={ctx.startTour}>Take the tour</button>
          <button type="button" className="sm ghost" onClick={onSetup}>Run setup again</button>
        </div>
        <hr />
        <UsageStats />
        <hr />
        <button type="button" className="ghost" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </div>
  );
}

/** Usage stats and error reports are on unless someone turns them off (kept on this device). */
function UsageStats() {
  const [on, setOn] = useState(statsOn);
  return (
    <div className="col gap">
      <h3>Help improve Tote &amp; Table</h3>
      <label className="check-row plain">
        <input type="checkbox" checked={on} onChange={(e) => { setStatsOn(e.target.checked); setOn(e.target.checked); }} />
        Send usage stats and error reports
      </label>
      <p className="muted small">Which screens you open and any errors you hit, so we can see where the app gets in the way. Never what you type, your pantry or your list, and nothing goes to other companies. This setting is for this device.</p>
    </div>
  );
}
