import { useEffect, useRef } from "react";

// Cloudflare Turnstile site key. It is public (it only identifies the site), so it lives in the
// code. Leave it empty until CAPTCHA protection is switched on in Supabase: with no key the
// widget is not shown and sign-in works as before. Turn it on in this order so no one is locked
// out: 1) put the site key here and deploy, 2) then enable CAPTCHA in Supabase with the secret key.
export const TURNSTILE_SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";
export const captchaOn = TURNSTILE_SITE_KEY !== "";

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global { interface Window { turnstile?: Turnstile } }

let loading: Promise<Turnstile> | null = null;
function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("CAPTCHA did not load")));
    s.onerror = () => { loading = null; reject(new Error("CAPTCHA did not load")); };
    document.head.appendChild(s);
  });
  return loading;
}

// A Turnstile check. Most people never see a puzzle: it usually passes on its own in a second.
// Each token works once, so the parent remounts this (change its `key`) after every attempt.
export default function Captcha({ onToken }: { onToken: (token: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;

  useEffect(() => {
    if (!captchaOn) return;
    let id: string | null = null;
    let gone = false;
    loadTurnstile().then((t) => {
      if (gone || !box.current) return;
      id = t.render(box.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "light",
        size: "flexible",
        callback: (token: string) => cb.current(token),
        "expired-callback": () => cb.current(null),
        "error-callback": () => cb.current(null),
      });
    }).catch(() => cb.current(null));
    return () => {
      gone = true;
      cb.current(null);
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, []);

  if (!captchaOn) return null;
  return <div ref={box} className="captcha" />;
}
