// The offline worker (public/sw.js), run as the browser runs it: its own file, against a cache and a host the test controls.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const HOST = "https://game.test";
const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

/** A worker with `kept` already in its cache, and `host` answering for the network. Its waits pass at once, on a clock of their own. */
function worker(kept: Record<string, string | Response>, host: (path: string) => Response | Promise<Response>, broken: "" | "cache" | "put" = "", precache: string[] = [], registration: unknown = undefined, root = "/") {
  const store = new Map(Object.entries(kept).map(([path, body]) => [HOST + path, typeof body === "string" ? new Response(body) : body]));
  const asked: { path: string; at: number }[] = [], puts: string[] = [], held: Promise<unknown>[] = [];
  let now = 1e6;
  const at = (r: Request | string) => (typeof r === "string" ? new URL(r, HOST).href : r.url);
  const cache = {
    match: async (r: Request | string) => store.get(at(r))?.clone(),
    put: async (r: Request | string, res: Response) => {
      puts.push(new URL(at(r)).pathname);
      store.set(at(r), res);
    },
  };
  const fail = async (): Promise<never> => Promise.reject(new DOMException("the cache is damaged", "UnknownError"));
  const stores = broken === "cache" ? { open: fail, match: fail, keys: fail } : { open: async () => (broken === "put" ? { ...cache, put: fail } : cache), match: cache.match, keys: async () => [] };
  const listeners = new Map<string, (e: unknown) => void>();
  vm.runInNewContext(SOURCE.replace("const PRECACHE = [];", `const PRECACHE = ${JSON.stringify(precache)};`).replace('const ROOT = "/";', `const ROOT = ${JSON.stringify(root)};`), {
    URL, Response, Promise,
    Date: { now: () => now },
    setTimeout: (fn: () => void, ms: number) => setTimeout(() => ((now += ms), fn()), 0),
    self: { addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn), location: { origin: HOST }, registration, skipWaiting() {} },
    caches: stores,
    fetch: async (r: Request | string) => {
      const { pathname } = new URL(at(r));
      asked.push({ path: pathname, at: now });
      return host(pathname);
    },
  });
  return {
    async ask(path: string) {
      let answer: Promise<Response> | undefined;
      listeners.get("fetch")!({ request: new Request(HOST + path), respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => void held.push(p) });
      return answer!;
    },
    precache: (more = {}) => listeners.get("message")!({ data: { type: "PRECACHE", ...more }, waitUntil: (p: Promise<unknown>) => void held.push(p) }),
    /** everything the worker asked to be kept alive for */
    settle: async () => {
      for (let i = 0; i < held.length; i++) await held[i];
      await new Promise((done) => setTimeout(done, 5));
    },
    asked, puts,
    keeps: async (path: string) => (await store.get(HOST + path)?.clone().text()) ?? null,
  };
}
const DECODER = "/basis/basis_transcoder.wasm";

test("a file the host refuses is served from the kept copy", async () => {
  for (const status of [403, 429, 503]) {
    const sw = worker({ [DECODER]: "kept decoder" }, () => new Response("Forbidden", { status }));
    const got = await sw.ask(DECODER);
    assert.equal(got.status, 200, `after a ${status}`);
    assert.equal(await got.text(), "kept decoder");
    assert.equal(await sw.keeps(DECODER), "kept decoder", "the refusal must not replace the kept copy");
  }
});

test("a refusal with nothing kept is passed on as it came", async () => {
  const got = await worker({}, () => new Response("Forbidden", { status: 403 })).ask(DECODER);
  assert.equal(got.status, 403);
});

test("a host that answers is still asked first, and its newer file is kept", async () => {
  const sw = worker({ [DECODER]: "old decoder" }, () => new Response("new decoder"));
  assert.equal(await (await sw.ask(DECODER)).text(), "new decoder");
  await new Promise((done) => setTimeout(done, 5));
  assert.equal(await sw.keeps(DECODER), "new decoder");
});

test("with no connection the kept copy is served", async () => {
  const got = await worker({ [DECODER]: "kept decoder" }, () => Promise.reject(new TypeError("offline"))).ask(DECODER);
  assert.equal(await got.text(), "kept decoder");
});

// A store damaged by a forced close, or full, must cost only the offline copy, never the file the host is serving.
test("a damaged or full cache never stops a file the host serves", async () => {
  for (const broken of ["cache", "put"] as const)
    for (const path of ["/assets/Game-abc.js", "/models/tree.glb", "/textures/ground.ktx2", DECODER]) {
      const got = await worker({}, () => new Response("from the host"), broken).ask(path);
      assert.equal(await got.text(), "from the host", `${broken}: ${path}`);
    }
});

const TREE = "/models/tree.glb";
const tagged = (body: string, headers: Record<string, string>) => new Response(body, { headers });

test("a kept model is served at once and looked at once, later, without rewriting it", async () => {
  for (const same of [{ etag: '"a1"' }, { "last-modified": "Mon, 01 Dec 2026 00:00:00 GMT", "content-length": "4" }] as Record<string, string>[]) {
    const sw = worker({ [TREE]: tagged("tree", same) }, () => tagged("tree", same));
    for (let i = 0; i < 3; i++) {
      assert.equal(await (await sw.ask(TREE)).text(), "tree");
      assert.equal(sw.asked.length, 0, "the host is not asked while the land loads");
    }
    await sw.settle();
    assert.equal(sw.asked.length, 1, "asked once for each life of the worker");
    assert.ok(sw.asked[0].at >= 1e6 + 3000, "and only when the loading is over");
    assert.deepEqual(sw.puts, [], "the same file is not written again");
  }
});

test("a model that changed, or that the host does not mark, is kept for next time", async () => {
  for (const [old, next] of [[{ etag: '"a1"' }, { etag: '"b2"' }], [{ "last-modified": "Mon", "content-length": "4" }, { "last-modified": "Mon", "content-length": "9" }], [{}, {}]] as Record<string, string>[][]) {
    const sw = worker({ [TREE]: tagged("tree", old) }, () => tagged("new tree", next));
    assert.equal(await (await sw.ask(TREE)).text(), "tree");
    await sw.settle();
    assert.equal(await sw.keeps(TREE), "new tree");
  }
});

test("a refusal or a lost connection leaves the kept model alone", async () => {
  for (const host of [() => new Response("Forbidden", { status: 403 }), () => Promise.reject(new TypeError("offline"))]) {
    const sw = worker({ [TREE]: tagged("tree", { etag: '"a1"' }) }, host);
    await sw.ask(TREE);
    await sw.settle();
    assert.equal(await sw.keeps(TREE), "tree");
  }
});

test("files kept for offline play wait for the loading to end and come one at a time, with a pause between", async () => {
  const sw = worker({ "/assets/b.js": "b" }, (path) => new Response(path), "", ["/assets/a.js", "/assets/b.js", "/assets/c.js"]);
  sw.precache();
  await sw.settle();
  assert.deepEqual(sw.asked.map((a) => a.path), ["/", "/assets/a.js", "/assets/c.js"], "what is kept already is not fetched");
  assert.ok(sw.asked[0].at >= 1e6 + 3000);
  for (let i = 1; i < sw.asked.length; i++) assert.ok(sw.asked[i].at > sw.asked[i - 1].at, "a pause between files");
  assert.equal(await sw.keeps("/assets/c.js"), "/assets/c.js");
});

// just after a release the page still talks to the old worker, whose list names the files of the build before
test("the list is handed to a newer worker that is still waiting its turn", async () => {
  for (const state of ["installing", "waiting"]) {
    const told: unknown[] = [];
    const sw = worker({}, () => new Response("chunk"), "", ["/assets/old-1.js"], { [state]: { postMessage: (m: unknown) => told.push(m) } });
    sw.precache();
    await sw.settle();
    assert.deepEqual(JSON.parse(JSON.stringify(told)), [{ type: "PRECACHE", handed: true }], state);
    assert.equal(sw.asked.length, 0, "the old list was fetched all the same");
    // the one it is handed to is itself the waiting worker: it keeps its files, and does not hand the list on for ever
    sw.precache({ handed: true });
    await sw.settle();
    assert.equal(told.length, 1);
    assert.equal(await sw.keeps("/assets/old-1.js"), "chunk");
  }
});

test("built for a sub-folder, it keeps that folder's page, built files and models, and leaves the root's alone", async () => {
  const sw = worker({ "/veyr/assets/a.js": "kept chunk", "/veyr/models/a.glb": "kept model", "/models/a.glb": "another site's" }, () => new Response("from the host"), "", [], undefined, "/veyr/");
  assert.equal(await (await sw.ask("/veyr/assets/a.js")).text(), "kept chunk");
  assert.equal(await (await sw.ask("/veyr/models/a.glb")).text(), "kept model");
  assert.equal(await (await sw.ask("/models/a.glb")).text(), "from the host");
  const other = worker({}, () => new Response("page"), "", ["/veyr/assets/a.js"], undefined, "/veyr/");
  other.precache();
  await other.settle();
  assert.deepEqual(other.puts, ["/veyr/", "/veyr/assets/a.js"]);
});
