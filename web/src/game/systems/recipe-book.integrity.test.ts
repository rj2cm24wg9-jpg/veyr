import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pieceKey, learn, known, learntLine } from "./recipe-book.ts";
import type { Learnable } from "./recipe-book.ts";
import type { Codex } from "../data/codex.ts";

/* ------------------------------------------------------------------ */
/*  Helper: minimal Codex with optional preset rc                     */
/* ------------------------------------------------------------------ */
function freshCodex(rc?: string[]): Codex {
  const c: Codex = {} as Codex;
  if (rc) c.rc = rc;
  return c;
}

const hasAll = () => true;
const hasNone = () => false;
const hasSet = (ids: Set<string>) => (id: string) => ids.has(id);

/* ================================================================== */
/*  pieceKey                                                          */
/* ================================================================== */
describe("pieceKey", () => {
  it("prefixes with 'piece:'", () => {
    assert.equal(pieceKey("wall"), "piece:wall");
  });

  it("returns distinct keys for distinct kinds", () => {
    assert.notEqual(pieceKey("floor"), pieceKey("roof"));
  });

  it("does not collide with a plain recipe key of the same name", () => {
    const kind = "campfire";
    assert.notEqual(pieceKey(kind), kind);
  });

  it("handles empty string without throwing", () => {
    assert.equal(pieceKey(""), "piece:");
  });
});

/* ================================================================== */
/*  learn                                                             */
/* ================================================================== */
describe("learn", () => {
  it("returns empty array when entries list is empty", () => {
    const codex = freshCodex();
    assert.deepEqual(learn(codex, [], hasAll), []);
  });

  it("learns an entry when all ingredients are in hand", () => {
    const codex = freshCodex();
    const entries: Learnable[] = [{ key: "sword", needs: ["iron", "wood"] }];
    const result = learn(codex, entries, hasSet(new Set(["iron", "wood"])));
    assert.deepEqual(result, ["sword"]);
  });

  it("does NOT learn an entry when some ingredients are missing", () => {
    const codex = freshCodex();
    const entries: Learnable[] = [{ key: "sword", needs: ["iron", "wood"] }];
    const result = learn(codex, entries, hasSet(new Set(["iron"])));
    assert.deepEqual(result, []);
  });

  it("skips entries with empty needs array (nothing to discover)", () => {
    const codex = freshCodex();
    const entries: Learnable[] = [{ key: "bare_hands", needs: [] }];
    const result = learn(codex, entries, hasAll);
    assert.deepEqual(result, []);
    assert.equal(codex.rc, undefined);
  });

  it("does not duplicate already-known keys", () => {
    const codex = freshCodex(["sword"]);
    const entries: Learnable[] = [{ key: "sword", needs: ["iron"] }];
    const result = learn(codex, entries, hasAll);
    assert.deepEqual(result, []);
    // rc unchanged (no write)
    assert.deepEqual(codex.rc, ["sword"]);
  });

  it("persists newly learnt keys into codex.rc", () => {
    const codex = freshCodex();
    learn(codex, [{ key: "axe", needs: ["iron", "stick"] }], hasAll);
    assert.ok(codex.rc);
    assert.ok(codex.rc!.includes("axe"));
  });

  it("accumulates across multiple calls (monotonicity)", () => {
    const codex = freshCodex();
    learn(codex, [{ key: "a", needs: ["x"] }], hasAll);
    learn(codex, [{ key: "b", needs: ["y"] }], hasAll);
    assert.ok(codex.rc!.includes("a"));
    assert.ok(codex.rc!.includes("b"));
  });

  it("learns multiple entries in one call and returns all fresh keys", () => {
    const codex = freshCodex();
    const entries: Learnable[] = [
      { key: "a", needs: ["x"] },
      { key: "b", needs: ["y"] },
      { key: "c", needs: ["z"] },
    ];
    const result = learn(codex, entries, hasAll);
    assert.deepEqual(result, ["a", "b", "c"]);
  });

  it("does not mutate codex.rc when nothing new is learnt", () => {
    const original = ["sword"];
    const codex = freshCodex([...original]);
    learn(codex, [{ key: "sword", needs: ["iron"] }], hasAll);
    assert.deepEqual(codex.rc, original);
  });

  it("preserves previously learnt keys when adding new ones", () => {
    const codex = freshCodex(["old"]);
    learn(codex, [{ key: "new", needs: ["mat"] }], hasAll);
    assert.ok(codex.rc!.includes("old"));
    assert.ok(codex.rc!.includes("new"));
  });

  it("codex.rc is a fresh array each time it is written (no aliasing)", () => {
    const codex = freshCodex();
    learn(codex, [{ key: "a", needs: ["x"] }], hasAll);
    const first = codex.rc;
    learn(codex, [{ key: "b", needs: ["y"] }], hasAll);
    const second = codex.rc;
    assert.notEqual(first, second, "rc should be a new array reference on each write");
  });

  it("handles generator/iterable for entries (not just arrays)", () => {
    const codex = freshCodex();
    function* gen(): Generator<Learnable> {
      yield { key: "g1", needs: ["a"] };
      yield { key: "g2", needs: ["b"] };
    }
    const result = learn(codex, gen(), hasAll);
    assert.deepEqual(result, ["g1", "g2"]);
  });
});

/* ================================================================== */
/*  known                                                             */
/* ================================================================== */
describe("known", () => {
  it("returns true for entries with empty needs (always known)", () => {
    const codex = freshCodex();
    assert.equal(known(codex, { key: "punch", needs: [] }), true);
  });

  it("returns false for unlearnt entry with non-empty needs", () => {
    const codex = freshCodex();
    assert.equal(known(codex, { key: "sword", needs: ["iron"] }), false);
  });

  it("returns true for entry present in codex.rc", () => {
    const codex = freshCodex(["sword"]);
    assert.equal(known(codex, { key: "sword", needs: ["iron"] }), true);
  });

  it("returns false when codex.rc exists but does not contain the key", () => {
    const codex = freshCodex(["axe"]);
    assert.equal(known(codex, { key: "sword", needs: ["iron"] }), false);
  });

  it("round-trip: learn then known returns true", () => {
    const codex = freshCodex();
    learn(codex, [{ key: "bow", needs: ["string", "wood"] }], hasAll);
    assert.equal(known(codex, { key: "bow", needs: ["string", "wood"] }), true);
  });
});

/* ================================================================== */
/*  learntLine                                                        */
/* ================================================================== */
describe("learntLine", () => {
  it("returns null for empty array", () => {
    assert.equal(learntLine([]), null);
  });

  it("returns singular form for one name", () => {
    const line = learntLine(["Iron Sword"]);
    assert.ok(line);
    assert.ok(line!.includes("Iron Sword"));
    assert.match(line!, /^New recipe:/);
  });

  it("returns comma-separated list for 2-3 names", () => {
    const line = learntLine(["A", "B"]);
    assert.ok(line);
    assert.ok(line!.includes("A"));
    assert.ok(line!.includes("B"));
    assert.match(line!, /^New recipes:/);
  });

  it("returns comma-separated list for exactly 3 names", () => {
    const line = learntLine(["A", "B", "C"]);
    assert.ok(line);
    assert.match(line!, /^New recipes:/);
    assert.ok(line!.includes("A"));
    assert.ok(line!.includes("C"));
  });

  it("returns count form for more than 3 names", () => {
    const line = learntLine(["A", "B", "C", "D"]);
    assert.ok(line);
    assert.match(line!, /^4 new recipes/);
  });

  it("count form scales with input length", () => {
    const names = Array.from({ length: 10 }, (_, i) => `r${i}`);
    const line = learntLine(names);
    assert.ok(line);
    assert.match(line!, /^10 new recipes/);
  });

  it("boundary: exactly 4 names triggers count form, not list", () => {
    const line = learntLine(["A", "B", "C", "D"]);
    assert.ok(line);
    assert.ok(!line!.startsWith("New recipes:"), "should use count form at 4");
  });
});
