import { describe, test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  HUD_TEXT_SIZES,
  HUD_TEXT_LABEL,
  parseHudText,
  hudText,
  applyHudText,
  setHudText,
} from "./hudText.ts";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Minimal Root stub matching the `Root` type used by applyHudText / setHudText. */
function fakeRoot(): { dataset: Record<string, string | undefined> } {
  return { dataset: {} };
}

/** Minimal localStorage stub. */
function fakeStorage(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (_i: number) => null,
  } as Storage;
}

function installStorage(storage: Storage) {
  (globalThis as any).localStorage = storage;
}

function removeStorage() {
  delete (globalThis as any).localStorage;
}

// ---------------------------------------------------------------------------
// HUD_TEXT_SIZES constant
// ---------------------------------------------------------------------------

describe("HUD_TEXT_SIZES", () => {
  test("is a readonly tuple with at least two entries", () => {
    assert.ok(Array.isArray(HUD_TEXT_SIZES));
    assert.ok(HUD_TEXT_SIZES.length >= 2);
  });

  test("contains exactly three known sizes in order", () => {
    assert.deepStrictEqual([...HUD_TEXT_SIZES], ["standard", "large", "largest"]);
  });

  test("first entry is 'standard' (the default)", () => {
    assert.equal(HUD_TEXT_SIZES[0], "standard");
  });

  test("every entry is a non-empty lowercase string", () => {
    for (const s of HUD_TEXT_SIZES) {
      assert.equal(typeof s, "string");
      assert.ok(s.length > 0);
      assert.equal(s, s.toLowerCase());
    }
  });

  test("entries are unique", () => {
    assert.equal(new Set(HUD_TEXT_SIZES).size, HUD_TEXT_SIZES.length);
  });
});

// ---------------------------------------------------------------------------
// HUD_TEXT_LABEL constant
// ---------------------------------------------------------------------------

describe("HUD_TEXT_LABEL", () => {
  test("has exactly one label per size", () => {
    const keys = Object.keys(HUD_TEXT_LABEL);
    assert.equal(keys.length, HUD_TEXT_SIZES.length);
    for (const s of HUD_TEXT_SIZES) {
      assert.ok(s in HUD_TEXT_LABEL);
    }
  });

  test("every label is a non-empty string", () => {
    for (const s of HUD_TEXT_SIZES) {
      const label = HUD_TEXT_LABEL[s];
      assert.equal(typeof label, "string");
      assert.ok(label.length > 0);
    }
  });

  test("labels are unique", () => {
    const labels = Object.values(HUD_TEXT_LABEL);
    assert.equal(new Set(labels).size, labels.length);
  });

  test("label for standard is 'Standard'", () => {
    assert.equal(HUD_TEXT_LABEL.standard, "Standard");
  });
});

// ---------------------------------------------------------------------------
// parseHudText
// ---------------------------------------------------------------------------

describe("parseHudText", () => {
  test("returns each valid size unchanged", () => {
    for (const s of HUD_TEXT_SIZES) {
      assert.equal(parseHudText(s), s);
    }
  });

  test("returns 'standard' for null", () => {
    assert.equal(parseHudText(null), "standard");
  });

  test("returns 'standard' for undefined", () => {
    assert.equal(parseHudText(undefined), "standard");
  });

  test("returns 'standard' for empty string", () => {
    assert.equal(parseHudText(""), "standard");
  });

  test("returns 'standard' for unknown string", () => {
    assert.equal(parseHudText("huge"), "standard");
  });

  test("returns 'standard' for numeric input", () => {
    assert.equal(parseHudText(42), "standard");
  });

  test("returns 'standard' for boolean input", () => {
    assert.equal(parseHudText(true), "standard");
    assert.equal(parseHudText(false), "standard");
  });

  test("returns 'standard' for object input", () => {
    assert.equal(parseHudText({}), "standard");
  });

  test("returns 'standard' for array input", () => {
    assert.equal(parseHudText(["large"]), "standard");
  });

  test("is case-sensitive – uppercase variant falls back", () => {
    assert.equal(parseHudText("Large"), "standard");
    assert.equal(parseHudText("STANDARD"), "standard");
  });

  test("is deterministic – same input always same output", () => {
    for (const input of [null, "large", "nope", 0]) {
      const a = parseHudText(input);
      const b = parseHudText(input);
      assert.equal(a, b);
    }
  });

  test("output is always a member of HUD_TEXT_SIZES", () => {
    const junk = [null, undefined, "", 0, false, "xl", {}, [], "standard", "large", "largest"];
    for (const v of junk) {
      assert.ok((HUD_TEXT_SIZES as readonly string[]).includes(parseHudText(v)));
    }
  });
});

// ---------------------------------------------------------------------------
// hudText (reads localStorage)
// ---------------------------------------------------------------------------

describe("hudText", () => {
  beforeEach(() => removeStorage());

  test("returns 'standard' when localStorage is absent", () => {
    removeStorage();
    assert.equal(hudText(), "standard");
  });

  test("returns stored valid size", () => {
    const storage = fakeStorage();
    installStorage(storage);
    storage.setItem("veyrmarch.hudText", "large");
    assert.equal(hudText(), "large");
  });

  test("returns 'standard' for unknown stored value", () => {
    const storage = fakeStorage();
    installStorage(storage);
    storage.setItem("veyrmarch.hudText", "gigantic");
    assert.equal(hudText(), "standard");
  });

  test("returns 'standard' when key is missing from storage", () => {
    installStorage(fakeStorage());
    assert.equal(hudText(), "standard");
  });

  test("returns 'standard' when localStorage.getItem throws", () => {
    installStorage({
      getItem() { throw new Error("blocked"); },
      setItem() {},
      removeItem() {},
      clear() {},
      length: 0,
      key: () => null,
    } as Storage);
    assert.equal(hudText(), "standard");
  });
});

// ---------------------------------------------------------------------------
// applyHudText
// ---------------------------------------------------------------------------

describe("applyHudText", () => {
  test("sets dataset.hudText for non-standard sizes", () => {
    for (const s of HUD_TEXT_SIZES) {
      if (s === "standard") continue;
      const root = fakeRoot();
      applyHudText(s, root);
      assert.equal(root.dataset.hudText, s);
    }
  });

  test("deletes dataset.hudText for 'standard'", () => {
    const root = fakeRoot();
    root.dataset.hudText = "large";
    applyHudText("standard", root);
    assert.equal(root.dataset.hudText, undefined);
  });

  test("is idempotent – applying same size twice yields same state", () => {
    const root = fakeRoot();
    applyHudText("largest", root);
    const snap1 = { ...root.dataset };
    applyHudText("largest", root);
    const snap2 = { ...root.dataset };
    assert.deepStrictEqual(snap1, snap2);
  });

  test("switching sizes overwrites previous value", () => {
    const root = fakeRoot();
    applyHudText("large", root);
    assert.equal(root.dataset.hudText, "large");
    applyHudText("largest", root);
    assert.equal(root.dataset.hudText, "largest");
  });

  test("switching to standard after non-standard clears attribute", () => {
    const root = fakeRoot();
    applyHudText("largest", root);
    applyHudText("standard", root);
    assert.equal(root.dataset.hudText, undefined);
  });
});

// ---------------------------------------------------------------------------
// setHudText
// ---------------------------------------------------------------------------

describe("setHudText", () => {
  beforeEach(() => removeStorage());

  test("persists non-standard size to localStorage", () => {
    const storage = fakeStorage();
    installStorage(storage);
    const root = fakeRoot();
    setHudText("large", root);
    assert.equal(storage.getItem("veyrmarch.hudText"), "large");
  });

  test("removes key from localStorage for 'standard'", () => {
    const storage = fakeStorage();
    installStorage(storage);
    storage.setItem("veyrmarch.hudText", "large");
    setHudText("standard", fakeRoot());
    assert.equal(storage.getItem("veyrmarch.hudText"), null);
  });

  test("applies size to root element", () => {
    installStorage(fakeStorage());
    const root = fakeRoot();
    setHudText("largest", root);
    assert.equal(root.dataset.hudText, "largest");
  });

  test("applies 'standard' to root (clears attribute)", () => {
    installStorage(fakeStorage());
    const root = fakeRoot();
    root.dataset.hudText = "large";
    setHudText("standard", root);
    assert.equal(root.dataset.hudText, undefined);
  });

  test("still applies size when localStorage throws on setItem", () => {
    installStorage({
      getItem: () => null,
      setItem() { throw new Error("quota"); },
      removeItem() { throw new Error("quota"); },
      clear() {},
      length: 0,
      key: () => null,
    } as Storage);
    const root = fakeRoot();
    setHudText("large", root);
    assert.equal(root.dataset.hudText, "large");
  });

  test("round-trips every valid size through storage", () => {
    const storage = fakeStorage();
    installStorage(storage);
    for (const s of HUD_TEXT_SIZES) {
      setHudText(s, fakeRoot());
      // hudText() should now return the size we just set
      assert.equal(hudText(), s);
    }
  });

  test("setHudText then hudText is consistent for standard", () => {
    installStorage(fakeStorage());
    setHudText("standard", fakeRoot());
    assert.equal(hudText(), "standard");
  });
});
