import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BOSSES, bossHp } from "./bosses.ts";
import type { BossDef } from "./bosses.ts";
import { ITEMS } from "./items.ts";
import { ZONES, ZONE_IDS } from "./zones.ts";

const entries = Object.entries(BOSSES);
const defs: BossDef[] = entries.map(([, d]) => d);
const SLUG_RE = /^[a-z][a-z0-9_]*$/;

describe("BOSSES registry", () => {
  it("is non-empty", () => {
    assert.ok(entries.length > 0, "BOSSES must contain at least one entry");
  });

  it("each record key equals def.id", () => {
    for (const [key, def] of entries) {
      assert.equal(key, def.id, `key "${key}" !== def.id "${def.id}"`);
    }
  });

  it("ids are unique lowercase slugs", () => {
    const seen = new Set<string>();
    for (const d of defs) {
      assert.ok(!seen.has(d.id), `duplicate boss id "${d.id}"`);
      assert.match(d.id, SLUG_RE, `boss id "${d.id}" is not a lowercase slug`);
      seen.add(d.id);
    }
  });

  it("names are unique, non-empty trimmed strings", () => {
    const seen = new Set<string>();
    for (const d of defs) {
      assert.ok(d.name.length > 0, `${d.id}: name is empty`);
      assert.equal(d.name, d.name.trim(), `${d.id}: name is not trimmed`);
      assert.ok(!seen.has(d.name), `${d.id}: duplicate name "${d.name}"`);
      seen.add(d.name);
    }
  });

  it("flags are unique lowercase slugs", () => {
    const seen = new Set<string>();
    for (const d of defs) {
      assert.match(d.flag, SLUG_RE, `${d.id}: flag "${d.flag}" is not a lowercase slug`);
      assert.ok(!seen.has(d.flag), `${d.id}: duplicate flag "${d.flag}"`);
      seen.add(d.flag);
    }
  });

  it("title and music are non-empty trimmed strings", () => {
    for (const d of defs) {
      assert.ok(d.title.length > 0, `${d.id}: title is empty`);
      assert.equal(d.title, d.title.trim(), `${d.id}: title is not trimmed`);
      assert.ok(d.music.length > 0, `${d.id}: music is empty`);
      assert.equal(d.music, d.music.trim(), `${d.id}: music is not trimmed`);
    }
  });
});

describe("BOSSES zone & arena geometry", () => {
  it("zone exists in ZONES and ZONE_IDS", () => {
    for (const d of defs) {
      assert.ok(d.zone in ZONES, `${d.id}: zone "${d.zone}" not in ZONES`);
      assert.ok(ZONE_IDS.includes(d.zone), `${d.id}: zone "${d.zone}" not in ZONE_IDS`);
    }
  });

  it("arena centre and full circle lie inside zone bounds, r positive, reach > r", () => {
    for (const d of defs) {
      assert.ok(Number.isFinite(d.x), `${d.id}: x is not finite`);
      assert.ok(Number.isFinite(d.z), `${d.id}: z is not finite`);
      assert.ok(d.r > 0, `${d.id}: r must be positive (got ${d.r})`);
      assert.ok(d.reach > d.r, `${d.id}: reach (${d.reach}) must exceed r (${d.r})`);

      const b = ZONES[d.zone].bounds;
      assert.ok(d.x - d.r >= b.minX, `${d.id}: arena left edge outside zone minX`);
      assert.ok(d.x + d.r <= b.maxX, `${d.id}: arena right edge outside zone maxX`);
      assert.ok(d.z - d.r >= b.minZ, `${d.id}: arena near edge outside zone minZ`);
      assert.ok(d.z + d.r <= b.maxZ, `${d.id}: arena far edge outside zone maxZ`);
    }
  });
});

describe("BOSSES numeric stats & bossHp", () => {
  it("hp, xp, crowns are positive integers; scale in (0,1)", () => {
    for (const d of defs) {
      assert.ok(Number.isInteger(d.hp) && d.hp > 0, `${d.id}: hp must be a positive integer`);
      assert.ok(Number.isInteger(d.xp) && d.xp > 0, `${d.id}: xp must be a positive integer`);
      assert.ok(Number.isInteger(d.crowns) && d.crowns > 0, `${d.id}: crowns must be a positive integer`);
      assert.ok(Number.isFinite(d.scale) && d.scale > 0 && d.scale < 1, `${d.id}: scale must be in (0,1)`);
    }
  });

  it("bossHp(1) equals base hp, strictly increases for 1..4, clamps outside", () => {
    for (const d of defs) {
      assert.equal(bossHp(d, 1), d.hp, `${d.id}: bossHp(1) should equal base hp`);
      let prev = 0;
      for (let n = 1; n <= 4; n++) {
        const h = bossHp(d, n);
        assert.ok(h > prev, `${d.id}: bossHp(${n})=${h} must exceed bossHp(${n - 1})=${prev}`);
        prev = h;
      }
      assert.equal(bossHp(d, 0), bossHp(d, 1), `${d.id}: bossHp should clamp below 1`);
      assert.equal(bossHp(d, 99), bossHp(d, 4), `${d.id}: bossHp should clamp above 4`);
    }
  });
});

describe("BOSSES rewards", () => {
  it("rewards non-empty, items exist, quantities are positive integers, no duplicates", () => {
    for (const d of defs) {
      assert.ok(d.rewards.length > 0, `${d.id}: rewards must be non-empty`);
      const seen = new Set<string>();
      for (const [itemId, qty] of d.rewards) {
        assert.ok(itemId in ITEMS, `${d.id}: reward item "${itemId}" not found in ITEMS`);
        assert.ok(Number.isInteger(qty) && qty > 0, `${d.id}: reward "${itemId}" qty must be a positive integer`);
        assert.ok(!seen.has(itemId), `${d.id}: duplicate reward item "${itemId}"`);
        seen.add(itemId);
      }
    }
  });
});

describe("BOSSES grave_king supremacy", () => {
  it("grave_king has the highest xp and crowns and is second only to Stevie in hp", () => {
    const gk = BOSSES.grave_king;
    assert.ok(gk, "grave_king must exist in BOSSES");
    assert.ok(BOSSES.stevie.hp > gk.hp, "Stevie must have more HP than the Grave King");
    for (const d of defs) {
      if (d.id === "grave_king") continue;
      if (d.id !== "stevie") assert.ok(gk.hp > d.hp, `grave_king hp (${gk.hp}) must exceed ${d.id} hp (${d.hp})`);
      assert.ok(gk.xp > d.xp, `grave_king xp (${gk.xp}) must exceed ${d.id} xp (${d.xp})`);
      assert.ok(gk.crowns > d.crowns, `grave_king crowns (${gk.crowns}) must exceed ${d.id} crowns (${d.crowns})`);
    }
  });
});
