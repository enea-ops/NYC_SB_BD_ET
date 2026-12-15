// Registers the offline service worker for the installed (Add to Home Screen) app.
// Skipped in dev and wherever service workers aren't available (for example a
// future Capacitor build, which bundles the files itself).
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  if (!/^https?:$/.test(location.protocol)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {});
  });
}
