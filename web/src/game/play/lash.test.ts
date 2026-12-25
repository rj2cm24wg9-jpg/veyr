// The kennelmaster's whip: it hangs from his fist, drags on the ground, flies after a blow and never stretches.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Lash, LASH } from "./lash.ts";

const DT = 1 / 60;
function held(tilt = 0) {
  const space = new THREE.Group(), hand = new THREE.Object3D(), lash = new Lash(new THREE.MeshBasicMaterial());
  space.position.set(3, 1, -2); space.rotation.y = 0.7; space.add(hand, lash.mesh);
  hand.position.set(-0.4, 1.1, 0.1); hand.rotation.x = Math.PI / 2 + tilt;
  return { space, hand, lash, step: (n = 1, dt = DT, floor = 1) => { for (let i = 0; i < n; i++) { space.updateMatrixWorld(true); lash.follow(hand, space, floor, dt); } } };
}
const spans = (l: Lash) => l.points().slice(1).map((p, i) => p.distanceTo(l.points()[i]));

test("left alone it hangs from the handle to the ground and lies there, as long as it ever was", () => {
  const h = held(); h.step(240);
  const p = h.lash.points(), long = spans(h.lash).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(long - LASH.long) < 0.03 * LASH.long, `${long}`);
  for (const q of p) assert.ok(q.y > 1 - 1e-6, `through the ground at ${q.y}`);
  assert.ok(p.at(-1)!.y < 1.06, "its end lies on the ground");
  const before = p.map((q) => q.clone()); h.step(60);
  h.lash.points().forEach((q, i) => assert.ok(q.distanceTo(before[i]) < 0.02, `link ${i} still moves`));
});

test("it flies after the hand, faster than the hand, and holds together however hard it is swung", () => {
  const h = held(); h.step(120);
  let hand = 0, tip = 0, was = h.lash.points().at(-1)!.clone();
  for (let i = 0; i < 30; i++) {
    h.hand.rotation.x = Math.PI / 2 - 2.4 * Math.sin(Math.min(1, i / 12) * Math.PI); hand = Math.max(hand, (2.4 * Math.PI) / (12 * DT) * LASH.handle);
    h.step(); const now = h.lash.points().at(-1)!; tip = Math.max(tip, now.distanceTo(was) / DT); was = now.clone();
    for (const s of spans(h.lash)) assert.ok(s < (LASH.long / LASH.links) * 1.12, `a link stretched to ${s}`);
  }
  assert.ok(tip > hand * 0.8, `tip ${tip.toFixed(1)} m/s, handle ${hand.toFixed(1)} m/s`);
});

test("moved across the world in one step it goes along instead of spanning it, and a long pause does it no harm", () => {
  const h = held(); h.step(30); h.space.position.x += 80; h.step();
  const root = h.lash.points()[0]; for (const p of h.lash.points()) assert.ok(p.distanceTo(root) < LASH.long * 1.05);
  h.step(3, 2.5); for (const p of h.lash.points()) assert.ok(Number.isFinite(p.x + p.y + p.z));
});

test("one light mesh in the body's own space, whose bounds hold all of it", () => {
  const h = held(); h.step(90);
  const g = h.lash.mesh.geometry, p = g.attributes.position, v = new THREE.Vector3();
  assert.ok(g.index!.count / 3 <= 240, `${g.index!.count / 3} triangles`);
  for (const n of ["normal", "color"]) assert.equal(g.attributes[n].count, p.count);
  for (let i = 0; i < p.count; i++) assert.ok(g.boundingSphere!.containsPoint(v.fromBufferAttribute(p, i)), `corner ${i}`);
  h.space.updateMatrixWorld(true);
  const foot = v.fromBufferAttribute(p, p.count - 1).clone().applyMatrix4(h.space.matrixWorld);
  assert.ok(foot.distanceTo(h.lash.points().at(-1)!) < 0.05, "drawn where it lies");
});
