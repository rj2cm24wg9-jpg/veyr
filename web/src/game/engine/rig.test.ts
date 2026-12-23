import assert from "node:assert/strict";
import test from "node:test";
import { buildHuman, HUMAN_BASE_HEIGHT } from "./rig.ts";

const LOOK = { skin: 0xc9a07c, hair: 0x3a2a1a, hairStyle: "short", shirt: 0x555555, coat: 0x444444, trousers: 0x333333, boots: 0x222222 } as const;

test("the procedural body is modelled at one base height", () => {
  assert.equal(HUMAN_BASE_HEIGHT, 1.8);
  const rig = buildHuman({ ...LOOK });
  assert.equal(rig.height, HUMAN_BASE_HEIGHT);
  assert.equal(rig.group.scale.x, 1);
});

test("a taller look scales the group, not the modelled height", () => {
  const rig = buildHuman({ ...LOOK, height: HUMAN_BASE_HEIGHT * 1.1 });
  assert.ok(Math.abs(rig.height - HUMAN_BASE_HEIGHT * 1.1) < 1e-9);
  assert.ok(Math.abs(rig.group.scale.x - 1.1) < 1e-9);
});
