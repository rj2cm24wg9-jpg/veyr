import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  DOG_TRUST_THRESHOLD,
  trustState,
  feedCompanion,
  canFollow,
  commandCompanion,
  type CompanionSave,
} from "./companion.ts";

import { HOME, mayRecall } from "./home.ts";
import { ZONES } from "./zones.ts";

import {
  BASE_STATIONS,
  BASE_STATION_REACH,
  isBaseStation,
  baseStationForPiece,
  type BaseStation,
} from "./base-stations.ts";

import { PLAY_ITEMS } from "./items.ts";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function makeSave(trust: number, mode: "stay" | "follow" = "stay"): CompanionSave {
  return { species: "dog", seed: 1, trust, mode };
}

// ---------------------------------------------------------------------------
// (1) companion
// ---------------------------------------------------------------------------

describe("companion", () => {
  it("DOG_TRUST_THRESHOLD is a positive small integer", () => {
    assert.equal(typeof DOG_TRUST_THRESHOLD, "number");
    assert.ok(Number.isInteger(DOG_TRUST_THRESHOLD));
    assert.ok(DOG_TRUST_THRESHOLD > 0);
    assert.ok(DOG_TRUST_THRESHOLD <= 20);
  });

  describe("trustState boundaries", () => {
    it("0 → stray", () => assert.equal(trustState(0), "stray"));
    it("negative → stray", () => assert.equal(trustState(-5), "stray"));

    it("1..threshold-1 → warming", () => {
      for (let t = 1; t < DOG_TRUST_THRESHOLD; t++) {
        assert.equal(trustState(t), "warming", `trust=${t}`);
      }
    });

    it("threshold → trusted", () => {
      assert.equal(trustState(DOG_TRUST_THRESHOLD), "trusted");
    });

    it("above threshold → trusted", () => {
      assert.equal(trustState(DOG_TRUST_THRESHOLD + 10), "trusted");
    });
  });

  describe("feedCompanion", () => {
    it("increments trust by 1", () => {
      const before = makeSave(0);
      const after = feedCompanion(before);
      assert.equal(after.trust, 1);
    });

    it("caps at threshold", () => {
      const before = makeSave(DOG_TRUST_THRESHOLD);
      const after = feedCompanion(before);
      assert.equal(after.trust, DOG_TRUST_THRESHOLD);
    });

    it("does not mutate input", () => {
      const before = makeSave(1);
      feedCompanion(before);
      assert.equal(before.trust, 1);
    });
  });

  describe("canFollow", () => {
    it("false when not trusted", () => {
      assert.equal(canFollow(makeSave(0)), false);
      assert.equal(canFollow(makeSave(DOG_TRUST_THRESHOLD - 1)), false);
    });

    it("true when trusted", () => {
      assert.equal(canFollow(makeSave(DOG_TRUST_THRESHOLD)), true);
      assert.equal(canFollow(makeSave(DOG_TRUST_THRESHOLD + 5)), true);
    });
  });

  describe("commandCompanion", () => {
    it("refuses follow before trusted, returns same mode", () => {
      const before = makeSave(0, "stay");
      const after = commandCompanion(before, "follow");
      assert.equal(after.mode, "stay");
    });

    it("allows stay always (even untrusted)", () => {
      const before = makeSave(0, "follow");
      const after = commandCompanion(before, "stay");
      assert.equal(after.mode, "stay");
    });

    it("allows follow when trusted", () => {
      const before = makeSave(DOG_TRUST_THRESHOLD, "stay");
      const after = commandCompanion(before, "follow");
      assert.equal(after.mode, "follow");
    });

    it("allows stay when trusted", () => {
      const before = makeSave(DOG_TRUST_THRESHOLD, "follow");
      const after = commandCompanion(before, "stay");
      assert.equal(after.mode, "stay");
    });
  });
});

// ---------------------------------------------------------------------------
// (2) home
// ---------------------------------------------------------------------------

describe("home", () => {
  it("HOME.id is non-empty", () => {
    assert.ok(HOME.id.length > 0);
  });

  it("HOME.name is non-empty", () => {
    assert.ok(HOME.name.length > 0);
  });

  it("HOME.zone resolves in ZONES", () => {
    assert.ok(HOME.zone in ZONES);
  });

  it("HOME.x and HOME.z are finite numbers", () => {
    assert.equal(typeof HOME.x, "number");
    assert.equal(typeof HOME.z, "number");
    assert.ok(Number.isFinite(HOME.x));
    assert.ok(Number.isFinite(HOME.z));
  });

  it("HOME zone is not indoor", () => {
    const zone = ZONES[HOME.zone as keyof typeof ZONES];
    assert.equal(zone.indoor, false);
  });

  describe("mayRecall truth table", () => {
    const cases: [number, boolean, boolean, boolean][] = [
      //  combatSeconds, pursued, bossActive, expected
      [0, false, false, true],
      [-1, false, false, true],
      [1, false, false, false],
      [0, true, false, false],
      [0, false, true, false],
      [0, true, true, false],
      [1, true, false, false],
      [1, false, true, false],
      [1, true, true, false],
    ];

    for (const [combat, pursued, boss, expected] of cases) {
      it(`combat=${combat} pursued=${pursued} boss=${boss} → ${expected}`, () => {
        assert.equal(mayRecall(combat, pursued, boss), expected);
      });
    }
  });
});

// ---------------------------------------------------------------------------
// (3) base-stations
// ---------------------------------------------------------------------------

describe("base-stations", () => {
  const ids = Object.keys(BASE_STATIONS) as BaseStation[];
  const entries = Object.entries(BASE_STATIONS) as [BaseStation, (typeof BASE_STATIONS)[BaseStation]][];

  it("station ids are unique and non-empty", () => {
    assert.ok(ids.length > 0);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(id.length > 0, `empty id`);
  });

  it("station kinds are unique and non-empty", () => {
    const kinds = entries.map(([, s]) => s.kind);
    assert.equal(new Set(kinds).size, kinds.length, "duplicate kind");
    for (const k of kinds) assert.ok(k.length > 0, "empty kind");
  });

  it("station names are unique and non-empty", () => {
    const names = entries.map(([, s]) => s.name);
    assert.equal(new Set(names).size, names.length, "duplicate name");
    for (const n of names) assert.ok(n.length > 0, "empty name");
  });

  for (const [id, station] of entries) {
    describe(`${id} cost`, () => {
      const list = station.cost;

      it("is a non-empty list", () => {
        assert.ok(list.length > 0);
      });

      it("item ids resolve in PLAY_ITEMS and quantities are positive integers", () => {
        for (const [itemId, qty] of list) {
          assert.ok(itemId in PLAY_ITEMS, `${itemId} not in PLAY_ITEMS`);
          assert.ok(Number.isInteger(qty) && qty > 0, `bad qty ${qty} for ${itemId}`);
        }
      });

      it("no duplicate item id within cost", () => {
        const itemIds = list.map(([i]) => i);
        assert.equal(new Set(itemIds).size, itemIds.length, "duplicate in cost");
      });
    });

    describe(`${id} upgrade`, () => {
      const list = station.upgrade;

      it("is a non-empty list", () => {
        assert.ok(list.length > 0);
      });

      it("item ids resolve in PLAY_ITEMS and quantities are positive integers", () => {
        for (const [itemId, qty] of list) {
          assert.ok(itemId in PLAY_ITEMS, `${itemId} not in PLAY_ITEMS`);
          assert.ok(Number.isInteger(qty) && qty > 0, `bad qty ${qty} for ${itemId}`);
        }
      });

      it("no duplicate item id within upgrade", () => {
        const itemIds = list.map(([i]) => i);
        assert.equal(new Set(itemIds).size, itemIds.length, "duplicate in upgrade");
      });
    });

    it(`${id} cost and upgrade lists differ`, () => {
      const costKey = station.cost.map(([i, n]) => `${i}:${n}`).join(",");
      const upgradeKey = station.upgrade.map(([i, n]) => `${i}:${n}`).join(",");
      assert.notEqual(costKey, upgradeKey);
    });
  }

  it("BASE_STATION_REACH is positive and under 10", () => {
    assert.ok(BASE_STATION_REACH > 0);
    assert.ok(BASE_STATION_REACH < 10);
  });

  it("isBaseStation returns true for every id", () => {
    for (const id of ids) {
      assert.equal(isBaseStation(id), true, `${id}`);
    }
  });

  it("isBaseStation returns false for junk and empty", () => {
    assert.equal(isBaseStation(""), false);
    assert.equal(isBaseStation("not_a_station"), false);
    assert.equal(isBaseStation("base_"), false);
  });

  it("baseStationForPiece round-trips every kind", () => {
    for (const [, station] of entries) {
      const found = baseStationForPiece(station.kind);
      assert.ok(found, `no station for kind ${station.kind}`);
      assert.equal(found!.kind, station.kind);
    }
  });

  it("baseStationForPiece returns undefined for junk", () => {
    assert.equal(baseStationForPiece("nonexistent_kind"), undefined);
    assert.equal(baseStationForPiece(""), undefined);
  });
});
