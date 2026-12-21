import test from "node:test";
import assert from "node:assert/strict";

import {
  WEAPONS01,
  WEAPONS02,
  WEAPONS03,
  WEAPONS04,
  WEAPONS01_MODEL_DIR,
  weapons01Url,
  weapons01Ktx2Urls,
  resolveWeapons01Held,
} from "./weapons01.ts";

const ALL_ASSETS = [...WEAPONS01, ...WEAPONS02, ...WEAPONS03, ...WEAPONS04];

// ── list sizes (derived from the source) ────────────────────────────

test("WEAPONS01 has 3 entries", () => assert.equal(WEAPONS01.length, 3));
test("WEAPONS02 has 3 entries", () => assert.equal(WEAPONS02.length, 3));
test("WEAPONS03 has 2 entries", () => assert.equal(WEAPONS03.length, 2));
test("WEAPONS04 has 4 entries", () => assert.equal(WEAPONS04.length, 4));
test("all four lists total 12 assets", () => assert.equal(ALL_ASSETS.length, 12));

// ── unique keys across all four lists ───────────────────────────────

test("every key is unique across WEAPONS01-04", () => {
  const keys = ALL_ASSETS.map((a) => a.key);
  assert.equal(new Set(keys).size, keys.length);
});

// ── unique files across all four lists ──────────────────────────────

test("every file is unique across WEAPONS01-04", () => {
  const files = ALL_ASSETS.map((a) => a.file);
  assert.equal(new Set(files).size, files.length);
});

// ── unique item IDs across all four lists ───────────────────────────

test("every itemId is unique across WEAPONS01-04", () => {
  const ids = ALL_ASSETS.flatMap((a) => a.itemIds);
  assert.equal(new Set(ids).size, ids.length);
});

// ── model dir ───────────────────────────────────────────────────────

test("WEAPONS01_MODEL_DIR is /models/", () => {
  assert.equal(WEAPONS01_MODEL_DIR, "/models/");
});

// ── weapons01Url ────────────────────────────────────────────────────

test("weapons01Url prepends model dir to file", () => {
  const file = "shared_weapon_sword_longsword.glb";
  assert.equal(weapons01Url(file), "/models/" + file);
});

// ── weapons01Ktx2Urls ───────────────────────────────────────────────

test("weapons01Ktx2Urls returns one URL per held asset", () => {
  const urls = weapons01Ktx2Urls();
  assert.equal(urls.length, ALL_ASSETS.length);
});

test("weapons01Ktx2Urls entries start with model dir and end with .glb", () => {
  for (const url of weapons01Ktx2Urls()) {
    assert.ok(url.startsWith(WEAPONS01_MODEL_DIR), `${url} missing model dir prefix`);
    assert.ok(url.endsWith(".glb"), `${url} does not end with .glb`);
  }
});

// ── resolveWeapons01Held hit ────────────────────────────────────────

test("resolveWeapons01Held returns asset for every registered itemId", () => {
  for (const asset of ALL_ASSETS) {
    for (const id of asset.itemIds) {
      const resolved = resolveWeapons01Held({ id });
      assert.ok(resolved, `no asset resolved for itemId "${id}"`);
      assert.equal(resolved.key, asset.key);
    }
  }
});

// ── resolveWeapons01Held miss ───────────────────────────────────────

test("resolveWeapons01Held returns null for unknown item", () => {
  assert.equal(resolveWeapons01Held({ id: "wpn_nonexistent_9999" }), null);
});

// ── held fit fields finite and positive scale ───────────────────────

test("every asset fit.rot values are finite", () => {
  for (const a of ALL_ASSETS) {
    for (const v of a.fit.rot) {
      assert.ok(Number.isFinite(v), `${a.key} fit.rot contains non-finite ${v}`);
    }
  }
});

test("every asset fit.at values are finite", () => {
  for (const a of ALL_ASSETS) {
    for (const v of a.fit.at) {
      assert.ok(Number.isFinite(v), `${a.key} fit.at contains non-finite ${v}`);
    }
  }
});

test("every asset fit.scale is finite and positive", () => {
  for (const a of ALL_ASSETS) {
    assert.ok(Number.isFinite(a.fit.scale), `${a.key} fit.scale non-finite`);
    assert.ok(a.fit.scale > 0, `${a.key} fit.scale not positive: ${a.fit.scale}`);
  }
});
