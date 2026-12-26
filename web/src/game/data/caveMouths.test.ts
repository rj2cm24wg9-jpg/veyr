import assert from "node:assert/strict";
import { test } from "node:test";
import { CAVES, onCaveMouth, type CaveDef } from "./caves.ts";

for (const c of CAVES as readonly CaveDef[])
  test(`${c.id}: the mouth and the way up to it are kept clear, the land around is not`, () => {
    const at = (into: number, side: number) => [c.x + Math.sin(c.yaw) * into + Math.cos(c.yaw) * side, c.z + Math.cos(c.yaw) * into - Math.sin(c.yaw) * side] as const;
    for (const into of [3, 0, -3, -7, -11]) for (const side of [-4, 0, 4]) assert.ok(onCaveMouth(c.host, ...at(into, side)), `${into} in, ${side} across`);
    for (const [into, side] of [[0, 6], [0, -6], [-17, 0], [9, 0]]) assert.ok(!onCaveMouth(c.host, ...at(into, side)), `${into} in, ${side} across`);
    assert.ok(!onCaveMouth("castle", c.x, c.z), "only in its own land");
  });
