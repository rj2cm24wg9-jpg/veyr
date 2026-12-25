// The offline worker (public/sw.js) against a new release: which kept files it drops.
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import vm from "node:vm";
// @ts-expect-error a build script, plain JavaScript
import { writeRelease } from "../../scripts/release-manifest.mjs";

const HOST = "https://game.test";
const SOURCE = readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
type Manifest = { build: string; chunks: string[]; files: Record<string, string> };

function worker(kept: Record<string, string>, served: Record<string, string>) {
  const store = new Map(Object.entries(kept).map(([path, body]) => [HOST + path, new Response(body)]));
  const at = (r: Request | string) => (typeof r === "string" ? new URL(r, HOST).href : r.url);
  const cache = {
    match: async (r: Request | string) => store.get(at(r))?.clone(),
    put: async (r: Request | string, res: Response) => void store.set(at(r), res),
    delete: async (r: Request | string) => store.delete(at(r)),
    keys: async () => [...store.keys()].map((u) => new Request(u)),
  };
  const listeners = new Map<string, (e: unknown) => void>();
  const fetched: string[] = [];
  vm.runInNewContext(SOURCE, {
    URL, Response, Promise, setTimeout, Uint8Array, crypto: webcrypto,
    self: { addEventListener: (t: string, f: (e: unknown) => void) => listeners.set(t, f), location: { origin: HOST }, skipWaiting() {} },
    caches: { open: async () => cache, match: cache.match, keys: async () => [] },
    fetch: async (r: Request | string) => {
      fetched.push(new URL(at(r)).pathname);
      const body = served[new URL(at(r)).pathname];
      return body === undefined ? Promise.reject(new Error("offline")) : new Response(body);
    },
  });
  return {
    /** As the browser does: ask for the page, then wait out what the worker does beside it. */
    async open() {
      const waits: Promise<unknown>[] = [];
      let answer: Promise<Response> | undefined;
      const request = { method: "GET", mode: "navigate", url: `${HOST}/`, headers: new Headers() };
      listeners.get("fetch")!({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => waits.push(p) });
      await answer;
      await Promise.all(waits);
    },
    fetched,
    has: (path: string) => store.has(HOST + path),
    /** A request the worker may or may not take for itself. */
    ask(path: string, headers: Record<string, string>) {
      let answer: Promise<Response> | undefined;
      const request = { method: "GET", url: HOST + path, headers: new Headers(headers) };
      listeners.get("fetch")!({ request, respondWith: (p: Promise<Response>) => (answer = p), waitUntil() {} });
      return answer;
    },
  };
}

const manifest = (build: string, files: Record<string, string>, chunks: string[] = []): string =>
  JSON.stringify({ build, chunks, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, hash(v)])) } satisfies Manifest);

test("opening the page costs the page and the release list: no game file is fetched unasked", async () => {
  const sw = worker({}, { "/": "page", "/version.json": manifest("1", { "/models/a.glb": "a", "/audio/c.opus": "c" }) });
  await sw.open();
  assert.deepEqual(sw.fetched.sort(), ["/", "/version.json"]);
});

test("a release drops the kept files it changed or removed, and keeps the rest", async () => {
  const sw = worker(
    {
      "/release-seen": manifest("1", { "/models/a.glb": "a1", "/models/b.glb": "b1", "/audio/c.ogg": "c1" }, ["/assets/x-1.js"]),
      "/models/a.glb": "a1", "/models/b.glb": "b1", "/audio/c.ogg": "c1", "/assets/x-0.js": "0", "/assets/x-1.js": "1",
    },
    { "/": "page", "/version.json": manifest("2", { "/models/a.glb": "a1", "/models/b.glb": "b2" }, ["/assets/x-2.js"]) },
  );
  await sw.open();
  assert.ok(sw.has("/models/a.glb"), "unchanged");
  assert.ok(!sw.has("/models/b.glb"), "changed");
  assert.ok(!sw.has("/audio/c.ogg"), "gone from the game");
  assert.ok(!sw.has("/assets/x-0.js"), "two releases old");
  assert.ok(sw.has("/assets/x-1.js"), "the previous release's code stays");
});

test("files kept before there was a list are checked by what is in them", async () => {
  const sw = worker({ "/textures/same.ktx2": "s", "/textures/old.ktx2": "before" }, { "/": "page", "/version.json": manifest("2", { "/textures/same.ktx2": "s", "/textures/old.ktx2": "after" }) });
  await sw.open();
  assert.ok(sw.has("/textures/same.ktx2"));
  assert.ok(!sw.has("/textures/old.ktx2"));
});

test("a list an older worker kept for the page does not count as checked", async () => {
  const list = manifest("2", { "/models/a.glb": "after" });
  const sw = worker({ "/version.json": list, "/models/a.glb": "before" }, { "/": "page", "/version.json": list });
  await sw.open();
  assert.ok(!sw.has("/models/a.glb"));
});

test("with no list to be had, every kept file stays", async () => {
  const sw = worker({ "/models/a.glb": "a1" }, { "/": "page" });
  await sw.open();
  assert.ok(sw.has("/models/a.glb"));
});

test("a byte range of kept music is cut from it, with no network", async () => {
  const sw = worker({ "/audio/m.opus": "0123456789" }, {});
  const res = await sw.ask("/audio/m.opus", { range: "bytes=2-5" })!;
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 2-5/10");
  assert.equal(await res.text(), "2345");
  assert.equal(await (await sw.ask("/audio/m.opus", { range: "bytes=7-" })!).text(), "789");
  assert.equal((await sw.ask("/audio/m.opus", { range: "bytes=20-" })!).status, 416);
});

test("the full download's own requests pass the worker by", () => {
  assert.equal(worker({ "/models/a.glb": "a" }, {}).ask("/models/a.glb", { "x-veyr-download": "1" }), undefined);
});

test("the build writes one id into the page and the list, and it follows the contents", () => {
  const dist = mkdtempSync(join(tmpdir(), "veyr-rel-"));
  const put = (p: string, s: string) => (mkdirSync(dirname(join(dist, p)), { recursive: true }), writeFileSync(join(dist, p), s));
  const page = "<html><head></head><body></body></html>";
  put("index.html", page);
  put("assets/index-a.js", "x");
  put("models/two words.glb", "m1");
  const first = writeRelease(dist) as Manifest;
  assert.equal(first.files["/models/two%20words.glb"], hash("m1"), "as the browser asks for it");
  assert.deepEqual(first.chunks, ["/assets/index-a.js"]);
  assert.match(readFileSync(join(dist, "index.html"), "utf8"), new RegExp(`name="veyr-build" content="${first.build}"`));
  put("models/two words.glb", "m2");
  put("index.html", page);
  assert.notEqual((writeRelease(dist) as Manifest).build, first.build);
});
