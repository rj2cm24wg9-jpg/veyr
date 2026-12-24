import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { bouldersOf, bushesOf, kinOf, logsOf, snagsOf, stand, stumpsOf } from "./grove.ts";
import { ridges, skyline } from "./horizon.ts";
import { detailAt, detailSteps, kinAt, Woodland } from "./woodland.ts";

const tris = (g: THREE.BufferGeometry) => g.index!.count / 3;
const whole = (g: THREE.BufferGeometry) => {
  for (const [name, a] of Object.entries(g.attributes)) for (const v of a.array) assert.ok(Number.isFinite(v), `${name} holds ${v}`);
  const n = g.getAttribute("position").count;
  for (const i of g.index!.array) assert.ok(i < n);
};

test("every plant and stone of the woods comes in three details, each lighter than the last", () => {
  const all = [...(["oak", "beech", "pine", "young", "giant"] as const).flatMap((k) => kinOf(k)), ...snagsOf(1, 12, 0.5), ...bushesOf(), ...bouldersOf(), ...logsOf(5, 0.42), ...stumpsOf(0.5, 0.6)];
  for (const [near, mid, far] of all) {
    for (const g of [near, mid, far]) whole(g);
    assert.ok(tris(near) > tris(mid) && tris(mid) > tris(far), `${tris(near)} ${tris(mid)} ${tris(far)}`);
    assert.ok(tris(mid) < 1400 && tris(far) < 400, `${tris(mid)} ${tris(far)}`);
  }
});

test("a trunk stands inside its collision at chest height, and its roots go into the ground", () => {
  for (const [near] of kinOf("oak")) {
    const p = near.getAttribute("position"), uv = near.getAttribute("uv");
    let wide = 0, low = 0;
    for (let i = 0; i < p.count; i++) {
      if (uv.getX(i) >= 0.03) continue;
      low = Math.min(low, p.getY(i));
      if (p.getY(i) > 1.6 && p.getY(i) < 2.4) wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
    }
    assert.ok(wide < 1.25, `${wide}`);
    assert.ok(low < -0.4, "no root ends in the air");
  }
});

test("the shape at a spot is a fixed answer for the spot, and neighbours differ", () => {
  const seen = new Set<number>();
  let same = 0;
  for (let i = 0; i < 400; i++) {
    const x = (i % 20) * 3.7 - 30, z = Math.floor(i / 20) * 4.1 - 40, k = kinAt(x, z, 5);
    assert.equal(k, kinAt(x, z, 5));
    seen.add(k);
    if (k === kinAt(x + 3.7, z, 5)) same++;
  }
  assert.equal(seen.size, 5);
  assert.ok(same < 130, `${same} of 400 beside their like`);
});

test("detail falls with distance and does not flicker on the line", () => {
  const s = detailSteps(200);
  assert.equal(detailAt(5, -1, s), 0);
  assert.equal(detailAt(s[0] + 1, -1, s), 1);
  assert.equal(detailAt(s[0] + 1, 0, s), 0, "holds the near shape a little past the line");
  assert.equal(detailAt(s[1] + 50, 0, s), 2);
});

test("a woodland is one draw, shows only what is in reach, and keeps the world's own numbers", () => {
  const w = new Woodland(64, 180), mat = new THREE.MeshBasicMaterial(), root = new THREE.Group(), oak = stand(kinOf("oak"));
  for (let i = 0; i < 30; i++) w.add("leaf", mat, oak, i * 10, 1, 0, 0, 1, 1, false, { from: 4, scale: 14 });
  w.build(root);
  assert.equal(root.children.length, 1);
  const mesh = w.mesh!, shown = () => Array.from({ length: 30 }, (_, i) => mesh.getVisibleAt(i)).filter(Boolean).length;
  assert.equal(shown(), 0);
  w.cull(0, 0, 100);
  assert.equal(shown(), 11, "0 to 100 metres");
  w.cull(290, 0, 100);
  assert.ok(mesh.getVisibleAt(29) && !mesh.getVisibleAt(0));
  const m = new THREE.Matrix4();
  mesh.getMatrixAt(3, m);
  assert.deepEqual([m.elements[12], m.elements[13], m.elements[14]], [30, 1, 0]);
});

test("the far woods close into a ring and keep their gap", () => {
  const list = [{ far: 300, high: 30, tooth: 5, color: new THREE.Color(0x35492f), seed: 1 }];
  const ring = ridges(0, 0, list, () => false), gap = ridges(0, 0, list, (x) => x > 0);
  whole(ring);
  assert.ok(tris(ring) < 3000 && tris(gap) < tris(ring) * 0.55);
  assert.ok(Math.abs(skyline(list[0], 0) - skyline(list[0], Math.PI * 2)) < 1e-6);
});
