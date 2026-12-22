import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { FINDS, CACHES, STONES, BOUNTIES, pickBounties } from "./explore.ts";
import { ZONES } from "./zones.ts";
import { ITEMS } from "./items.ts";

const zoneMap = new Map(Object.values(ZONES).map((z) => [z.id, z]));
const itemSet = new Set(Object.keys(ITEMS));

describe("FINDS", () => {
  it("ids are unique and non-empty", () => {
    const ids = FINDS.map((f) => f.id);
    for (const id of ids) assert.ok(id.length > 0, `empty id`);
    assert.equal(new Set(ids).size, ids.length, "duplicate find id");
  });

  it("cache ids start with c_ and stone ids start with s_", () => {
    for (const f of FINDS) {
      if (f.kind === "cache") assert.ok(f.id.startsWith("c_"), `${f.id} should start c_`);
      if (f.kind === "stone") assert.ok(f.id.startsWith("s_"), `${f.id} should start s_`);
    }
  });

  it("kind is one of cache/stone/grave/vein", () => {
    const valid = new Set(["cache", "stone", "grave", "vein"]);
    for (const f of FINDS) assert.ok(valid.has(f.kind), `${f.id} has invalid kind ${f.kind}`);
  });

  it("zone exists in ZONES", () => {
    for (const f of FINDS) assert.ok(zoneMap.has(f.zone), `${f.id} references unknown zone ${f.zone}`);
  });

  it("coordinates are finite and inside zone bounds", () => {
    for (const f of FINDS) {
      assert.ok(Number.isFinite(f.x), `${f.id} x not finite`);
      assert.ok(Number.isFinite(f.z), `${f.id} z not finite`);
      const zone = zoneMap.get(f.zone)!;
      if (zone.bounds) {
        const b = zone.bounds;
        assert.ok(f.x >= b.minX && f.x <= b.maxX, `${f.id} x=${f.x} outside zone ${f.zone} bounds [${b.minX},${b.maxX}]`);
        assert.ok(f.z >= b.minZ && f.z <= b.maxZ, `${f.id} z=${f.z} outside zone ${f.zone} bounds [${b.minZ},${b.maxZ}]`);
      }
    }
  });

  it("text is non-empty", () => {
    for (const f of FINDS) assert.ok(f.text.length > 0, `${f.id} has empty text`);
  });

  it("caches have non-empty loot and stones have no loot", () => {
    for (const f of FINDS) {
      if (f.kind === "cache") {
        assert.ok(f.loot && f.loot.length > 0, `cache ${f.id} missing loot`);
      }
      if (f.kind === "stone") {
        assert.ok(!f.loot || f.loot.length === 0, `stone ${f.id} should not have loot`);
      }
    }
  });

  it("every loot item id exists in ITEMS with positive integer quantity, no duplicates", () => {
    for (const f of FINDS) {
      if (!f.loot) continue;
      const seen = new Set<string>();
      for (const [itemId, qty] of f.loot) {
        assert.ok(itemSet.has(itemId), `${f.id} references unknown item ${itemId}`);
        assert.ok(Number.isInteger(qty) && qty > 0, `${f.id} item ${itemId} qty ${qty} not a positive integer`);
        assert.ok(!seen.has(itemId), `${f.id} has duplicate item ${itemId}`);
        seen.add(itemId);
      }
    }
  });

  it("no two finds share the same zone and coordinates", () => {
    const keys = new Set<string>();
    for (const f of FINDS) {
      const key = `${f.zone}:${f.x}:${f.z}`;
      assert.ok(!keys.has(key), `duplicate location ${key}`);
      keys.add(key);
    }
  });
});

describe("CACHES and STONES counts", () => {
  it("CACHES equals actual cache count", () => {
    assert.equal(CACHES, FINDS.filter((f) => f.kind === "cache").length);
  });

  it("STONES equals actual stone count", () => {
    assert.equal(STONES, FINDS.filter((f) => f.kind === "stone").length);
  });

  it("caches + stones account for all finds", () => {
    assert.equal(CACHES + STONES, FINDS.length);
  });
});

describe("BOUNTIES", () => {
  it("ids are unique and start with b_", () => {
    const ids = BOUNTIES.map((b) => b.id);
    for (const id of ids) {
      assert.ok(id.length > 0, "empty bounty id");
      assert.ok(id.startsWith("b_"), `${id} should start b_`);
    }
    assert.equal(new Set(ids).size, ids.length, "duplicate bounty id");
  });

  it("name and text are non-empty", () => {
    for (const b of BOUNTIES) {
      assert.ok(b.name.length > 0, `${b.id} empty name`);
      assert.ok(b.text.length > 0, `${b.id} empty text`);
    }
  });

  it("kinds non-empty with no duplicates inside a bounty", () => {
    for (const b of BOUNTIES) {
      assert.ok(b.kinds.length > 0, `${b.id} has no kinds`);
      assert.equal(new Set(b.kinds).size, b.kinds.length, `${b.id} has duplicate kinds`);
    }
  });

  it("n, level and crowns are positive integers", () => {
    for (const b of BOUNTIES) {
      assert.ok(Number.isInteger(b.n) && b.n > 0, `${b.id} n`);
      assert.ok(Number.isInteger(b.level) && b.level > 0, `${b.id} level`);
      assert.ok(Number.isInteger(b.crowns) && b.crowns > 0, `${b.id} crowns`);
    }
  });

  it("optional item id exists in ITEMS with positive integer quantity", () => {
    for (const b of BOUNTIES) {
      if (!b.item) continue;
      const [itemId, qty] = b.item;
      assert.ok(itemSet.has(itemId), `${b.id} references unknown item ${itemId}`);
      assert.ok(Number.isInteger(qty) && qty > 0, `${b.id} item qty ${qty}`);
    }
  });

  it("levels are within a sane range (1–30)", () => {
    for (const b of BOUNTIES) {
      assert.ok(b.level >= 1 && b.level <= 30, `${b.id} level ${b.level} out of sane range`);
    }
  });
});

describe("pickBounties", () => {
  it("is deterministic for the same day and level", () => {
    const a = pickBounties("2025-06-15", 10);
    const b = pickBounties("2025-06-15", 10);
    assert.deepEqual(a, b);
  });

  it("returns at most 3 unique ids that all exist in BOUNTIES", () => {
    const bountyIds = new Set(BOUNTIES.map((b) => b.id));
    for (const level of [1, 5, 10, 15, 20]) {
      const result = pickBounties("2025-01-01", level);
      assert.ok(result.length <= 3, `too many bounties at level ${level}`);
      assert.equal(new Set(result).size, result.length, `duplicates at level ${level}`);
      for (const id of result) assert.ok(bountyIds.has(id), `unknown bounty ${id}`);
    }
  });

  it("never returns a bounty whose level is more than 2 above the player level", () => {
    const bountyMap = new Map(BOUNTIES.map((b) => [b.id, b]));
    for (const level of [1, 3, 5, 8, 10, 15, 20]) {
      const result = pickBounties("2025-03-20", level);
      for (const id of result) {
        const b = bountyMap.get(id)!;
        assert.ok(b.level <= level + 2, `${id} level ${b.level} > player level ${level} + 2`);
      }
    }
  });

  it("returns fewer or none when the level is too low for most bounties", () => {
    // At level 0 no bounties should qualify (minimum bounty level is 1, threshold is level+2 = 2)
    // but level 1 bounties (<=2) still qualify. Use a very negative level to get none.
    const none = pickBounties("2025-01-01", -10);
    assert.equal(none.length, 0, "should return nothing when level is far too low");
  });
});
