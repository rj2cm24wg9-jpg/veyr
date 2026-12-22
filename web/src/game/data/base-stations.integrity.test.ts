import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BASE_STATIONS,
  BASE_STATION_REACH,
  isBaseStation,
  baseStationForPiece,
} from "./base-stations.ts";
import { PLAY_ITEMS } from "./items.ts";

const entries = Object.entries(BASE_STATIONS) as [
  string,
  (typeof BASE_STATIONS)[keyof typeof BASE_STATIONS],
][];

describe("BASE_STATIONS integrity", () => {
  it("has at least one station", () => {
    assert.ok(entries.length > 0);
  });

  it("station ids are non-empty and unique", () => {
    const ids = entries.map(([id]) => id);
    for (const id of ids) assert.ok(id.length > 0, `empty id`);
    assert.equal(new Set(ids).size, ids.length, "duplicate station id");
  });

  it("kinds are non-empty and unique", () => {
    const kinds = entries.map(([, s]) => s.kind);
    for (const k of kinds) assert.ok(k.length > 0, `empty kind`);
    assert.equal(new Set(kinds).size, kinds.length, "duplicate kind");
  });

  it("names are non-empty and unique", () => {
    const names = entries.map(([, s]) => s.name);
    for (const n of names) assert.ok(n.length > 0, `empty name`);
    assert.equal(new Set(names).size, names.length, "duplicate name");
  });

  for (const [id, station] of entries) {
    describe(`station ${id}`, () => {
      for (const listKey of ["cost", "upgrade"] as const) {
        describe(listKey, () => {
          const list = station[listKey];

          it("is non-empty", () => {
            assert.ok(list.length > 0);
          });

          it("entries are valid [itemId, qty] pairs", () => {
            for (const entry of list) {
              assert.equal(entry.length, 2, `expected tuple of length 2`);
              const [itemId, qty] = entry;
              assert.equal(typeof itemId, "string");
              assert.ok(
                Object.hasOwn(PLAY_ITEMS, itemId),
                `unknown item "${itemId}"`,
              );
              assert.equal(typeof qty, "number");
              assert.ok(Number.isInteger(qty), `qty not integer: ${qty}`);
              assert.ok(qty > 0, `qty not positive: ${qty}`);
            }
          });

          it("has no duplicate items", () => {
            const ids = list.map(([itemId]) => itemId);
            assert.equal(
              new Set(ids).size,
              ids.length,
              `duplicate item in ${listKey}`,
            );
          });
        });
      }
    });
  }
});

describe("BASE_STATION_REACH", () => {
  it("is a finite positive number", () => {
    assert.equal(typeof BASE_STATION_REACH, "number");
    assert.ok(Number.isFinite(BASE_STATION_REACH));
    assert.ok(BASE_STATION_REACH > 0);
  });
});

describe("isBaseStation", () => {
  it("returns true for every key", () => {
    for (const [id] of entries) {
      assert.equal(isBaseStation(id), true, `expected true for "${id}"`);
    }
  });

  it("returns false for unknown / empty strings", () => {
    assert.equal(isBaseStation(""), false);
    assert.equal(isBaseStation("nonexistent_station_xyz"), false);
    assert.equal(isBaseStation("base_"), false);
  });
});

describe("baseStationForPiece", () => {
  it("returns matching station for each kind", () => {
    for (const [, station] of entries) {
      const found = baseStationForPiece(station.kind);
      assert.ok(found, `no station found for kind "${station.kind}"`);
      assert.equal(found.kind, station.kind);
      assert.equal(found.name, station.name);
    }
  });

  it("returns undefined for unknown kind", () => {
    assert.equal(baseStationForPiece("nonexistent_kind_xyz"), undefined);
  });
});
