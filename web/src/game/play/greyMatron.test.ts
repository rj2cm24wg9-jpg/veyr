import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTS } from "../data/quests.ts";
import { MOB_SPAWNS } from "../data/world.ts";
import { GREY_MATRON_CHARGE, GREY_MATRON_HP, GREY_MATRON_POUNCE, greyMatronPhase, isGreyMatron, matronFlankPoint, matronFlankYaw } from "./greyMatron.ts";

test("only w7 is the Grey Matron and Wolves at Dusk still counts five wolves", () => {
  assert.deepEqual(MOB_SPAWNS.filter(([key, kind, , , zone]) => isGreyMatron(kind, key, zone)).map(([key]) => key), ["w7"]);
  assert.equal(isGreyMatron("blackwolf", "w7", "over"), false);
  assert.equal(isGreyMatron("wolf", "w7", "hunt"), false);
  assert.ok(QUESTS.find((q) => q.id === "q_wolves")?.steps.some((s) => s.k === "kill" && s.kind === "wolf" && s.n === 5));
});

test("the charge phase starts at half HP and has a separate tell", () => {
  assert.equal(greyMatronPhase(GREY_MATRON_HP / 2 + 1, GREY_MATRON_HP), 1);
  assert.equal(greyMatronPhase(GREY_MATRON_HP / 2, GREY_MATRON_HP), 2);
  assert.equal(greyMatronPhase(1, GREY_MATRON_HP), 2);
  assert.equal(GREY_MATRON_CHARGE.shape, 2);
  assert.notEqual(GREY_MATRON_CHARGE.color, GREY_MATRON_POUNCE.color);
  assert.ok(GREY_MATRON_CHARGE.tell >= GREY_MATRON_POUNCE.tell);
});

test("the flank point is on the nearer side of the player at a chargeable distance", () => {
  const player = { x: 10, z: -5, yaw: Math.PI / 4 };
  const side = { x: Math.cos(player.yaw), z: -Math.sin(player.yaw) };
  for (const sign of [-1, 1]) {
    const wolf = { x: player.x + sign * side.x, z: player.z + sign * side.z };
    const at = matronFlankPoint(player, matronFlankYaw(wolf, player));
    const dx = at.x - player.x, dz = at.z - player.z;
    assert.ok(Math.abs(dx * Math.sin(player.yaw) + dz * Math.cos(player.yaw)) < 1e-9);
    assert.equal(Math.sign(dx * side.x + dz * side.z), sign);
    assert.ok(Math.hypot(dx, dz) < GREY_MATRON_CHARGE.range);
  }
});
