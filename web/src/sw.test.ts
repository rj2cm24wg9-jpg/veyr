// The offline worker (public/sw.js), run as the browser runs it: its own file, against a cache and a host the test controls.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const HOST = "https://game.test";
const SOURCE = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

/** A worker with `kept` already in its cache, and `host` answering for the network. */
function worker(kept: Record<string, string>, host: (path: string) => Response | Promise<Response>, broken: "" | "cache" | "put" = "") {
  const store = new Map(Object.entries(kept).map(([path, body]) => [HOST + path, new Response(body)]));
  const at = (r: Request | string) => (typeof r === "string" ? new URL(r, HOST).href : r.url);
  const cache = {
    match: async (r: Request | string) => store.get(at(r))?.clone(),
    put: async (r: Request | string, res: Response) => void store.set(at(r), res),
  };
  const fail = async (): Promise<never> => Promise.reject(new DOMException("the cache is damaged", "UnknownError"));
  const stores = broken === "cache" ? { open: fail, match: fail, keys: fail } : { open: async () => (broken === "put" ? { ...cache, put: fail } : cache), match: cache.match, keys: async () => [] };
  const listeners = new Map<string, (e: unknown) => void>();
  vm.runInNewContext(SOURCE, {
    URL, Response, Promise,
    self: { addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn), location: { origin: HOST }, skipWaiting() {} },
    caches: stores,
    fetch: async (r: Request) => host(new URL(r.url).pathname),
  });
  return {
    async ask(path: string) {
      let answer: Promise<Response> | undefined;
      listeners.get("fetch")!({ request: new Request(HOST + path), respondWith: (p: Promise<Response>) => (answer = p), waitUntil() {} });
      return answer!;
    },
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
