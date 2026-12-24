import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ZONES, ZONE_IDS, zoneAt, toWorld, toLocal,
  PORTALS, SHRINES, STATIONS, STATION_NAMES, STATION_SLACK,
  type ZoneId, type Station,
} from "./zones.ts";
import { BURGER_GATE } from "../world/burgerPlaces.ts";
import { CAVE_IDS } from "./caves.ts";

describe("ZONES definitions", () => {
  it("ZONE_IDS and CAVE_IDS together match ZONES keys", () => {
    // ZONES holds the lands (ZONE_IDS) and the caves under them (CAVE_IDS), each zone exactly once
    assert.deepStrictEqual([...ZONE_IDS, ...CAVE_IDS].sort(), Object.keys(ZONES).sort());
  });

  it("each def.id equals its key", () => {
    for (const [k, def] of Object.entries(ZONES)) {
      assert.equal(def.id, k, `${k}.id`);
    }
  });

  it("name, sub and music are non-empty strings", () => {
    for (const def of Object.values(ZONES)) {
      assert.ok(def.name.length > 0, `${def.id}.name`);
      assert.ok(def.sub.length > 0, `${def.id}.sub`);
      assert.ok(def.music.length > 0, `${def.id}.music`);
    }
  });

  it("level is a positive integer", () => {
    for (const def of Object.values(ZONES)) {
      assert.ok(Number.isInteger(def.level) && def.level > 0, `${def.id}.level`);
    }
  });

  it("bounds are finite with min < max", () => {
    for (const def of Object.values(ZONES)) {
      const b = def.bounds;
      assert.ok(Number.isFinite(b.minX) && Number.isFinite(b.maxX), `${def.id} x finite`);
      assert.ok(Number.isFinite(b.minZ) && Number.isFinite(b.maxZ), `${def.id} z finite`);
      assert.ok(b.minX < b.maxX, `${def.id} minX < maxX`);
      assert.ok(b.minZ < b.maxZ, `${def.id} minZ < maxZ`);
    }
  });

  it("ox values are unique", () => {
    const oxes = Object.values(ZONES).map((d) => d.ox);
    assert.equal(new Set(oxes).size, oxes.length);
  });

  it("zone world-x ranges do not overlap", () => {
    const ranges = Object.values(ZONES).map((d) => ({
      id: d.id,
      lo: d.ox + d.bounds.minX,
      hi: d.ox + d.bounds.maxX,
    }));
    ranges.sort((a, b) => a.lo - b.lo);
    for (let i = 1; i < ranges.length; i++) {
      assert.ok(
        ranges[i].lo > ranges[i - 1].hi,
        `${ranges[i - 1].id} hi ${ranges[i - 1].hi} overlaps ${ranges[i].id} lo ${ranges[i].lo}`,
      );
    }
  });
});

describe("zoneAt / toWorld / toLocal", () => {
  it("zoneAt returns each zone at its ox", () => {
    for (const def of Object.values(ZONES)) {
      assert.equal(zoneAt(def.ox), def.id, `zoneAt(${def.ox})`);
    }
  });

  it("toWorld and toLocal round-trip", () => {
    for (const id of ZONE_IDS) {
      const lx = 5, lz = 10;
      const w = toWorld(id, lx, lz);
      const l = toLocal(id, w.x, w.z);
      assert.equal(l.x, lx, `${id} x round-trip`);
      assert.equal(l.z, lz, `${id} z round-trip`);
    }
  });
});

describe("PORTALS", () => {
  it("ids are unique", () => {
    const ids = PORTALS.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("from and to reference valid zones", () => {
    for (const p of PORTALS) {
      assert.ok(p.from in ZONES, `${p.id}.from "${p.from}"`);
      assert.ok(p.to in ZONES, `${p.id}.to "${p.to}"`);
    }
  });

  it("source coordinates are finite and inside from-zone bounds", () => {
    for (const p of PORTALS) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), `${p.id} finite`);
      const b = ZONES[p.from].bounds;
      assert.ok(p.x >= b.minX && p.x <= b.maxX, `${p.id} x ${p.x} in [${b.minX},${b.maxX}]`);
      assert.ok(p.z >= b.minZ && p.z <= b.maxZ, `${p.id} z ${p.z} in [${b.minZ},${b.maxZ}]`);
    }
  });

  it("arrival coordinates are finite and inside to-zone bounds", () => {
    for (const p of PORTALS) {
      assert.ok(Number.isFinite(p.tx) && Number.isFinite(p.tz), `${p.id} arrival finite`);
      const b = ZONES[p.to].bounds;
      assert.ok(p.tx >= b.minX && p.tx <= b.maxX, `${p.id} tx ${p.tx} in [${b.minX},${b.maxX}]`);
      assert.ok(p.tz >= b.minZ && p.tz <= b.maxZ, `${p.id} tz ${p.tz} in [${b.minZ},${b.maxZ}]`);
    }
  });

  it("labels are non-empty", () => {
    for (const p of PORTALS) {
      assert.ok(p.label.length > 0, `${p.id}.label`);
    }
  });

  it("radius is positive and finite", () => {
    for (const p of PORTALS) {
      assert.ok(Number.isFinite(p.r) && p.r > 0, `${p.id}.r`);
    }
  });
});

describe("SHRINES", () => {
  it("ids are unique", () => {
    const ids = SHRINES.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("zone references are valid", () => {
    for (const s of SHRINES) {
      assert.ok(s.zone in ZONES, `${s.id}.zone "${s.zone}"`);
    }
  });

  it("coordinates are finite and inside zone bounds", () => {
    for (const s of SHRINES) {
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z), `${s.id} finite`);
      const b = ZONES[s.zone].bounds;
      assert.ok(s.x >= b.minX && s.x <= b.maxX, `${s.id} x ${s.x} in [${b.minX},${b.maxX}]`);
      assert.ok(s.z >= b.minZ && s.z <= b.maxZ, `${s.id} z ${s.z} in [${b.minZ},${b.maxZ}]`);
    }
  });

  it("names are non-empty", () => {
    for (const s of SHRINES) {
      assert.ok(s.name.length > 0, `${s.id}.name`);
    }
  });
});

describe("STATIONS", () => {
  it("ids are unique", () => {
    const ids = STATIONS.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("zone references are valid", () => {
    for (const s of STATIONS) {
      assert.ok(s.zone in ZONES, `${s.id}.zone "${s.zone}"`);
    }
  });

  it("coordinates are finite and inside zone bounds", () => {
    for (const s of STATIONS) {
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z), `${s.id} finite`);
      const b = ZONES[s.zone].bounds;
      assert.ok(s.x >= b.minX && s.x <= b.maxX, `${s.id} x ${s.x} in [${b.minX},${b.maxX}]`);
      assert.ok(s.z >= b.minZ && s.z <= b.maxZ, `${s.id} z ${s.z} in [${b.minZ},${b.maxZ}]`);
    }
  });

  it("kind exists in STATION_NAMES", () => {
    for (const s of STATIONS) {
      assert.ok(s.kind in STATION_NAMES, `${s.id}.kind "${s.kind}"`);
    }
  });

  it("radius is positive and finite", () => {
    for (const s of STATIONS) {
      assert.ok(Number.isFinite(s.r) && s.r > 0, `${s.id}.r`);
    }
  });

  it("names are non-empty", () => {
    for (const s of STATIONS) {
      assert.ok(s.name.length > 0, `${s.id}.name`);
    }
  });
});

describe("BURGER_GATE", () => {
  it("is finite and inside Kingdom bounds", () => {
    assert.ok(Number.isFinite(BURGER_GATE.x) && Number.isFinite(BURGER_GATE.z));
    const b = ZONES.kingdom.bounds;
    assert.ok(BURGER_GATE.x >= b.minX && BURGER_GATE.x <= b.maxX, "x in bounds");
    assert.ok(BURGER_GATE.z >= b.minZ && BURGER_GATE.z <= b.maxZ, "z in bounds");
  });
});

describe("STATION_SLACK", () => {
  it("is a positive number", () => {
    assert.ok(Number.isFinite(STATION_SLACK) && STATION_SLACK > 0);
  });
});
