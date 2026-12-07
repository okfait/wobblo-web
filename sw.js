// OFFLINE: keeps a copy of every game file this phone has loaded, so wobblo opens with no internet.
// Online it always asks the server first (so a new update shows up right away, never a stale mix of old + new files);
// if the network is slow (>2.5s) or gone it uses the saved copy. Bump CACHE only to wipe old copies.
const CACHE = "wobblo-v1";
const CORE = ["./", "index.html", "style.css", "manifest.json", "fonts/fonts.css", "fonts/montserrat-latin.woff2", "fonts/montserrat-latin-ext.woff2", "img/icon192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("wobblo-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// the page sends the list of files it loaded (sounds, pictures, scripts) so all of them get saved after the first visit
self.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || d.type !== "cache" || !Array.isArray(d.urls)) return;
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(d.urls.map(async (u) => {
    try { if (!(await c.match(u, { ignoreSearch: false }))) { const r = await fetch(u); if (r.ok) await c.put(u, r); } } catch (err) { /* offline, skip */ }
  }))));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const nav = req.mode === "navigate";
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(req).then((r) => {
      if (r.ok && r.type === "basic") c.put(nav ? "index.html" : req, r.clone()).catch(() => {});
      return r;
    });
    net.catch(() => {});
    const saved = () => c.match(nav ? "index.html" : req).then((m) => m || (nav ? c.match("./") : null));
    // network first, but don't make a bad connection wait forever when there's a saved copy
    const slow = new Promise((res) => setTimeout(res, 2500)).then(saved);
    try {
      const r = await Promise.race([net, slow.then((m) => m || net)]);
      return r || (await net);
    } catch (err) {
      const m = await saved();
      if (m) return m;
      throw err;
    }
  })());
});
