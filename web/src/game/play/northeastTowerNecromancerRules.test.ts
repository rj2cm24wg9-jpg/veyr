import assert from "node:assert/strict";
import { test } from "node:test";
import { PALL_CURTAIN, insidePallCurtain, isNortheastTower, northeastTowerAttackAllowed, pallCurtainFootprint } from "./northeastTowerNecromancerRules.ts";

test("only wn3 trades Soulfire for Pall Curtain at 130 of 260 HP; Claw remains available", () => {
  for (const hp of [260, 131, 130, 1]) {
    const allowed = (attack: string) => northeastTowerAttackAllowed("necromancer", "wn3", attack, hp / 260);
    assert.equal(allowed("soulfire"), hp > 130);
    assert.equal(allowed(PALL_CURTAIN.name), hp <= 130);
    assert.equal(allowed("claw"), true);
  }
  for (const [kind, key] of [["necromancer", "wn1"], ["necromancer", "wn2"], ["necromancer", "cn1"], ["witch", "wn3"], ["keep_knight", "wn3"]]) {
    assert.equal(isNortheastTower(kind, key), false);
    assert.equal(northeastTowerAttackAllowed(kind, key, PALL_CURTAIN.name, 0.25), false);
    assert.equal(northeastTowerAttackAllowed(kind, key, "soulfire", 0.25), true);
    assert.equal(northeastTowerAttackAllowed(kind, key, "claw", 0.25), true);
  }
});

test("the renderer's line origin, yaw, length and width describe the actual transverse hit footprint", () => {
  const x = 10;
  const z = -12;
  for (const facing of [0, Math.PI / 2, -2.4]) {
    const footprint = pallCurtainFootprint(x, z, facing);
    assert.equal(PALL_CURTAIN.shape, 2);
    const { yaw, size, width } = footprint;
    const cx = footprint.x + Math.sin(yaw) * size / 2;
    const cz = footprint.z + Math.cos(yaw) * size / 2;
    assert.ok(Math.hypot(cx - x - 6 * Math.sin(facing), cz - z - 6 * Math.cos(facing)) < 1e-10);
    const hits = (along: number, across: number) => insidePallCurtain(footprint,
      cx + along * Math.sin(yaw) - across * Math.cos(yaw),
      cz + along * Math.cos(yaw) + across * Math.sin(yaw));
    for (const side of [-1, 1]) {
      assert.equal(hits(side * (size / 2 - 0.001), side * (width - 0.001)), true);
      assert.equal(hits(side * (size / 2 + 0.001), 0), false);
      assert.equal(hits(0, side * (width + 0.001)), false);
    }
    assert.equal(insidePallCurtain(footprint, x, z), false);
    assert.equal(insidePallCurtain(footprint, 2 * x - cx, 2 * z - cz), false);
  }
});
