import { test } from "node:test";
import assert from "node:assert/strict";
import { ACCEPTED, ff } from "./flags.ts";

/** A localStorage answering from `store`, for the length of `fn`. */
function withStore<T>(store: Record<string, string>, fn: () => T): T {
  const g = globalThis as unknown as { localStorage?: unknown };
  const old = g.localStorage;
  g.localStorage = { getItem: (k: string) => store[k] ?? null };
  try {
    return fn();
  } finally {
    g.localStorage = old;
  }
}

test("accepted flags are on with nothing stored, and a stored 0 turns one off", () => {
  assert.deepEqual([...ACCEPTED], ["poise", "reacts", "riposte", "movesets", "cb09"]);
  withStore({}, () => {
    assert.equal(ff("poise"), true);
    assert.equal(ff("reacts"), true);
    assert.equal(ff("riposte"), true);
    assert.equal(ff("cb15"), false, "an unaccepted flag stays off");
  });
  withStore({ "veyrmarch.ff.poise": "0", "veyrmarch.ff.cb15": "1" }, () => {
    assert.equal(ff("poise"), false);
    assert.equal(ff("reacts"), true);
    assert.equal(ff("cb15"), true);
  });
});

test("with no storage at all the accepted default still applies", () => {
  const g = globalThis as unknown as { localStorage?: unknown };
  const old = g.localStorage;
  g.localStorage = { getItem: () => { throw new Error("blocked"); } };
  try {
    assert.equal(ff("poise"), true);
    assert.equal(ff("cb15"), false);
  } finally {
    g.localStorage = old;
  }
});
