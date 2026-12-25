// Storage refused and downloads cut short: what the player is told, and what "Try again" does.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test, { mock } from "node:test";
import { download, isKept, type Listed, type OfflineEnv } from "./offline.ts";

const hash = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const PATHS = Array.from({ length: 12 }, (_, i) => `/models/m${String(i).padStart(2, "0")}.glb`);
const list: Listed = Object.fromEntries(PATHS.map((p) => [p, [p.length, hash(p)]]));

/** A device whose network and storage can each give out part way. */
function device() {
  const store = new Map<string, Response>();
  const fetched: string[] = [];
  const limit = { network: Infinity, storage: Infinity };
  const e: OfflineEnv = {
    running: "b1",
    opus: true,
    room: async () => null,
    digest: async (d) => hash(new Uint8Array(d)),
    get: async (url) => {
      if (url === "/version.json") return new Response(JSON.stringify({ build: "b1", offline: list }));
      if (url === "/") return new Response('<meta name="veyr-build" content="b1" />');
      if (fetched.length >= limit.network) throw new TypeError("offline");
      fetched.push(url);
      return new Response(url);
    },
    cache: {
      match: (async (p: string) => store.get(p)?.clone()) as OfflineEnv["cache"]["match"],
      put: (async (p: string, r: Response) => {
        if (store.size >= limit.storage) throw new DOMException("full", "QuotaExceededError");
        store.set(p, r);
      }) as OfflineEnv["cache"]["put"],
      keys: (async () => [...store.keys()].map((p) => new Request(`https://game.test${p}`))) as OfflineEnv["cache"]["keys"],
    },
  };
  const run = (stop = new AbortController(), progress: (done: number) => void = () => {}) => download(e, progress, stop.signal);
  return { e, store, fetched, limit, run };
}

/** After a cut-short run: not called ready, and the next run fetches only what is not held. */
async function resumes(d: ReturnType<typeof device>) {
  assert.equal(await isKept(d.e), null, "a part is never called ready");
  const held = new Set(d.store.keys());
  d.limit.network = d.limit.storage = Infinity;
  d.fetched.length = 0;
  assert.equal((await d.run()).ok, true);
  assert.deepEqual([...d.fetched].sort(), PATHS.filter((p) => !held.has(p)));
  assert.ok(await isKept(d.e));
}

test("the connection drops part way: said to be the network, and Try again carries on", async () => {
  const d = device();
  d.limit.network = 4;
  const r = await d.run();
  assert.equal(!r.ok && r.why, "network");
  assert.equal(d.store.size, 4);
  await resumes(d);
});

test("storage fills part way: said to be room, and Try again carries on once there is some", async () => {
  const d = device();
  d.limit.storage = 5;
  const r = await d.run();
  assert.equal(!r.ok && r.why, "space");
  const again = await d.run();
  assert.equal(!again.ok && again.why, "space", "still full: says so again, keeps what it has");
  assert.equal(d.store.size, 5);
  await resumes(d);
});

test("stopped, or the game closed, part way: the next run carries on", async () => {
  const d = device();
  const stop = new AbortController();
  const r = await d.run(stop, (done) => done > 40 && stop.abort());
  assert.equal(!r.ok && r.why, "stopped");
  assert.ok(d.store.size > 0 && d.store.size < PATHS.length);
  await resumes(d);
});

test("storage cleared by the console afterwards: not ready, and the lost file alone is fetched", async () => {
  const d = device();
  await d.run();
  d.store.delete(PATHS[3]);
  await resumes(d);
});

test("the panel says so when the browser refuses storage, and Try again still works", async () => {
  const d = device();
  let cache: "refused" | "open" = "refused";
  let worker: Promise<unknown> = new Promise(() => {}); // never registers
  const kept = new Map<string, string>();
  const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  put("window", { caches: true });
  put("caches", { open: async () => (cache === "refused" ? Promise.reject(new DOMException("denied", "SecurityError")) : d.e.cache) });
  let installing: object | undefined;
  put("navigator", { serviceWorker: { get ready() { return worker; }, getRegistration: async () => installing }, storage: {} });
  put("document", { querySelector: () => ({ content: "b1" }) });
  put("localStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
  put("Audio", class { canPlayType() { return "probably"; } });
  put("fetch", (url: string, init: RequestInit) => d.e.get(url, init));
  const { beginOffline, startDownload, offlineState, stopDownload, WORKER_WAIT_MS } = await import("./offlineStore.ts");
  const why = () => {
    const s = offlineState();
    return s.phase === "failed" ? s.why : s.phase;
  };
  const soon = () => new Promise((done) => setImmediate(done));

  await beginOffline();
  assert.equal(why(), "storage", "the cache cannot be opened");

  cache = "open";
  const fresh = await import("./offlineStore.ts" + "?fresh");
  await fresh.beginOffline();
  assert.equal(fresh.offlineState().phase, "idle", "offered, never started unasked");
  assert.equal(d.fetched.length, 0);
  mock.timers.enable({ apis: ["setTimeout"] });
  let run = startDownload();
  await soon();
  assert.equal(why(), "running");
  installing = {};
  mock.timers.tick(WORKER_WAIT_MS);
  await soon();
  assert.equal(why(), "running", "a worker still installing is waited for");
  installing = undefined;
  mock.timers.tick(WORKER_WAIT_MS);
  await run;
  assert.equal(why(), "storage", "the offline worker never arrives");

  run = startDownload();
  await soon();
  stopDownload();
  await run;
  assert.equal(why(), "stopped", "Stop works while it waits");
  mock.timers.reset();

  worker = Promise.resolve();
  await startDownload();
  assert.equal(why(), "ready");
});
