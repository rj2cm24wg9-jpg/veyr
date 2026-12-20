import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

import { SPECIES, HARVEST, type Species } from "./species.ts";
import {
  roll,
  onHarvest,
  emitHarvest,
  Carcasses,
  type HarvestEvent,
  type Stack,
} from "./harvest.ts";

/* ------------------------------------------------------------------ */
/*  HARVEST table data integrity                                       */
/* ------------------------------------------------------------------ */
describe("HARVEST table", () => {
  it("has an entry for every species in SPECIES", () => {
    for (const sp of SPECIES) {
      assert.ok(HARVEST[sp], `missing HARVEST entry for "${sp}"`);
    }
  });

  it("has no extra keys beyond SPECIES", () => {
    const extra = Object.keys(HARVEST).filter(
      (k) => !(SPECIES as readonly string[]).includes(k),
    );
    assert.deepStrictEqual(extra, []);
  });

  it("keeps is finite and positive for every species", () => {
    for (const sp of SPECIES) {
      const { keeps } = HARVEST[sp];
      assert.ok(Number.isFinite(keeps), `${sp}.keeps not finite`);
      assert.ok(keeps > 0, `${sp}.keeps must be > 0`);
    }
  });

  it("verb is a non-empty string for every species", () => {
    for (const sp of SPECIES) {
      const { verb } = HARVEST[sp];
      assert.equal(typeof verb, "string");
      assert.ok(verb.length > 0, `${sp}.verb is empty`);
    }
  });
});

/* ------------------------------------------------------------------ */
/*  roll()                                                             */
/* ------------------------------------------------------------------ */
describe("roll()", () => {
  it("returns nothing for an empty table", () => {
    assert.deepStrictEqual(roll([], Math.random), []);
  });

  it("includes items whose chance exceeds the roll", () => {
    const table: [string, number, number][] = [["mat_meat", 3, 1.0]];
    const stacks = roll(table, () => 0.5);
    assert.equal(stacks.length, 1);
    assert.deepStrictEqual(stacks[0], { id: "mat_meat", n: 3 });
  });

  it("excludes items whose chance is 0", () => {
    const table: [string, number, number][] = [["mat_bone", 1, 0]];
    assert.deepStrictEqual(roll(table, () => 0.0), []);
  });

  it("respects per-item chance independently", () => {
    const table: [string, number, number][] = [
      ["a", 1, 0.3],
      ["b", 2, 0.8],
    ];
    // rand returns 0.5: a (0.5 < 0.3 false) excluded, b (0.5 < 0.8 true) included
    const stacks = roll(table, () => 0.5);
    assert.equal(stacks.length, 1);
    assert.equal(stacks[0].id, "b");
  });

  it("preserves stack counts from the table", () => {
    const table: [string, number, number][] = [["x", 7, 1]];
    assert.equal(roll(table, () => 0)[0].n, 7);
  });
});

/* ------------------------------------------------------------------ */
/*  onHarvest / emitHarvest                                            */
/* ------------------------------------------------------------------ */
describe("onHarvest / emitHarvest", () => {
  const event: HarvestEvent = {
    key: "d-1",
    species: "deer",
    stacks: [{ id: "mat_meat", n: 2 }],
    how: "dress",
  };

  it("delivers events to a subscribed listener", () => {
    const received: HarvestEvent[] = [];
    const unsub = onHarvest((e) => received.push(e));
    emitHarvest(event);
    unsub();
    assert.equal(received.length, 1);
    assert.deepStrictEqual(received[0], event);
  });

  it("stops delivering after unsubscribe", () => {
    const received: HarvestEvent[] = [];
    const unsub = onHarvest((e) => received.push(e));
    unsub();
    emitHarvest(event);
    assert.equal(received.length, 0);
  });

  it("a throwing listener does not prevent others from receiving", () => {
    const received: HarvestEvent[] = [];
    const unsub1 = onHarvest(() => {
      throw new Error("boom");
    });
    const unsub2 = onHarvest((e) => received.push(e));
    emitHarvest(event);
    unsub1();
    unsub2();
    assert.equal(received.length, 1);
  });
});

/* ------------------------------------------------------------------ */
/*  Carcasses state machine                                            */
/* ------------------------------------------------------------------ */
describe("Carcasses", () => {
  let c: Carcasses;
  const sp: Species = "deer";
  const keeps = HARVEST[sp].keeps;

  beforeEach(() => {
    c = new Carcasses();
  });

  it("fall registers a fresh carcass", () => {
    c.fall("k1", sp, 0, true);
    assert.equal(c.state("k1"), "fresh");
    assert.equal(c.species("k1"), sp);
  });

  it("state/species return null for unknown keys", () => {
    assert.equal(c.state("nope"), null);
    assert.equal(c.species("nope"), null);
  });

  it("ready is true within keeps window", () => {
    c.fall("k1", sp, 0, true);
    assert.ok(c.ready("k1", keeps - 1));
  });

  it("ready is false after keeps expires", () => {
    c.fall("k1", sp, 0, true);
    assert.ok(!c.ready("k1", keeps + 1));
  });

  it("begin transitions fresh → pending and returns true once", () => {
    c.fall("k1", sp, 0, true);
    assert.ok(c.begin("k1", 1));
    assert.equal(c.state("k1"), "pending");
    // second begin is rejected
    assert.ok(!c.begin("k1", 1));
  });

  it("begin rejects an expired carcass (non-spoil mode)", () => {
    c.fall("k1", sp, 0, true);
    assert.ok(!c.begin("k1", keeps + 1, false));
    assert.equal(c.state("k1"), "fresh"); // unchanged
  });

  it("begin with spoil=true ignores the keeps window", () => {
    c.fall("k1", sp, 0, true);
    assert.ok(c.begin("k1", keeps + 100, true));
    assert.equal(c.state("k1"), "pending");
  });

  it("settle(ok=true) → taken", () => {
    c.fall("k1", sp, 0, true);
    c.begin("k1", 1);
    c.settle("k1", true);
    assert.equal(c.state("k1"), "taken");
  });

  it("settle(ok=false) → back to fresh", () => {
    c.fall("k1", sp, 0, true);
    c.begin("k1", 1);
    c.settle("k1", false);
    assert.equal(c.state("k1"), "fresh");
  });

  it("taken() marks a carcass as taken regardless of current state", () => {
    c.fall("k1", sp, 0, false);
    c.taken("k1");
    assert.equal(c.state("k1"), "taken");
  });

  it("spoil returns only keys where mine=true and past keeps", () => {
    c.fall("mine", sp, 0, true);
    c.fall("theirs", sp, 0, false);
    const spoiled = c.spoil(keeps + 1);
    assert.deepStrictEqual(spoiled, ["mine"]);
    // "theirs" was marked spoiled internally
    assert.equal(c.state("theirs"), "spoiled");
    // "mine" stays fresh (caller is expected to begin+settle it)
    assert.equal(c.state("mine"), "fresh");
  });

  it("forfeit marks non-taken carcasses as spoiled", () => {
    c.fall("k1", sp, 0, false);
    c.forfeit("k1");
    assert.equal(c.state("k1"), "spoiled");
  });

  it("forfeit does not overwrite taken", () => {
    c.fall("k1", sp, 0, false);
    c.taken("k1");
    c.forfeit("k1");
    assert.equal(c.state("k1"), "taken");
  });

  it("done is true for taken and spoiled", () => {
    c.fall("a", sp, 0, true);
    c.taken("a");
    c.fall("b", sp, 0, false);
    c.forfeit("b");
    assert.ok(c.done("a"));
    assert.ok(c.done("b"));
  });

  it("done is false for fresh and pending", () => {
    c.fall("a", sp, 0, true);
    assert.ok(!c.done("a"));
    c.begin("a", 1);
    assert.ok(!c.done("a"));
  });

  it("clear removes the carcass entirely", () => {
    c.fall("k1", sp, 0, true);
    c.clear("k1");
    assert.equal(c.state("k1"), null);
    assert.equal(c.size, 0);
  });

  it("claimHunter sets mine on an existing carcass", () => {
    c.fall("k1", sp, 0, false);
    c.claimHunter("k1");
    // now spoil should return it
    const spoiled = c.spoil(keeps + 1);
    assert.deepStrictEqual(spoiled, ["k1"]);
  });

  it("size tracks the number of tracked carcasses", () => {
    assert.equal(c.size, 0);
    c.fall("a", sp, 0, true);
    c.fall("b", "rabbit", 0, false);
    assert.equal(c.size, 2);
    c.clear("a");
    assert.equal(c.size, 1);
  });

  it("fall does not overwrite a non-fresh carcass", () => {
    c.fall("k1", sp, 0, true);
    c.taken("k1");
    c.fall("k1", sp, 100, false);
    assert.equal(c.state("k1"), "taken");
  });
});
