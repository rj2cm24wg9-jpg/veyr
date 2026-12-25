const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

function manifest(release = 2026122501, version = "0.1.0") {
  const dir = "r" + release + "/";
  const files = {};
  for (const name of ["index.html", "content.js", "index.js", "index.wasm", "index.pck", "npc.js", "index.audio.worklet.js", "index.audio.position.worklet.js"]) {
    files[dir + name] = { bytes: 128, sha256: "a".repeat(64) };
  }
  return { schema: 1, game: "hearthfen", version, release, threads: false, entry: dir + "index.html", files };
}

function launch(data) {
  const targets = [], requests = [];
  const window = { __veyrXbox: { shell: "0.1.6.0" } };
  runInNewContext(readFileSync(__dirname + "/content.js", "utf8"), {
    window, URL, AbortController, setTimeout, clearTimeout,
    document: { currentScript: { dataset: { release: "2026122501", version: "0.1.0" } } },
    location: { href: "https://example.invalid/godot/r2026122501/index.html",
                replace: href => targets.push(href) },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => data };
    },
  });
  return { api: window.VeyrContent, targets, requests };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test("no startup dependency, same-origin cache bypass, version and shell separated", async () => {
  const { api, targets, requests } = launch(manifest());
  assert.equal(requests.length, 0);
  api.enter();
  await settle();
  assert.equal(api.shell, "0.1.6.0");
  assert.equal(requests[0].url.href, "https://example.invalid/godot/content-manifest.json");
  assert.equal(requests[0].options.cache, "no-store");
  assert.equal(requests[0].options.redirect, "error");
  assert.equal(requests[0].options.credentials, "omit");
  assert.equal(api.status(), "Content up to date");
  api.apply();
  assert.deepEqual(targets, []);
});

test("update requires a menu action, never reloads mid-play or redirects externally", async () => {
  const { api, targets } = launch(manifest(2026122502, "0.1.1"));
  api.enter();
  await settle();
  assert.equal(api.available(), true);
  assert.deepEqual(targets, []);
  api.leave();
  api.apply();
  assert.deepEqual(targets, []);
  api.enter();
  await settle();
  api.apply();
  api.apply();
  assert.deepEqual(targets, ["https://example.invalid/godot/index.html?release=2026122502"]);
});

test("a late result cannot trigger navigation after entering the quarry", async () => {
  const { api, targets } = launch(manifest(2026122502, "0.1.1"));
  api.enter();
  api.leave();
  await settle();
  assert.equal(api.available(), false);
  api.apply();
  assert.deepEqual(targets, []);
});

test("malformed, mixed, threaded, stale and off-origin releases fail closed", async () => {
  for (const bad of [null, manifest(2026122500), manifest(2026122501, "0.2.0"),
    ...[{ threads: true }, { game: "other" }, { version: "unsafe" }, { files: {} },
        { entry: "https://example.net/test" }].map(o => ({ ...manifest(2026122502), ...o }))]) {
    const { api, targets } = launch(bad);
    api.enter();
    await settle();
    assert.equal(api.status(), "Update check unavailable");
    api.apply();
    assert.deepEqual(targets, []);
  }
});

test("a partially staged voice or audio runtime cannot be applied", async () => {
  for (const missing of ["npc.js", "index.audio.worklet.js", "index.audio.position.worklet.js"]) {
    const data = manifest(2026122502, "0.1.1");
    delete data.files["r2026122502/" + missing];
    const { api, targets } = launch(data);
    api.enter();
    await settle();
    assert.equal(api.available(), false);
    assert.equal(api.status(), "Update check unavailable");
    api.apply();
    assert.deepEqual(targets, []);
  }
});
