// Tote & Table service worker: keeps the app shell available offline.
// It never caches Supabase or any other cross-origin API call, so household
// data always comes fresh from the network and is never shown stale.
const VERSION = "v1";
const SHELL = `tote-shell-${VERSION}`;
const ASSETS = `tote-assets-${VERSION}`;
const FONTS = `tote-fonts-${VERSION}`;
const KEEP = [SHELL, ASSETS, FONTS];
const SCOPE = new URL(self.registration.scope);
const INDEX = new URL("./index.html", SCOPE).href;
const PRECACHE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/apple-touch-icon.png"]
  .map((p) => new URL(p, SCOPE).href);
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
const MAX_ASSETS = 80;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    await (await caches.open(SHELL)).addAll(PRECACHE);
    // Also fetch the hashed JS and CSS the current page uses, so the very first launch works offline.
    try {
      const html = await (await caches.match(INDEX)).text();
      const files = [...html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)].map((m) => new URL(m[1], INDEX).href);
      await (await caches.open(ASSETS)).addAll(files);
    } catch { /* cached on first use instead */ }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (!KEEP.includes(key)) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Pages: network first so a new deploy shows up, cached shell when offline.
  if (req.mode === "navigate" && url.origin === SCOPE.origin) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(SHELL)).put(INDEX, res.clone());
        return res;
      } catch {
        return (await caches.match(INDEX)) || (await caches.match(new URL("./", SCOPE).href)) || Response.error();
      }
    })());
    return;
  }

  // Google Fonts: serve cached, refresh in the background.
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req, FONTS));
    return;
  }

  // Everything else cross-origin (Supabase REST, Auth, Realtime, Storage, Edge Functions) goes straight to the network.
  if (url.origin !== SCOPE.origin || !url.href.startsWith(SCOPE.href)) return;

  // Hashed build files never change, so cache first.
  if (url.pathname.includes("/assets/")) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        const cache = await caches.open(ASSETS);
        await cache.put(req, res.clone());
        trim(cache);
      }
      return res;
    })());
    return;
  }

  // Icons, manifest and other static files.
  event.respondWith(staleWhileRevalidate(req, SHELL));
});

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  }).catch(() => hit || Response.error());
  return hit || fresh;
}

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ASSETS))) await cache.delete(k);
}
