// Offline support.
// - Page + data (HTML, data/*.json): network first, so a new programme/truck schedule shows up
//   as soon as you're online; falls back to the saved copy when offline.
// - Everything else (JS, CSS, icons, Leaflet): served from cache, refreshed in the background.
// Bump VERSION when changing the list below to drop old caches.
const VERSION = "v2";
const CACHE = `xmas-villages-${VERSION}`;
const PRECACHE = [
  "./",
  "index.html",
  "picnic.html",
  "common.js",
  "picnic.js",
  "style.css",
  "manifest.webmanifest",
  "data/villages.json",
  "data/truck.json",
  "data/cyprus.json",
  "data/roads.json",
  "data/picnic.json",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/apple-touch-icon.png",
  "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("xmas-villages-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isFresh = req => req.mode === "navigate" || /\/data\/[^/]+\.json$/.test(new URL(req.url).pathname);

// Pages are cached under their own address (without ?query), so picnic.html offline isn't the home page.
const pageKey = req => {
  const u = new URL(req.url);
  return /\/(index\.html)?$/.test(u.pathname) ? "./" : u.origin + u.pathname;
};

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const key = req.mode === "navigate" ? pageKey(req) : req;
  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    return (await cache.match(key, { ignoreSearch: true })) || (await cache.match("./")) || Response.error();
  }
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req, { ignoreSearch: true });
  const update = fetch(req).then(res => {
    if (res.ok || res.type === "opaque") cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  if (cached) { event.waitUntil(update); return cached; }
  return (await update) || Response.error();
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // only our own files and the Leaflet script; map tiles etc. pass through untouched
  if (url.origin !== location.origin && !url.href.startsWith("https://cdnjs.cloudflare.com/ajax/libs/leaflet/")) return;
  e.respondWith(isFresh(req) ? networkFirst(req) : staleWhileRevalidate(req, e));
});
