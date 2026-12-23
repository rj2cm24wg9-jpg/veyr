import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  BEASTS,
  DEEDS,
  TIPS,
  freshCodex,
  nextTip,
  newerCodex,
  type Beast,
  type Codex,
  type DeedCtx,
} from "./codex.ts";

// ---------------------------------------------------------------------------
// BEASTS registry
// ---------------------------------------------------------------------------
describe("BEASTS registry", () => {
  const keys = Object.keys(BEASTS);
  const entries = Object.entries(BEASTS);

  it("has at least one entry", () => {
    assert.ok(keys.length > 0);
  });

  it("every key is a non-empty lowercase identifier", () => {
    for (const k of keys) {
      assert.ok(k.length > 0, `empty key`);
      assert.match(k, /^[a-z_][a-z0-9_]*$/, `bad key "${k}"`);
    }
  });

  it("every beast has a non-empty name, where and lore", () => {
    for (const [k, b] of entries) {
      assert.ok(b.name.trim().length > 0, `${k}.name empty`);
      assert.ok(b.where.trim().length > 0, `${k}.where empty`);
      assert.ok(b.lore.trim().length > 0, `${k}.lore empty`);
    }
  });

  it("beast names are unique", () => {
    const names = entries.map(([, b]) => b.name);
    assert.equal(new Set(names).size, names.length, "duplicate beast names");
  });

  it("boss flag is only true or undefined", () => {
    for (const [k, b] of entries) {
      if (b.boss !== undefined) {
        assert.equal(b.boss, true, `${k}.boss should be true or absent`);
      }
    }
  });

  it("boss keys start with boss_", () => {
    for (const [k, b] of entries) {
      if (b.boss) assert.ok(k.startsWith("boss_"), `boss "${k}" should start with boss_`);
    }
  });

  it("non-boss keys do not start with boss_", () => {
    for (const [k, b] of entries) {
      if (!b.boss) assert.ok(!k.startsWith("boss_"), `non-boss "${k}" starts with boss_`);
    }
  });
});

// ---------------------------------------------------------------------------
// DEEDS registry
// ---------------------------------------------------------------------------
describe("DEEDS registry", () => {
  it("has at least one deed", () => {
    assert.ok(DEEDS.length > 0);
  });

  it("every deed has a non-empty id, name and text", () => {
    for (const d of DEEDS) {
      assert.ok(d.id.trim().length > 0, "empty deed id");
      assert.ok(d.name.trim().length > 0, `${d.id}: empty name`);
      assert.ok(d.text.trim().length > 0, `${d.id}: empty text`);
    }
  });

  it("deed ids are unique", () => {
    const ids = DEEDS.map((d) => d.id);
    assert.equal(new Set(ids).size, ids.length, "duplicate deed ids");
  });

  it("deed ids are lowercase identifiers", () => {
    for (const d of DEEDS) {
      assert.match(d.id, /^[a-z][a-z0-9_]*$/, `bad deed id "${d.id}"`);
    }
  });

  it("every deed.ok is a function", () => {
    for (const d of DEEDS) {
      assert.equal(typeof d.ok, "function", `${d.id}.ok not a function`);
    }
  });

  it("no deed fires on a completely fresh context", () => {
    const ctx: DeedCtx = { c: freshCodex(), level: 1, shrines: 0, deaths: 0, kills: 0 };
    for (const d of DEEDS) {
      assert.equal(d.ok(ctx), false, `${d.id} should not fire on fresh context`);
    }
  });

  it("beast-referencing deeds only reference keys that exist in BEASTS", () => {
    // The UNDEAD and wolfsbane lists are internal, but we can verify that
    // every key mentioned in kill-count deeds exists by checking the ok()
    // function's toString for quoted keys. This is a structural sanity check.
    const beastKeys = new Set(Object.keys(BEASTS));
    // Extract string literals from ok function bodies
    for (const d of DEEDS) {
      const src = d.ok.toString();
      const refs = [...src.matchAll(/c\.k\.(\w+)/g)].map((m) => m[1]);
      const refs2 = [...src.matchAll(/c\.k\["(\w+)"\]/g)].map((m) => m[1]);
      const refs3 = [...src.matchAll(/c\.k\[['"](\w+)['"]\]/g)].map((m) => m[1]);
      for (const r of [...refs, ...refs2, ...refs3]) {
        // boss_ prefix keys are also in BEASTS
        assert.ok(beastKeys.has(r), `deed "${d.id}" references unknown beast key "${r}"`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// TIPS registry
// ---------------------------------------------------------------------------
describe("TIPS registry", () => {
  const keys = Object.keys(TIPS);

  it("has at least one tip", () => {
    assert.ok(keys.length > 0);
  });

  it("every tip key is a non-empty lowercase identifier", () => {
    for (const k of keys) {
      assert.match(k, /^[a-z][a-z0-9_]*$/, `bad tip key "${k}"`);
    }
  });

  it("every tip value is a non-empty string", () => {
    for (const [k, v] of Object.entries(TIPS)) {
      assert.equal(typeof v, "string", `${k} not a string`);
      assert.ok(v.trim().length > 0, `${k} empty`);
    }
  });
});

// ---------------------------------------------------------------------------
// freshCodex
// ---------------------------------------------------------------------------
describe("freshCodex", () => {
  it("returns a new object each call", () => {
    const a = freshCodex();
    const b = freshCodex();
    assert.notEqual(a, b);
    assert.notEqual(a.k, b.k);
  });

  it("starts with zero numeric counters", () => {
    const c = freshCodex();
    assert.equal(c.crafts, 0);
    assert.equal(c.parries, 0);
    assert.equal(c.dodges, 0);
    assert.equal(c.falls, 0);
  });

  it("starts with empty collections", () => {
    const c = freshCodex();
    assert.deepEqual(c.k, {});
    assert.deepEqual(c.s, []);
    assert.deepEqual(c.z, []);
    assert.deepEqual(c.d, []);
    assert.deepEqual(c.t, []);
    assert.deepEqual(c.r, []);
    assert.deepEqual(c.f, []);
    assert.deepEqual(c.m, {});
  });
});

// ---------------------------------------------------------------------------
// nextTip
// ---------------------------------------------------------------------------
describe("nextTip", () => {
  it("returns undefined when blocked", () => {
    const pending = new Set(["fight"]);
    assert.equal(nextTip(pending, [], true), undefined);
    // pending should still be consumed
  });

  it("returns the first unseen tip from pending", () => {
    const pending = new Set(["fight", "block"]);
    const id = nextTip(pending, [], false);
    assert.ok(id === "fight" || id === "block");
    assert.ok(!pending.has(id!));
  });

  it("skips tips already in seen list", () => {
    const pending = new Set(["fight"]);
    const id = nextTip(pending, ["fight"], false);
    assert.equal(id, undefined);
  });

  it("returns undefined on empty pending", () => {
    assert.equal(nextTip(new Set(), [], false), undefined);
  });

  it("skips ids not present in TIPS", () => {
    const pending = new Set(["nonexistent_xyz"]);
    assert.equal(nextTip(pending, [], false), undefined);
  });
});

// ---------------------------------------------------------------------------
// newerCodex
// ---------------------------------------------------------------------------
describe("newerCodex", () => {
  it("returns null when both inputs are null", () => {
    assert.equal(newerCodex(null, null), null);
  });

  it("returns the non-null side when one is null", () => {
    const json = JSON.stringify(freshCodex());
    assert.equal(newerCodex(json, null), json);
    assert.equal(newerCodex(null, json), json);
  });

  it("prefers the copy with a later .at timestamp", () => {
    const older: Codex = { ...freshCodex(), at: 1000 };
    const newer: Codex = { ...freshCodex(), at: 2000 };
    const a = JSON.stringify(older);
    const b = JSON.stringify(newer);
    assert.equal(newerCodex(a, b), b);
    assert.equal(newerCodex(b, a), b);
  });

  it("a stamped copy beats an unstamped one", () => {
    const stamped: Codex = { ...freshCodex(), at: 1 };
    const unstamped = JSON.stringify(freshCodex()); // no .at
    const s = JSON.stringify(stamped);
    assert.equal(newerCodex(s, unstamped), s);
    assert.equal(newerCodex(unstamped, s), s);
  });

  it("returns first when both are unstamped (tie-break)", () => {
    const a = JSON.stringify(freshCodex());
    const b = JSON.stringify(freshCodex());
    // Both have at=undefined → 0, so a wins (>=)
    assert.equal(newerCodex(a, b), a);
  });

  it("handles malformed JSON gracefully", () => {
    const good = JSON.stringify(freshCodex());
    assert.equal(newerCodex("{bad", good), good);
    assert.equal(newerCodex(good, "{bad"), good);
    assert.equal(newerCodex("{bad", "{bad"), null);
  });
});
