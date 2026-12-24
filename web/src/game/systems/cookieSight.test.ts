import test from "node:test";
import assert from "node:assert/strict";
import { DUN } from "../world/layout.ts";
import * as THREE from "three";
import { Decal } from "../engine/fx.ts";
import { cookieFirst, cookiePeck, cookiePeckHits, cookiePeckMark, isFirstTell } from "../data/cookieFight.ts";
import { ARCH, CARPET, DONE, DRAWN, GATE_POSTS, OPENING, SHUT, cued, curtain, gateAt, lampsAt, nurseryLeaf } from "./cookieSight.ts";

const A = DUN.arena;

test("the curtains meet in the middle, and drawn back they leave the way clear", () => {
  assert.ok(curtain(null) === SHUT && SHUT > OPENING, "shut");
  assert.ok(Math.abs(curtain(DONE) - DRAWN) < 1e-9);
  // a walker's middle can come within 1.55 of the passage's
  assert.ok(OPENING + 0.08 - DRAWN > 1.2);
  for (let t = 0, was = SHUT + 1; t < DONE; t += 0.05) assert.ok(curtain(t) <= was), (was = curtain(t));
});

test("they part once a player is through the nursery door, stay so in the courtyard, and shut behind one who leaves", () => {
  assert.equal(cued(false, DUN.galleryZ1 - 3, false), false);
  assert.equal(cued(false, DUN.galleryZ1, false), true);
  assert.equal(cued(true, A.z, false), true);
  assert.equal(cued(true, DUN.galleryZ1 - 3, false), true, "a step back does not flap them");
  assert.equal(cued(true, DUN.galleryZ1 - 20, false), false);
  assert.equal(cued(false, 0, true), true, "a courtyard already won stands open");
});

test("the lamps are dark, then flicker, then burn; the gate's lanterns catch one after the other", () => {
  assert.equal(lampsAt(null), 0);
  assert.equal(lampsAt(DONE), 1);
  assert.equal(gateAt(null, 0), 0);
  assert.ok(gateAt(0.4, 0) > 0 && gateAt(0.4, 1) === 0);
  assert.deepEqual([gateAt(DONE, 0), gateAt(DONE, 1)], [1, 1]);
});

test("everything stands where it should: the arch in the passage, the carpet short of the fight, the lanterns inside the wall", () => {
  assert.ok(ARCH.z < A.z - A.r + 1 && ARCH.z > DUN.galleryZ1 + 4);
  // the carpet in is nine metres: it ends as the courtyard begins
  assert.ok(CARPET.in.z + 9 < A.z - 11);
  for (const p of GATE_POSTS) assert.ok(Math.hypot(p.x - A.x, p.z - A.z) < A.r - 1 && Math.abs(p.x - A.x) > 2.6, "beside the way, not in it");
});

test("the nursery door is shut across the doorway and lies along the wall once open", () => {
  const shut = nurseryLeaf(0), open = nurseryLeaf(-1.6);
  assert.deepEqual([shut.x, shut.z], [A.x, DUN.galleryZ1]);
  assert.ok(open.x - A.x < -1.9 && open.z > DUN.galleryZ1 + 2);
  assert.ok(open.z + 2.2 < ARCH.z - 0.8, "short of the arch");
});

test("the mark of the peck lies on the ground that the peck strikes, whichever way he faces", () => {
  const d = new Decal({ value: 0 });
  for (const yaw of [0, 1.1, Math.PI, -2.3]) {
    d.show(1, 5, 0, 7, cookiePeckMark(yaw), cookiePeck.reach, 1, { half: cookiePeck.half });
    d.mesh.updateMatrixWorld(true);
    for (let a = 0; a < 6.28; a += 0.13) for (const r of [1, 2.4, 3.4, 3.8]) {
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      // as the shader has it: the plane's texture runs from +z to -z
      const at = d.mesh.worldToLocal(new THREE.Vector3(5 + x, 0.12, 7 + z)), px = at.x, py = -at.z;
      const marked = Math.hypot(px, py) < 1 && Math.abs(Math.atan2(px, py)) < cookiePeck.half;
      assert.equal(marked, cookiePeckHits(x, z, yaw), `facing ${yaw}, at ${x.toFixed(1)},${z.toFixed(1)}`);
    }
  }
});

test("his first blow is told apart from the rest by how long it is shown", () => {
  assert.ok(isFirstTell(cookieFirst.tell) && !isFirstTell(cookiePeck.tell));
  // and once the way it faces is settled there is time to see it and step out
  assert.ok(cookieFirst.tell * (1 - cookiePeck.lockAt) > 0.9);
});
