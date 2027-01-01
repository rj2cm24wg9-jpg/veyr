// Keeps what the game has already loaded so it opens with no connection. Single-player saves live on
// the device already; this only covers the files. Shared worlds still need the network.
// The name stays the same between releases: a new name would drop the kept page before a new one is saved.
const CACHE = "veyrmarch-v1";
// Populated at build time by vite.config.ts with built JS/CSS/font chunks for background offline caching.
const PRECACHE = [];
// The folder the game is served from. vite.config.ts writes another one in when the game is built for a sub-folder.
const ROOT = "/";

// The land being loaded comes first: what is only fetched for later waits until nothing has been asked for
// for QUIET ms, then comes one file at a time with a pause between.
const QUIET = 3000, GAP = 200;
let busy = 0, line = Promise.resolve();
const rest = (ms) => new Promise((done) => setTimeout(done, ms));
const later = (job) =>
  (line = line.then(async () => {
    let ms = GAP;
    do await rest(ms);
    while ((ms = busy + QUIET - Date.now()) > 0);
    await job();
  }).catch(() => {}));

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
  if (e.data?.type !== "PRECACHE") return;
  // just after a release a newer worker may still be waiting for this one to finish: the build to keep is on its list
  const next = !e.data.handed && (self.registration?.installing ?? self.registration?.waiting);
  if (next) return next.postMessage({ type: "PRECACHE", handed: true });
  if (!PRECACHE.length) return;
  busy = Date.now();
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      for (const url of [ROOT, ...PRECACHE]) {
        if (await c.match(url, { ignoreVary: true })) continue;
        // offline or transient failure: chunk will be cached on next online visit
        await later(async () => put(url, await fetch(url)));
      }
    }),
  );
});

// The cache only helps. Damaged (a forced close) or full, it must never cost a file the host is serving.
const kept = (req) => caches.match(req, { ignoreVary: true }).catch(() => undefined);
const put = async (req, res) => {
  if (res && res.ok && res.status === 200) await (await caches.open(CACHE)).put(req, res);
};
const keep = async (req, res) => {
  if (res && res.ok && res.status === 200) put(req, res.clone()).catch(() => {});
  return res;
};

/** What the host says this version of a file is, or "" if it does not say. */
const mark = ({ headers: h }) => h.get("etag")?.replace(/^W\//, "") || (h.has("last-modified") && h.has("content-length") ? `${h.get("last-modified")} ${h.get("content-length")}` : "");
const looked = new Set();
/** Look once, for each life of the worker, whether the host has a newer file than the kept one; only a newer one is read and written. */
const renew = (req, was) => {
  if (looked.has(req.url)) return;
  looked.add(req.url);
  return later(async () => {
    const res = await fetch(req);
    if (was && mark(res) === was) await res.body?.cancel();
    else await put(req, res);
  });
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (!own) return;
  busy = Date.now();
  // the page itself: newest when online, the last one seen when not
  if (own && req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        // the component sheet (`?ui=`) never loads the game's files, so it must not become the kept page
        .then((res) => (url.searchParams.has("ui") ? res : keep(ROOT, res)))
        .catch(async () => (await kept(ROOT)) ?? Response.error()),
    );
    return;
  }
  // built files carry their version in their name and never change: serve the kept copy first
  if (own && url.pathname.startsWith(`${ROOT}assets/`)) {
    e.respondWith(kept(req).then((hit) => hit ?? fetch(req).then((res) => keep(req, res))));
    return;
  }
  // art, models and textures keep their names between releases: show the kept copy now, look for a newer one for next time
  if (own && ["art", "models", "textures"].some((folder) => url.pathname.startsWith(`${ROOT}${folder}/`))) {
    e.respondWith(
      kept(req).then((hit) => {
        if (!hit) return fetch(req).then((res) => keep(req, res));
        e.waitUntil(renew(req, mark(hit)));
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
