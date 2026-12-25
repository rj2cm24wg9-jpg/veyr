import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { download, isKept, wanted, type Listed, type OfflineEnv } from "./offline.ts";

const hash = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex").slice(0, 16);
const FILES: Record<string, string> = { "/assets/a.js": "code", "/models/m.glb": "model!", "/audio/x.opus": "opus", "/audio/x.m4a": "aac", "/assets/f-1.woff": "old font" };
const list: Listed = Object.fromEntries(Object.entries(FILES).map(([p, v]) => [p, [v.length, hash(v)]]));

function env(over: Partial<OfflineEnv> = {}, served: Record<string, string> = FILES) {
  const store = new Map<string, Response>();
  const asked: string[] = [];
  const down = new Set<string>();
  const e: OfflineEnv = {
    running: "b1",
    opus: true,
    room: async () => null,
    digest: async (d) => hash(new Uint8Array(d)),
    get: async (url) => {
      asked.push(url);
      if (down.has(url)) throw new TypeError("offline");
      if (url === "/version.json") return new Response(JSON.stringify({ build: "b1", offline: list }));
      if (url === "/") return new Response('<meta name="veyr-build" content="b1" />');
      return url in served ? new Response(served[url]) : new Response("no", { status: 404 });
    },
    cache: {
      match: (async (p: string) => store.get(p)?.clone()) as OfflineEnv["cache"]["match"],
      put: (async (p: string, r: Response) => void store.set(p, r)) as OfflineEnv["cache"]["put"],
      keys: (async () => [...store.keys()].map((p) => new Request(`https://game.test${p}`))) as OfflineEnv["cache"]["keys"],
    },
    ...over,
  };
  return { e, store, asked, down };
}
const run = (e: OfflineEnv) => download(e, () => {}, new AbortController().signal);

test("only the sound format the device plays is taken, and no old-style font", () => {
  assert.deepEqual(wanted(list, true), ["/assets/a.js", "/models/m.glb", "/audio/x.opus"]);
  assert.deepEqual(wanted(list, false), ["/assets/a.js", "/models/m.glb", "/audio/x.m4a"]);
});

test("everything wanted and the page are kept, and it is known with no network", async () => {
  const h = env();
  assert.equal(await isKept(h.e), null);
  assert.deepEqual(await run(h.e), { ok: true, bytes: 14, files: 3 });
  assert.ok(h.store.has("/") && h.store.has("/models/m.glb") && !h.store.has("/audio/x.m4a"));
  assert.deepEqual(await isKept(h.e), { bytes: 14, files: 3 });
  h.store.delete("/models/m.glb");
  assert.equal(await isKept(h.e), null, "a file gone is not ready");
  h.asked.length = 0;
  await run(h.e);
  assert.deepEqual(h.asked, ["/version.json", "/models/m.glb", "/"], "only what is missing");
});

test("a file that will not come, or is not the listed one, is named and nothing is called ready", async () => {
  const h = env({}, { ...FILES, "/models/m.glb": "cut" });
  const r = await run(h.e);
  assert.deepEqual(r.ok === false && [r.why, r.failed], ["files", ["/models/m.glb"]]);
  assert.equal(await isKept(h.e), null);
});

test("no network, no room, a newer build and a stop each say which", async () => {
  const why = async (e: OfflineEnv) => {
    const r = await run(e);
    return r.ok ? "ok" : r.why;
  };
  const off = env();
  off.down.add("/version.json");
  assert.equal(await why(off.e), "network");
  const full = env({ room: async () => 3 });
  assert.equal(await why(full.e), "space");
  assert.ok(!full.store.size);
  assert.equal(await why(env({ running: "b0" }).e), "newer");
  const stop = new AbortController();
  stop.abort();
  const stopped = await download(env().e, () => {}, stop.signal);
  assert.equal(!stopped.ok && stopped.why, "stopped");
});
