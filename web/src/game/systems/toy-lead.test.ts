import { test } from "node:test";
import assert from "node:assert/strict";
import { FINDS } from "../data/explore.ts";
import { BOX, BOX_TOAST, opened, soldierLies, toyCard, wayTo } from "./toy-lead.ts";

test("the lead points at the game's own box and hears it by the box's own words", () => {
  const box = FINDS.find((f) => f.id === "c_over_mill")!;
  assert.deepEqual([box.x, box.z, box.text], [BOX.x, BOX.z, BOX_TOAST]);
});

test("the soldier lies only for a new character who has shown Tanic the knife, and only until picked up", () => {
  assert.equal(soldierLies("", { ember: true, level: 1 }), true);
  assert.equal(soldierLies("", { ember: false, level: 1 }), false);
  assert.equal(soldierLies("", { ember: true, level: 9 }), false);
  for (const s of ["read", "done", "over"] as const) assert.equal(soldierLies(s, { ember: true, level: 1 }), false, s);
});

test("opening the box finishes a lead being followed, and quietly closes one never picked up", () => {
  assert.equal(opened("read"), "done");
  assert.equal(opened(""), "over");
  assert.equal(toyCard("done")!.done, true);
  for (const s of ["", "over"] as const) assert.equal(toyCard(s), null);
});

test("the player is found where the camera's line of sight comes down, at any zoom, and turns are clockwise", () => {
  const flat = { ground: () => 0, side: 0 };
  // a camera looking along -z and 30 degrees down, placed `back` metres along its own sight from a point 1.55 up at the origin
  const down = 0.5, level = Math.sqrt(1 - down * down);
  for (const back of [3, 5.8, 8.4]) {
    const eye = [1, 0, 0, 0, 0, level, -down, 0, 0, down, level, 0, 0, 1.55 + down * back, level * back, 1];
    const ahead = wayTo(eye, { x: 0, z: -20 }, flat);
    assert.ok(Math.abs(ahead.dist - 20) < 1e-9 && Math.abs(ahead.turn) < 1e-9, `${back}: ${ahead.dist}`);
    assert.ok(Math.abs(wayTo(eye, { x: 10, z: 0 }, flat).turn - Math.PI / 2) < 1e-9, "to the right");
    assert.ok(Math.abs(wayTo(eye, { x: -10, z: 0 }, flat).turn + Math.PI / 2) < 1e-9, "to the left");
  }
  // first person: the camera is the player
  assert.equal(wayTo([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 1.6, 3, 1], { x: 2, z: -7 }, null).dist, 10);
});
