// The texture decoder, against three's own loader and a host that refuses it: a refusal once left every compressed texture out for the
// whole visit, and the glTF loader handed over its models bare white.
import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import * as ktx2 from "./ktx2.ts";

const FILES = new URL("../../../node_modules/three/examples/jsm/libs/basis/", import.meta.url);
// three's file loader reports its progress with a browser event that Node has not got
(globalThis as { ProgressEvent?: unknown }).ProgressEvent ??= class extends Event {};

/** A host that refuses each file `refusals` times and serves it after that. */
async function host(refusals: number) {
  const seen: string[] = [];
  const server = createServer((req, res) => {
    seen.push(req.url!);
    if (seen.filter((url) => url === req.url).length <= refusals) return void res.writeHead(403).end("Forbidden");
    res.writeHead(200).end(readFileSync(new URL(req.url!.split("/").pop()!, FILES)));
  });
  await new Promise<void>((up) => server.listen(0, "127.0.0.1", up));
  const { port } = server.address() as AddressInfo;
  return { seen, loader: () => new KTX2Loader().setTranscoderPath(`http://127.0.0.1:${port}/basis/`), close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }) };
}

test("a decoder that is refused at first is fetched again, and the loader is whole", async () => {
  const h = await host(1);
  try {
    const l = await ktx2.decoderReady(h.loader(), [1, 1]);
    assert.ok(l.transcoderBinary!.byteLength > 100_000, "the decoder itself has arrived");
  } finally { await h.close(); }
});

test("a decoder that never comes is a failure the caller hears of", async () => {
  const h = await host(Infinity);
  try {
    await assert.rejects(ktx2.decoderReady(h.loader(), [1, 1]));
    // two files, three tries; a try may share a request that is still on its way
    assert.ok(h.seen.length >= 3 && h.seen.length <= 6, `asked ${h.seen.length} times, not for ever`);
  } finally { await h.close(); }
});

test("every loader of compressed textures in the game waits for its decoder", () => {
  const root = fileURLToPath(new URL("../../", import.meta.url)), makes: string[] = [];
  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
    if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
    const text = readFileSync(root + file, "utf8");
    for (const m of text.matchAll(/new (?:KTX2Loader|K)\(\)/g)) if (!text.slice(0, m.index).endsWith("decoderReady(")) makes.push(file);
  }
  // engine/ktx2.ts itself: behind a flag that is off, and it falls back to the picture inside the model
  assert.deepEqual(makes, ["game/engine/ktx2.ts"]);
});
