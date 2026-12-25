// Keeps what the game has already loaded so it opens with no connection. Single-player saves live on
// the device already; this only covers the files. Shared worlds still need the network.
// The name stays the same between releases: a new name would drop the kept page before a new one is saved.
const CACHE = "veyrmarch-v1";
// Populated at build time by vite.config.ts with built JS/CSS/font chunks for background offline caching.
const PRECACHE = [];

// Art, sound, models and textures keep their names between releases. /version.json (scripts/release-manifest.mjs) says
// what each one holds now, so a kept copy that a new release changed is dropped before it can be shown.
const RELEASE = "/version.json";
// The list last checked against, under a name no page asks for: an older worker keeps a plain /version.json without checking.
const SEEN = "/release-seen";
const KEPT = /^\/(art|audio|models|textures)\//;
let checking = Promise.resolve();

const digest = async (res) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", await res.arrayBuffer()))]
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

const release = async () => {
  const res = await fetch(RELEASE, { cache: "no-store" });
  if (!res.ok) return;
  const next = await res.clone().json();
  if (!next?.build || !next.files || !next.chunks) return;
  const c = await caches.open(CACHE);
  const last = await (await c.match(SEEN))?.json();
  if (last?.build === next.build) return;
  for (const req of await c.keys()) {
    const path = new URL(req.url).pathname;
    if (KEPT.test(path)) {
      if (last && last.files[path] === next.files[path]) continue;
      // no earlier list, or a changed file: the kept copy stays only if it is what the host now has
      if (next.files[path] && (await digest(await c.match(req, { ignoreVary: true }))) === next.files[path]) continue;
      await c.delete(req);
    } else if (last && path.startsWith("/assets/") && !next.chunks.includes(path) && !last.chunks.includes(path)) {
      // built files two releases old; the previous release's stay for a tab still running it
      await c.delete(req);
    }
  }
  // last, so a check cut short is done again
  await c.put(SEEN, res);
};
// offline, or a host without the list: the kept copies are used as they are
const sync = () => (checking = release().catch(() => {}));
// a slow check must not hold the game's files back for long
const checked = () => Promise.race([checking, new Promise((done) => setTimeout(done, 5000))]);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      // fonts used to come from another host; those copies are no longer read
      .then(() => caches.open(CACHE))
      .then((c) => c.keys().then((reqs) => Promise.all(reqs.filter((r) => new URL(r.url).origin !== self.location.origin).map((r) => c.delete(r)))))
      .then(() => self.clients.claim())
      .then(sync),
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

// Music plays through <audio>, which asks for a byte range: cut it from the kept copy, or music is silent offline.
const part = async (req) => {
  await checked();
  const hit = await caches.match(req.url, { ignoreVary: true });
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.get("range")) ?? [];
  if (!hit || from === undefined) return fetch(req);
  const all = await hit.arrayBuffer();
  const start = Number(from);
  const end = Math.min(to ? Number(to) : all.byteLength - 1, all.byteLength - 1);
  if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${all.byteLength}` } });
  return new Response(all.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": hit.headers.get("Content-Type") ?? "",
      "Content-Range": `bytes ${start}-${end}/${all.byteLength}`,
      "Content-Length": String(end - start + 1),
      "Accept-Ranges": "bytes",
    },
  });
};

const keep = async (req, res) => {
  if (res && res.ok && res.status === 200) (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  // the full download (src/update/offline.ts) checks and keeps its own files
  if (req.method !== "GET" || req.headers.has("x-veyr-download")) return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  if (!own || url.pathname === RELEASE) return;
  if (req.headers.has("range")) {
    if (url.pathname.startsWith("/audio/")) e.respondWith(part(req));
    return;
  }
  // the page itself: newest when online, the last one seen when not
  if (own && req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) e.waitUntil(sync());
          return res;
        })
        // the component sheet (`?ui=`) never loads the game's files, so it must not become the kept page
        .then((res) => (url.searchParams.has("ui") ? res : keep("/", res)))
        .catch(async () => (await caches.match("/", { ignoreVary: true })) ?? Response.error()),
    );
    return;
  }
  // built files carry their version in their name and never change: serve the kept copy first
  if (own && url.pathname.startsWith("/assets/")) {
    e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit ?? fetch(req).then((res) => keep(req, res))));
    return;
  }
  // art, sound, models and textures: show the kept copy now, fetch a newer one for next time
  if (own && KEPT.test(url.pathname)) {
    e.respondWith(
      checked().then(() => caches.match(req, { ignoreVary: true })).then((hit) => {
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
      .then(async (res) => (res.status >= 400 && (await caches.match(req, { ignoreVary: true }))) || keep(req, res))
      .catch(async () => (await caches.match(req, { ignoreVary: true })) ?? Response.error()),
  );
});
