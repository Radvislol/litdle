/* Litdle offline support. Pages, scripts and styles come from the network when it answers within a
   few seconds (so updates arrive at once) and from the cache otherwise; portraits come from the cache
   first. After installing, every portrait is cached in the background, so all five puzzles work offline. */
const CACHE = "litdle-v2";
const SHELL = ["./", "index.html", "css/style.css", "js/game.js", "js/data.js", "js/schedule.js", "js/prefs.js",
  "manifest.webmanifest", "img/icon-192.png", "img/icon-512.png", "img/apple-touch-icon.png"];
const FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];
// the stylesheet loads before this worker controls the first visit, so fetch it once more here
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@100..125,400..800&display=swap";
const NETWORK_WAIT = 4000; // ms before falling back to the cached copy

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(async c => {
    await c.addAll(SHELL);
    try { await c.add(new Request(FONT_CSS, { mode: "no-cors" })); } catch { /* fonts are optional */ }
  }).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
  e.waitUntil(cachePortraits()); // no hurry: runs after the page is usable
});

// Every portrait named in data.js that isn't cached yet, a few at a time.
async function cachePortraits() {
  try {
    const cache = await caches.open(CACHE);
    const res = await cache.match("js/data.js") || await fetch("js/data.js");
    const files = [...new Set((await res.text()).match(/img\/Q\d+\.jpg/g) || [])];
    for (let i = 0; i < files.length; i += 6) {
      await Promise.all(files.slice(i, i + 6).map(async f => {
        if (!(await cache.match(f))) {
          const r = await fetch(f).catch(() => null);
          if (r && r.ok) await cache.put(f, r);
        }
      }));
    }
  } catch { /* offline or storage full: portraits get cached as they're seen instead */ }
}

self.addEventListener("message", e => { if (e.data === "cache-portraits") e.waitUntil(cachePortraits()); });

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(cacheFirst(req)); return; }
  if (url.origin !== location.origin) return;
  if (/\/img\/[^/]+\.(jpg|png)$/.test(url.pathname)) { e.respondWith(cacheFirst(req)); return; }
  e.respondWith(networkFirst(req));
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone());
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then(res => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  });
  net.catch(() => {}); // a failure is handled below; don't report it twice
  const cached = () => cache.match(req, { ignoreSearch: true })
    .then(hit => hit || (req.mode === "navigate" ? cache.match("index.html") : undefined));
  // whichever comes first: the network, or the cache once the network has kept us waiting too long
  const timeout = new Promise(resolve => setTimeout(resolve, NETWORK_WAIT)).then(cached);
  try {
    const res = await Promise.race([net, timeout.then(hit => hit || net)]);
    return res || await net;
  } catch {
    const hit = await cached();
    if (hit) return hit;
    throw new Error("offline and not cached");
  }
}
