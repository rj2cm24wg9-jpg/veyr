import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HOME, mayRecall } from "./home.ts";

describe("HOME shape", () => {
  it("has exactly the expected keys", () => {
    const keys = Object.keys(HOME).sort();
    assert.deepStrictEqual(keys, ["id", "name", "x", "z", "zone"]);
  });
});

describe("HOME string values", () => {
  it("id is a non-empty string", () => {
    assert.equal(typeof HOME.id, "string");
    assert.ok(HOME.id.length > 0);
  });

  it("zone is a non-empty string", () => {
    assert.equal(typeof HOME.zone, "string");
    assert.ok(HOME.zone.length > 0);
  });

  it("name is a non-empty string", () => {
    assert.equal(typeof HOME.name, "string");
    assert.ok(HOME.name.length > 0);
  });
});

describe("HOME numeric coordinates", () => {
  it("x is a finite number within world range", () => {
    assert.equal(typeof HOME.x, "number");
    assert.ok(Number.isFinite(HOME.x));
    assert.ok(HOME.x >= -1_000_000 && HOME.x <= 1_000_000);
  });

  it("z is a finite number within world range", () => {
    assert.equal(typeof HOME.z, "number");
    assert.ok(Number.isFinite(HOME.z));
    assert.ok(HOME.z >= -1_000_000 && HOME.z <= 1_000_000);
  });
});

describe("mayRecall truth table", () => {
  it("returns true when combatSeconds <= 0, not pursued, not bossActive", () => {
    assert.equal(mayRecall(0, false, false), true);
  });

  it("returns true when combatSeconds is negative", () => {
    assert.equal(mayRecall(-1, false, false), true);
    assert.equal(mayRecall(-100, false, false), true);
  });

  it("returns false when combatSeconds is positive", () => {
    assert.equal(mayRecall(1, false, false), false);
    assert.equal(mayRecall(0.001, false, false), false);
    assert.equal(mayRecall(999, false, false), false);
  });

  it("returns false when pursued", () => {
    assert.equal(mayRecall(0, true, false), false);
    assert.equal(mayRecall(-5, true, false), false);
  });

  it("returns false when bossActive", () => {
    assert.equal(mayRecall(0, false, true), false);
    assert.equal(mayRecall(-5, false, true), false);
  });

  it("returns false when pursued and bossActive", () => {
    assert.equal(mayRecall(0, true, true), false);
  });

  it("returns false when combatSeconds positive and pursued", () => {
    assert.equal(mayRecall(5, true, false), false);
  });

  it("returns false when combatSeconds positive and bossActive", () => {
    assert.equal(mayRecall(5, false, true), false);
  });

  it("returns false when all conditions are adverse", () => {
    assert.equal(mayRecall(10, true, true), false);
  });

  it("boundary: combatSeconds exactly 0 is allowed", () => {
    assert.equal(mayRecall(0, false, false), true);
  });
});
