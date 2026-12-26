// Keeps what the game has already loaded so it opens with no connection. Single-player saves live on
// the device already; this only covers the files. Shared worlds still need the network.
// The name stays the same between releases: a new name would drop the kept page before a new one is saved.
const CACHE = "veyrmarch-v1";
// Populated at build time by vite.config.ts with built JS/CSS/font chunks for background offline caching.
const PRECACHE = [];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      // fonts used to come from another host; those copies are no longer read
      .then(() => caches.open(CACHE))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => new URL(r.url).origin !== self.location.origin).map((r) => c.delete(r)))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data?.type !== "PRECACHE" || !PRECACHE.length) return;
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      for (const url of ["/", ...PRECACHE]) {
        if (await c.match(url, { ignoreVary: true })) continue;
        try {
          const res = await fetch(url);
          if (res && res.ok && res.status === 200) await c.put(url, res);
        } catch {
          /* offline or transient failure: chunk will be cached on next online visit */
        }
      }
    }),
  );
});

// The cache only helps. Damaged (a forced close) or full, it must never cost a file the host is serving.
const kept = (req) => caches.match(req, { ignoreVary: true }).catch(() => undefined);
const keep = async (req, res) => {
  if (res && res.ok && res.status === 200) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
  }
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (!own) return;
  // the page itself: newest when online, the last one seen when not
  if (own && req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        // the component sheet (`?ui=`) never loads the game's files, so it must not become the kept page
        .then((res) => (url.searchParams.has("ui") ? res : keep("/", res)))
        .catch(async () => (await kept("/")) ?? Response.error()),
    );
    return;
  }
  // built files carry their version in their name and never change: serve the kept copy first
  if (own && url.pathname.startsWith("/assets/")) {
    e.respondWith(kept(req).then((hit) => hit ?? fetch(req).then((res) => keep(req, res))));
    return;
  }
  // art, models and textures keep their names between releases: show the kept copy now, fetch a newer one for next time
  if (own && /^\/(art|models|textures)\//.test(url.pathname)) {
    e.respondWith(
      kept(req).then((hit) => {
        const fresh = fetch(req).then((res) => keep(req, res));
        if (!hit) return fresh;
        e.waitUntil(fresh.catch(() => undefined));
        return hit;
      }),
    );
    return;
  }
  // everything else (icons, manifest, the texture decoder): network first, the kept copy if that fails or the host refuses
  e.respondWith(
    fetch(req)
      .then(async (res) => (res.status >= 400 && (await kept(req))) || keep(req, res))
      .catch(async () => (await kept(req)) ?? Response.error()),
  );
});
