import assert from "node:assert/strict";
import { test } from "node:test";
import { TWIN_SEALS, insideTwinSeals, isWestTower, twinSealsFootprint, westTowerAttackAllowed } from "./westTowerNecromancerRules.ts";

test("only wn2 replaces Soulfire with Twin Seals at 130 of 260 HP and keeps Claw", () => {
  for (const hp of [260, 131, 130, 1]) {
    const allowed = (attack: string) => westTowerAttackAllowed("necromancer", "wn2", attack, hp / 260);
    assert.equal(allowed("soulfire"), hp > 130);
    assert.equal(allowed(TWIN_SEALS.name), hp <= 130);
    assert.equal(allowed("claw"), true);
  }
  for (const [kind, key] of [["necromancer", "wn1"], ["necromancer", "wn3"], ["necromancer", "cn1"], ["witch", "wn2"], ["ghost", "wn2"]]) {
    assert.equal(isWestTower(kind, key), false);
    assert.equal(westTowerAttackAllowed(kind, key, TWIN_SEALS.name, 0.25), false);
    assert.equal(westTowerAttackAllowed(kind, key, "soulfire", 0.25), true);
    assert.equal(westTowerAttackAllowed(kind, key, "claw", 0.25), true);
  }
});

test("the two warning disks face forward, share exact hit extents and leave a safe gap", () => {
  const x = 10;
  const z = -12;
  for (const yaw of [0, Math.PI / 2, -2.4]) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const footprint = twinSealsFootprint(x, z, yaw);
    assert.equal(footprint.length, 2);
    for (const [i, distance] of [5.5, 10.5].entries()) {
      const { x: cx, z: cz, radius } = footprint[i];
      assert.ok(Math.hypot(cx - x - fx * distance, cz - z - fz * distance) < 1e-10);
      assert.equal(radius, 1.65);
      assert.equal(insideTwinSeals(footprint, cx, cz), true);
      assert.equal(insideTwinSeals(footprint, cx - fz * (radius - 0.001), cz + fx * (radius - 0.001)), true);
      assert.equal(insideTwinSeals(footprint, cx - fz * (radius + 0.001), cz + fx * (radius + 0.001)), false);
    }
    assert.equal(insideTwinSeals(footprint, x + 8 * fx, z + 8 * fz), false);
    assert.equal(insideTwinSeals(footprint, x - 5.5 * fx, z - 5.5 * fz), false);
  }
});
