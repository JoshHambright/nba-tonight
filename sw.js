// Service worker: makes TONIGHT installable and usable offline.
// - App files: network first (so pushes show up right away), cached copy when offline.
// - ESPN scoreboards: network first, last saved slate when offline.
// - Team logos and fonts: cache first (they rarely change).
const VERSION = "tonight-v2";
const SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./skins.css",
  "./app.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/favicon-32.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(req, { ignoreSearch = false } = {}) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate") {
    // ?league= / ?skin= links still open offline
    e.respondWith(networkFirst(req, { ignoreSearch: true }).catch(() => caches.match("./index.html")));
  } else if (url.origin === location.origin) {
    // cache-busted ?v= asset URLs fall back to any cached version offline
    e.respondWith(networkFirst(req, { ignoreSearch: true }));
  } else if (url.hostname === "site.api.espn.com") {
    e.respondWith(networkFirst(req));
  } else if (/espncdn\.com$|fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(cacheFirst(req));
  }
});
