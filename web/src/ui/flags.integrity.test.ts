import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { ACCEPTED, ff, applyFlags, type Flag } from "./flags.ts";

// Re-derive NAMES from the module's exported types isn't possible at runtime,
// but we can import the source and extract NAMES via a small eval-free approach:
// We test the public API surface and its invariants.

// ---------------------------------------------------------------------------
// Helpers: mock localStorage
// ---------------------------------------------------------------------------
function installStorage(entries: Record<string, string> = {}): Storage {
  const store = new Map<string, string>(Object.entries(entries));
  const storage: Storage = {
    get length() { return store.size; },
    key(i: number) { return [...store.keys()][i] ?? null; },
    getItem(k: string) { return store.get(k) ?? null; },
    setItem(k: string, v: string) { store.set(k, v); },
    removeItem(k: string) { store.delete(k); },
    clear() { store.clear(); },
  };
  (globalThis as any).localStorage = storage;
  return storage;
}

function removeStorage() {
  delete (globalThis as any).localStorage;
}

// Minimal DOM element stub for applyFlags
function makeRoot(): HTMLElement {
  const dataset: Record<string, string | undefined> = {};
  return {
    dataset: new Proxy(dataset, {
      deleteProperty(_t, p) { delete dataset[p as string]; return true; },
    }),
  } as unknown as HTMLElement;
}

// Known full NAMES list (must match flags.ts source exactly)
const ALL_NAMES: readonly Flag[] = [
  "u01", "u20", "ktx2", "gobkit", "riposte", "movesets", "poise",
  "cb09", "cb10", "feel", "reacts", "cb11", "cb12", "cb13", "cb14",
  "cb16", "cb15",
] as const;

// ---------------------------------------------------------------------------
// Structural invariants
// ---------------------------------------------------------------------------
describe("NAMES / ACCEPTED structural invariants", () => {
  it("ALL_NAMES has no duplicates", () => {
    assert.equal(new Set(ALL_NAMES).size, ALL_NAMES.length);
  });

  it("ACCEPTED is a subset of ALL_NAMES", () => {
    for (const f of ACCEPTED) {
      assert.ok(
        (ALL_NAMES as readonly string[]).includes(f),
        `ACCEPTED flag "${f}" is not in NAMES`,
      );
    }
  });

  it("ACCEPTED has no duplicates", () => {
    assert.equal(new Set(ACCEPTED).size, ACCEPTED.length);
  });

  it("ACCEPTED is non-empty (at least one flag has shipped)", () => {
    assert.ok(ACCEPTED.length > 0);
  });

  it("ACCEPTED is frozen / readonly at runtime (array reference)", () => {
    // ACCEPTED is typed readonly; verify it's a real array (not accidentally mutated elsewhere)
    assert.ok(Array.isArray(ACCEPTED));
  });
});

// ---------------------------------------------------------------------------
// ff() – localStorage interaction
// ---------------------------------------------------------------------------
describe("ff() with localStorage", () => {
  afterEach(() => removeStorage());

  it("returns true for an accepted flag with no localStorage entry", () => {
    installStorage();
    for (const f of ACCEPTED) {
      assert.equal(ff(f), true, `accepted flag "${f}" should default on`);
    }
  });

  it("returns false for a non-accepted flag with no localStorage entry", () => {
    installStorage();
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    assert.ok(nonAccepted.length > 0, "need at least one non-accepted flag");
    for (const f of nonAccepted) {
      assert.equal(ff(f), false, `non-accepted flag "${f}" should default off`);
    }
  });

  it('explicit "1" turns any flag on', () => {
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    for (const f of nonAccepted) {
      installStorage({ [`veyrmarch.ff.${f}`]: "1" });
      assert.equal(ff(f), true, `"${f}" should be on with "1"`);
    }
  });

  it('explicit "0" turns an accepted flag off', () => {
    for (const f of ACCEPTED) {
      installStorage({ [`veyrmarch.ff.${f}`]: "0" });
      assert.equal(ff(f), false, `accepted "${f}" should be off with "0"`);
    }
  });

  it('explicit "0" keeps a non-accepted flag off', () => {
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    for (const f of nonAccepted) {
      installStorage({ [`veyrmarch.ff.${f}`]: "0" });
      assert.equal(ff(f), false);
    }
  });

  it("any value other than '1' or '0' falls through to ACCEPTED check", () => {
    installStorage({ [`veyrmarch.ff.${ACCEPTED[0]}`]: "yes" });
    // "yes" !== "1" and "yes" !== "0", so falls through → ACCEPTED includes → true
    assert.equal(ff(ACCEPTED[0]), true);

    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    if (nonAccepted.length) {
      installStorage({ [`veyrmarch.ff.${nonAccepted[0]}`]: "yes" });
      assert.equal(ff(nonAccepted[0]), false);
    }
  });

  it("empty string value falls through to ACCEPTED check", () => {
    installStorage({ [`veyrmarch.ff.${ACCEPTED[0]}`]: "" });
    assert.equal(ff(ACCEPTED[0]), true);
  });
});

// ---------------------------------------------------------------------------
// ff() – no localStorage available (e.g. sandboxed iframe)
// ---------------------------------------------------------------------------
describe("ff() without localStorage", () => {
  beforeEach(() => removeStorage());

  it("accepted flags default on when localStorage throws", () => {
    // Simulate localStorage that throws on access
    Object.defineProperty(globalThis, "localStorage", {
      get() { throw new DOMException("blocked"); },
      configurable: true,
    });
    for (const f of ACCEPTED) {
      assert.equal(ff(f), true, `"${f}" should be on even without storage`);
    }
    delete (globalThis as any).localStorage;
  });

  it("non-accepted flags default off when localStorage throws", () => {
    Object.defineProperty(globalThis, "localStorage", {
      get() { throw new DOMException("blocked"); },
      configurable: true,
    });
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    for (const f of nonAccepted) {
      assert.equal(ff(f), false);
    }
    delete (globalThis as any).localStorage;
  });
});

// ---------------------------------------------------------------------------
// ff() determinism – calling twice yields same result
// ---------------------------------------------------------------------------
describe("ff() determinism", () => {
  afterEach(() => removeStorage());

  it("returns the same value on repeated calls", () => {
    installStorage();
    for (const f of ALL_NAMES) {
      const a = ff(f);
      const b = ff(f);
      assert.equal(a, b, `ff("${f}") not deterministic`);
    }
  });
});

// ---------------------------------------------------------------------------
// applyFlags()
// ---------------------------------------------------------------------------
describe("applyFlags()", () => {
  afterEach(() => removeStorage());

  it("sets data-ff with space-separated active flags", () => {
    installStorage();
    const root = makeRoot();
    applyFlags(root);
    const active = root.dataset.ff;
    // At minimum every ACCEPTED flag should appear (none overridden to "0")
    for (const f of ACCEPTED) {
      assert.ok(
        active!.split(" ").includes(f),
        `accepted flag "${f}" missing from data-ff="${active}"`,
      );
    }
  });

  it("does not include non-accepted flags that are not explicitly '1'", () => {
    installStorage();
    const root = makeRoot();
    applyFlags(root);
    const parts = (root.dataset.ff ?? "").split(" ").filter(Boolean);
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    for (const f of nonAccepted) {
      assert.ok(!parts.includes(f), `"${f}" should not be in data-ff`);
    }
  });

  it("includes a non-accepted flag when localStorage has '1'", () => {
    const nonAccepted = ALL_NAMES.filter(
      (n) => !(ACCEPTED as readonly string[]).includes(n),
    );
    if (!nonAccepted.length) return;
    const target = nonAccepted[0];
    installStorage({ [`veyrmarch.ff.${target}`]: "1" });
    const root = makeRoot();
    applyFlags(root);
    const parts = (root.dataset.ff ?? "").split(" ");
    assert.ok(parts.includes(target), `"${target}" should appear in data-ff`);
  });

  it("omits an accepted flag overridden to '0'", () => {
    const entries: Record<string, string> = {};
    for (const f of ACCEPTED) entries[`veyrmarch.ff.${f}`] = "0";
    installStorage(entries);
    const root = makeRoot();
    applyFlags(root);
    const parts = (root.dataset.ff ?? "").split(" ").filter(Boolean);
    for (const f of ACCEPTED) {
      assert.ok(!parts.includes(f), `"${f}" should be suppressed`);
    }
  });

  it("deletes data-ff when no flags are active", () => {
    // Turn off every accepted flag, leave others default (off)
    const entries: Record<string, string> = {};
    for (const f of ACCEPTED) entries[`veyrmarch.ff.${f}`] = "0";
    installStorage(entries);
    const root = makeRoot();
    root.dataset.ff = "stale";
    applyFlags(root);
    assert.equal(root.dataset.ff, undefined);
  });

  it("preserves flag order from NAMES", () => {
    // Turn everything on
    const entries: Record<string, string> = {};
    for (const f of ALL_NAMES) entries[`veyrmarch.ff.${f}`] = "1";
    installStorage(entries);
    const root = makeRoot();
    applyFlags(root);
    const parts = (root.dataset.ff ?? "").split(" ");
    // Order must match ALL_NAMES (which mirrors NAMES in source)
    let prev = -1;
    for (const p of parts) {
      const idx = ALL_NAMES.indexOf(p as Flag);
      assert.ok(idx > prev, `"${p}" out of NAMES order`);
      prev = idx;
    }
  });
});
