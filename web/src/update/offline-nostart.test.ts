// The full download never starts by itself: on the menu it may look at what is kept, and nothing more.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";

/** A browser that counts everything the menu could spend. */
function browser(record: { build: string; bytes: number; paths: string[] } | null) {
  const spent = { fetch: 0, match: 0, keys: 0, put: 0, persist: 0, digest: 0 };
  const cache = {
    match: async () => (spent.match++, record ? new Response(JSON.stringify(record)) : undefined),
    keys: async () => (spent.keys++, [...(record?.paths ?? []), "/"].map((p) => new Request(`https://game.test${p}`))),
    put: async () => void spent.put++,
  };
  const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  put("window", { caches: true });
  put("caches", { open: async () => cache });
  put("navigator", { serviceWorker: { ready: Promise.resolve(), getRegistration: async () => ({}) }, storage: { persist: async () => (spent.persist++, true), estimate: async () => ({}) } });
  put("document", { querySelector: () => ({ content: "b2" }) });
  put("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  put("Audio", class { canPlayType() { return "probably"; } });
  put("fetch", async () => (spent.fetch++, new Response("no", { status: 500 })));
  put("crypto", { subtle: { digest: async () => (spent.digest++, new ArrayBuffer(32)) } });
  return spent;
}
let copy = 0;
/** A copy of the store as a page load has it. */
const load = () => import("./offlineStore.ts" + `?load${copy++}`) as Promise<typeof import("./offlineStore.ts")>;
const quiet = { fetch: 0, put: 0, persist: 0, digest: 0 };

for (const [name, record, phase, keys] of [
  ["nothing kept", null, "idle", 0],
  ["kept for an older release", { build: "b1", bytes: 9, paths: ["/models/a.glb"] }, "idle", 0],
  ["kept for this release", { build: "b2", bytes: 9, paths: ["/models/a.glb"] }, "ready", 1],
] as const) {
  test(`${name}: the menu fetches nothing, writes nothing and hashes nothing`, async () => {
    const spent = browser(record && { ...record, paths: [...record.paths] });
    const store = await load();
    await store.beginOffline();
    await store.beginOffline(); // every return to the title screen
    await new Promise((done) => setTimeout(done, 20));
    assert.equal(store.offlineState().phase, phase);
    assert.deepEqual(spent, { ...quiet, match: 1, keys });
  });
}

test("only a button press can start the download", () => {
  const src = fileURLToPath(new URL("..", import.meta.url));
  const users = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f))
    .filter((f) => /\bstartDownload\b/.test(readFileSync(`${src}/${f}`, "utf8")))
    .map((f) => f.replace(/\\/g, "/"))
    .sort();
  assert.deepEqual(users, ["update/OfflinePanel.tsx", "update/offlineStore.ts"]);
  const panel = readFileSync(`${src}/update/OfflinePanel.tsx`, "utf8");
  const uses = panel.match(/.*\bstartDownload\b.*/g)!.filter((l) => !l.startsWith("import"));
  assert.ok(uses.length && uses.every((l) => /onClick=\{\(\) => void startDownload\(\)\}/.test(l)), uses.join("\n"));
  const store = readFileSync(`${src}/update/offlineStore.ts`, "utf8");
  assert.equal(store.match(/\bstartDownload\(/g)!.length, 1, "the store defines it and never calls it");
});
