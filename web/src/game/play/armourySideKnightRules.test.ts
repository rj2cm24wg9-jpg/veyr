import assert from "node:assert/strict";
import { test } from "node:test";
import { ANVIL_DROP, anvilDropCenter, armourySideAttackAllowed, insideAnvilDrop, isArmourySideKnight } from "./armourySideKnightRules.ts";

test("kk2 replaces only Cleave at 130 of 260 HP", () => {
  for (const hp of [260, 131, 130, 1]) {
    const allowed = (attack: string) => armourySideAttackAllowed("keep_knight", "kk2", attack, hp / 260);
    assert.equal(allowed("cleave"), hp > 130);
    assert.equal(allowed(ANVIL_DROP.name), hp <= 130);
    assert.equal(allowed("sweep"), true);
  }
});

test("other knights and kinds do not receive Anvil Drop or lose Cleave", () => {
  for (const [kind, key] of [["keep_knight", "kk1"], ["keep_knight", "kk3"], ["keep_knight", "kk4"], ["undead_knight", "kk2"], ["black_guard", "kk2"]]) {
    assert.equal(isArmourySideKnight(kind, key), false);
    assert.equal(armourySideAttackAllowed(kind, key, ANVIL_DROP.name, 0.25), false);
    assert.equal(armourySideAttackAllowed(kind, key, "cleave", 0.25), true);
  }
});

test("the warning disk lies ahead, with a safe pocket and an exact hit boundary", () => {
  for (const [yaw, x, z] of [[0, 0, 3.1], [Math.PI / 2, 3.1, 0], [-Math.PI / 2, -3.1, 0], [Math.PI, 0, -3.1]]) {
    const [cx, cz] = anvilDropCenter(0, 0, yaw);
    assert.ok(Math.hypot(cx - x, cz - z) < 1e-12);
    assert.equal(insideAnvilDrop(Math.hypot(cx, cz)), false);
    assert.equal(insideAnvilDrop(Math.hypot(cx + x, cz + z)), false);
  }
  assert.equal(insideAnvilDrop(0), true);
  assert.equal(insideAnvilDrop(ANVIL_DROP.size), true);
  assert.equal(insideAnvilDrop(ANVIL_DROP.size + 0.001), false);
});
