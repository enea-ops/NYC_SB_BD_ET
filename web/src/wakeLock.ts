import { useEffect } from "react";

type Lock = { release: () => Promise<void> };
type WakeNav = Navigator & { wakeLock: { request: (t: "screen") => Promise<Lock> } };

// Keeps the screen from dimming while `on` is true (walking the store, cooking).
// The browser drops the lock when the tab is hidden, so it is taken again on return.
// Browsers without the Screen Wake Lock API just carry on as before.
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: Lock | null = null;
    const nav = navigator as WakeNav;
    const grab = () => { if (document.visibilityState === "visible") nav.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    grab();
    document.addEventListener("visibilitychange", grab);
    return () => { document.removeEventListener("visibilitychange", grab); lock?.release().catch(() => {}); };
  }, [on]);
}

export const wakeLockSupported = () => typeof navigator !== "undefined" && "wakeLock" in navigator;
