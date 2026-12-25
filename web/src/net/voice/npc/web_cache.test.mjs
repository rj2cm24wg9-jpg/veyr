import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("web_cache.js", import.meta.url), "utf8");
const line = { id: "tanic.HAILS.0", npc: "tanic", questState: "HAILS", clip: "d11521cba0caaddcb48d",
  subtitle: "Good to see you up and about.", range: 12 };
const path = "npc-voice/" + line.clip + ".mp3";
const bytes = "sample";
const audio = { path, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };

function launch({ body = bytes, release = "2", version = "0.1.0", metadata = audio, override = {} } = {}) {
  const calls = [];
  const window = {
    fetch: async (url, opts) => {
      calls.push({ url, opts });
      return body === null ? new Response(null, { status: 404 }) : new Response(body);
    },
  };
  const install = runInNewContext(code + "\ninstallNPC", {
    crypto: webcrypto, window, AbortController, Response, setTimeout, clearTimeout,
    location: { pathname: "/godot/r2/index.html" },
    document: { querySelector: () => ({ dataset: { release, version } }) },
  });
  install({ version: "0.1.0", release: 2, lines: { [line.id]: { ...line, audio: metadata } } },
    fetch => ({ create: () => fetch }));
  const request = window.VeyrNPC.create(JSON.stringify([{ ...line, line: line.subtitle, ...override }]));
  return { calls, play: (signal = new AbortController().signal) => request("./" + path, { signal }) };
}

test("Low starts without preloading and only returns a complete verified clip", async () => {
  const { calls, play } = launch();
  assert.equal(calls.length, 0);
  assert.equal(await (await play()).text(), bytes);
  assert.equal(calls.length, 1);
  const { url, opts } = calls[0];
  assert.equal(url, "./" + path);
  assert.equal(opts.redirect, "error");
  assert.equal(opts.credentials, "omit");
  assert.equal(opts.mode, "same-origin");
  assert.equal(opts.cache, "default");
});

test("absent, mismatched and stale releases stop before any audio request", async () => {
  for (const options of [{ metadata: null }, { version: "0.0.9" }, { release: "1" },
    { override: { subtitle: "Changed" } }, { override: { questState: "other" } },
    { metadata: { ...audio, path: "https://example.invalid/test.mp3" } }]) {
    const { calls, play } = launch(options);
    await assert.rejects(play(), /Captions only/);
    assert.equal(calls.length, 0);
  }
});

test("404, wrong size, wrong checksum or cancelled conversation never reach decode", async () => {
  for (const body of [null, "", "short", "oversized", "staler"])
    await assert.rejects(launch({ body }).play(), /Missing|Incomplete|Oversize|Stale/);
  const controller = new AbortController();
  controller.abort();
  const { play, calls } = launch();
  await assert.rejects(play(controller.signal));
  assert.equal(calls.length, 0);
});
