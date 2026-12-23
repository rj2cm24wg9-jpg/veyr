import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { SCARS, SCAR_LIFE, SCAR_TRIS, StrikeScars, arc, throwClods } from "./scars.ts";
import { DecalPool } from "./fx.ts";
import { StrikeMark } from "../play/strikemark.ts";
import { reachOf, type Mark } from "../systems/combat/body.ts";

const slam: Mark = { shape: 0, size: 2.8, half: 0, width: 0, x: 10, z: -4, yaw: 0 };
const charge: Mark = { shape: 2, size: 6, half: 0, width: 1.2, x: 10, z: -4, yaw: 0.8 };
const swing: Mark = { shape: 1, size: 3, half: 0.9, width: 0, x: 10, z: -4, yaw: 0.8 };
const flat = () => 0;

function setup(ground: ((x: number, z: number) => number) | null = flat) {
  const time = { value: 5 };
  const scene = new THREE.Group();
  const pool = new DecalPool(scene, time);
  StrikeScars.ground = ground;
  return { time, scars: pool.scars, mark: new StrikeMark(pool), run: (mark: StrikeMark, s: number) => { for (let t = 0; t < s - 1e-9; t += 0.05) { time.value += 0.05; mark.update(0.05); } } };
}
const drawn = (s: StrikeScars) => { (s.mesh.onAfterRender as () => void)(); return s.mesh.visible ? s.mesh.geometry.drawRange.count / 3 : 0; };

test("a slam breaks the ground when it lands, not while it falls", () => {
  const { scars, mark, run } = setup();
  mark.set(slam, 0, 0xd9663a, 0.3);
  run(mark, 0.2);
  assert.equal(scars.count, 0);
  run(mark, 0.15);
  assert.equal(scars.count, 1);
  run(mark, 1);
  assert.equal(scars.count, 1, "one blow, one scar");
});

test("a slam that is broken off leaves the ground whole; one cleared as it lands does not", () => {
  const { scars, mark, run } = setup();
  mark.set(slam, 0, 0xd9663a, 0.4);
  run(mark, 0.1);
  mark.clear();
  assert.equal(scars.count, 0);
  mark.set(slam, 0, 0xd9663a, 0.4);
  run(mark, 0.35);
  mark.clear();
  assert.equal(scars.count, 1);
});

test("a charge's furrow keeps pace with the body, and ends where the body was stopped", () => {
  const { scars, mark, run } = setup();
  const body = { x: charge.x, z: charge.z };
  const go = (m: number) => { body.x = charge.x + Math.sin(charge.yaw) * m; body.z = charge.z + Math.cos(charge.yaw) * m; };
  const when = scars.mesh.geometry.getAttribute("aWhen");
  const thrown = () => { let n = 0; for (let i = 91; i < 91 + 12 * 24; i += 24) if (when.getW(i) < 100) n++; return n; };
  mark.set(charge, 0, 0xd9663a, 1, body);
  assert.equal(scars.count, 1);
  assert.equal(when.getZ(0), 0, "nothing torn before it moves");
  assert.equal(thrown(), 0);
  go(2.7);
  run(mark, 0.4);
  assert.ok(Math.abs(when.getZ(0) - 0.5) < 0.01, `half way: ${when.getZ(0)}`);
  assert.ok(thrown() > 3 && thrown() < 9, `${thrown()} thrown`);
  go(2.2); // knocked back: what is torn stays torn
  run(mark, 1);
  assert.ok(Math.abs(when.getZ(0) - 0.5) < 0.01);
  assert.equal(scars.count, 1);
});

test("a beam, which has no body, burns down its lane in its own time", () => {
  const { scars, mark, run } = setup();
  mark.set(charge, 0, 0xe8b04a, 1);
  run(mark, 0.5);
  assert.ok(Math.abs(scars.mesh.geometry.getAttribute("aWhen").getZ(0) - 0.5) < 0.01);
});

test("only a great swing scores the ground, and a thrust never does", () => {
  const { scars, mark, run } = setup();
  mark.set({ ...charge, ...reachOf({ shape: 2, size: 2.8, width: 0.7, lunge: 3, active: 0.2 }, 0.45, false) }, 0, 0xd9663a, 0.2);
  run(mark, 0.5);
  assert.equal(scars.count, 0, "a goblin's stab");
  mark.set({ ...swing, size: 1.8 }, 0, 0xd9663a, 0.1);
  run(mark, 0.4);
  assert.equal(scars.count, 0);
  mark.set(swing, 0, 0xd9663a, 0.1);
  run(mark, 0.4);
  assert.equal(scars.count, 1);
});

test("nothing is drawn while no scar shows, and the most it can draw is bounded", () => {
  const { scars, time } = setup();
  assert.equal(scars.mesh.visible, false);
  assert.equal(drawn(scars), 0);
  scars.add(slam, 0, 0xd9663a);
  const one = drawn(scars);
  for (let i = 0; i < SCARS * 3; i++) scars.add(slam, 0, 0xd9663a);
  assert.equal(scars.count, SCARS);
  assert.equal(drawn(scars), one * SCARS);
  assert.equal(one * SCARS, SCAR_TRIS);
  assert.ok(SCAR_TRIS <= 3000, `${SCAR_TRIS} triangles`);
  time.value += SCAR_LIFE + 0.1;
  assert.equal(drawn(scars), 0);
});

test("a scar lies on the slope it was made on, and does not hang over a drop", () => {
  const hill = (x: number) => (x > 11.5 ? -5 : x * 0.2);
  const { scars } = setup(hill);
  scars.add(slam, 2, 0xd9663a);
  const p = scars.mesh.geometry.getAttribute("position");
  const l = scars.mesh.geometry.getAttribute("aL");
  let shown = 0, hidden = 0;
  for (let i = 0; i < 91; i++) {
    if (l.getZ(i)) { shown++; assert.ok(Math.abs(p.getY(i) - hill(p.getX(i)) - 0.035) < 1e-4); }
    else { hidden++; assert.ok(p.getX(i) > 11.5); }
  }
  assert.ok(shown > 40 && hidden > 0, `${shown} shown, ${hidden} hidden`);
});

test("earth falls back to the ground: out from a slam, up on the way, never through the floor", () => {
  const ground = (x: number) => x * 0.1;
  const y = ground(slam.x);
  for (const c of throwClods(slam, y, 3, ground)) {
    const far = (p: number[]) => Math.hypot(p[0] - slam.x, p[2] - slam.z);
    assert.ok(far(c.from) < far(c.land) && far(c.land) < far(c.rest));
    assert.ok(Math.abs(c.land[1] - ground(c.land[0])) < 1e-9 && Math.abs(c.rest[1] - ground(c.rest[0])) < 1e-9);
    assert.equal(arc(c.fly, 0), 0);
    assert.equal(arc(c.fly, 1), 0);
    assert.ok(arc(c.fly, 0.5) > 0.15 && arc(c.fly, 0.5) < 2, `${arc(c.fly, 0.5)} m`);
    assert.ok(arc(c.hop, 0.5) < arc(c.fly, 0.5) * 0.25);
  }
  const lane = throwClods(charge, 0, 3, flat);
  assert.ok(lane.every((c, i) => !i || c.along >= lane[i - 1].along), "in order down the lane");
});

test("the game's own dice are left alone", () => {
  const { scars } = setup(); // three.js names its objects with Math.random; laying a scar makes none
  const real = Math.random;
  Math.random = () => assert.fail("a scar rolled the game's dice");
  try { scars.add(slam, 0, 0xd9663a); } finally { Math.random = real; }
});
