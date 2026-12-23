import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  ORES,
  SEAMS,
  SEAM_RESPAWN_SECONDS,
  SEAM_REACH,
  MINE_ENTRANCE,
  mineCenter,
  mineWidth,
  seamDamage,
  seamDrops,
  pickFor,
  zoneBand,
  mineTierAt,
  veinRefusal,
  broken,
  VEINS,
} from "./mining.ts";
import type { Ore } from "./mining.ts";

const oreKeys = Object.keys(ORES) as Ore[];
const isPositiveInt = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && n > 0 && n === Math.floor(n);

// ── 1. Unique IDs ──────────────────────────────────────────────────────────

describe("unique ids", () => {
  test("SEAMS ids are non-empty and unique", () => {
    const ids = SEAMS.map((s) => s.id);
    for (const id of ids) assert.ok(typeof id === "string" && id.length > 0);
    assert.equal(new Set(ids).size, ids.length, "duplicate seam id");
  });

  test("VEINS ids are non-empty and unique", () => {
    const ids = VEINS.map((v) => v.id);
    for (const id of ids) assert.ok(typeof id === "string" && id.length > 0);
    assert.equal(new Set(ids).size, ids.length, "duplicate vein id");
  });
});

// ── 2. Seam ore & zone references ──────────────────────────────────────────

describe("seam references", () => {
  test("every seam ore is a key of ORES", () => {
    for (const s of SEAMS) assert.ok(s.ore in ORES, `unknown ore ${s.ore}`);
  });

  test("every seam zone is a non-empty string", () => {
    for (const s of SEAMS) {
      assert.equal(typeof s.zone, "string");
      assert.ok(s.zone.length > 0);
    }
  });
});

// ── 3. Coordinates & numeric fields ────────────────────────────────────────

describe("seam/vein numeric fields", () => {
  test("seam coordinates are finite", () => {
    for (const s of SEAMS) {
      assert.ok(Number.isFinite(s.x), `seam ${s.id} x`);
      assert.ok(Number.isFinite(s.z), `seam ${s.id} z`);
    }
  });

  test("vein coordinates and tier are finite / positive int", () => {
    for (const v of VEINS) {
      assert.ok(Number.isFinite(v.x), `vein ${v.id} x`);
      assert.ok(Number.isFinite(v.z), `vein ${v.id} z`);
      assert.ok(isPositiveInt(v.tier), `vein ${v.id} tier`);
    }
  });

  test("vein loot entries are [non-empty string, positive integer]", () => {
    for (const v of VEINS) {
      assert.ok(Array.isArray(v.loot) && v.loot.length > 0, `vein ${v.id} loot`);
      for (const [item, qty] of v.loot) {
        assert.ok(typeof item === "string" && item.length > 0, `vein ${v.id} loot item`);
        assert.ok(isPositiveInt(qty), `vein ${v.id} loot qty ${qty}`);
      }
    }
  });

  test("vein needs is a non-empty string and text is a non-empty string", () => {
    for (const v of VEINS) {
      assert.ok(typeof v.needs === "string" && v.needs.length > 0);
      assert.ok(typeof v.text === "string" && v.text.length > 0);
    }
  });
});

// ── 4. ORES entries sanity ─────────────────────────────────────────────────

describe("ORES entries", () => {
  test("every ore has sane numeric fields", () => {
    for (const key of oreKeys) {
      const o = ORES[key];
      assert.ok(Number.isInteger(o.tier) && o.tier >= 0, `${key} tier`);
      assert.ok(isPositiveInt(o.hits), `${key} hits`);
      assert.ok(isPositiveInt(o.yield), `${key} yield`);
      assert.ok(Number.isFinite(o.color) && o.color >= 0, `${key} color`);
    }
  });

  test("every ore item is a non-empty string", () => {
    for (const key of oreKeys) assert.ok(typeof ORES[key].item === "string" && ORES[key].item.length > 0);
  });
});

// ── 5. Module-level constants ──────────────────────────────────────────────

describe("constants", () => {
  test("SEAM_RESPAWN_SECONDS is positive finite", () => {
    assert.ok(Number.isFinite(SEAM_RESPAWN_SECONDS) && SEAM_RESPAWN_SECONDS > 0);
  });

  test("SEAM_REACH is positive finite", () => {
    assert.ok(Number.isFinite(SEAM_REACH) && SEAM_REACH > 0);
  });

  test("MINE_ENTRANCE coordinates are finite", () => {
    assert.ok(Number.isFinite(MINE_ENTRANCE.x));
    assert.ok(Number.isFinite(MINE_ENTRANCE.z));
  });
});

// ── 6. mineCenter / mineWidth ──────────────────────────────────────────────

describe("mineCenter / mineWidth", () => {
  const zSamples = Array.from({ length: 200 }, (_, i) => i - 10);

  test("mineCenter returns finite values", () => {
    for (const z of zSamples) assert.ok(Number.isFinite(mineCenter(z)), `z=${z}`);
  });

  test("mineWidth returns positive finite bounded values", () => {
    for (const z of zSamples) {
      const w = mineWidth(z);
      assert.ok(Number.isFinite(w) && w > 0, `z=${z} w=${w}`);
      assert.ok(w < 20, `mineWidth unreasonably large at z=${z}`);
    }
  });
});

// ── 7. seamDamage / seamDrops ──────────────────────────────────────────────

describe("seamDamage / seamDrops", () => {
  for (const ore of oreKeys) {
    for (let tier = 0; tier <= 6; tier++) {
      test(`seamDamage(${ore}, ${tier}) is finite non-negative`, () => {
        const d = seamDamage(ore, tier);
        assert.ok(Number.isFinite(d) && d >= 0);
      });

      test(`seamDrops(${ore}, ${tier}) returns valid pairs`, () => {
        const drops = seamDrops(ore, tier);
        assert.ok(Array.isArray(drops));
        for (const [item, qty] of drops) {
          assert.ok(typeof item === "string" && item.length > 0);
          assert.ok(isPositiveInt(qty), `qty ${qty}`);
        }
      });
    }
  }
});

// ── 8. pickFor / zoneBand / mineTierAt ─────────────────────────────────────

describe("pickFor", () => {
  for (let tier = 0; tier <= 8; tier++) {
    test(`pickFor(${tier}) returns null or non-empty string`, () => {
      const p = pickFor(tier);
      assert.ok(p === null || (typeof p === "string" && p.length > 0));
    });
  }
});

describe("zoneBand", () => {
  const zones = [...new Set(SEAMS.map((s) => s.zone))];

  test("zoneBand returns sane band for every zone with seams", () => {
    for (const zone of zones) {
      const b = zoneBand(zone);
      assert.ok(b !== null, `expected band for ${zone}`);
      assert.ok(Number.isFinite(b!.lo) && Number.isFinite(b!.hi));
      assert.ok(b!.lo <= b!.hi);
      assert.ok(b!.ores.length > 0);
      for (const o of b!.ores) assert.ok(o in ORES);
    }
  });

  test("zoneBand returns null for a zone with no seams", () => {
    // use a zone string guaranteed absent
    assert.equal(zoneBand("__nonexistent__" as any), null);
  });
});

describe("mineTierAt", () => {
  const zSamples = [0, 10, 30, 50, 70, 90];

  test("returns null or a positive finite integer", () => {
    for (const z of zSamples) {
      const t = mineTierAt(z);
      assert.ok(t === null || (isPositiveInt(t as number)), `z=${z}`);
    }
  });
});

// ── 9. veinRefusal / broken ────────────────────────────────────────────────

describe("veinRefusal", () => {
  for (const v of VEINS) {
    for (let tier = 0; tier <= 6; tier++) {
      test(`veinRefusal(${v.id}, ${tier}) returns null or non-empty string`, () => {
        const r = veinRefusal(v, tier);
        assert.ok(r === null || (typeof r === "string" && r.length > 0));
      });
    }
  }

  test("veinRefusal returns null when pickTier >= vein tier", () => {
    for (const v of VEINS) assert.equal(veinRefusal(v, v.tier), null);
  });

  test("veinRefusal returns a string when pickTier < vein tier", () => {
    for (const v of VEINS) {
      if (v.tier > 0) assert.equal(typeof veinRefusal(v, v.tier - 1), "string");
    }
  });
});

describe("broken", () => {
  test("returns false for undefined", () => {
    assert.equal(broken(undefined, "v_over_quarry"), false);
  });

  test("returns false for empty array", () => {
    assert.equal(broken([], "v_over_quarry"), false);
  });

  test("returns true when id is present", () => {
    assert.equal(broken(["v_over_quarry", "v_king_cellar"], "v_over_quarry"), true);
  });

  test("returns false when id is absent", () => {
    assert.equal(broken(["v_king_cellar"], "v_over_quarry"), false);
  });
});
