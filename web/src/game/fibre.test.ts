import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { FibreStands, bundleAt, flaxGeo, regrown, type FibreNode } from "./fibre.ts";

const node = (id: string, x: number): FibreNode => ({ id, x, y: 2, z: 0, max: 3, mesh: new THREE.Group() });
/** what still stands, tall or cut: the bundles on their way to the hand are drawn after them */
const heights = (f: FibreStands) => {
  const m = new THREE.Matrix4(), out: number[] = [];
  for (let i = 0; i < f.mesh.count - f.falling.length; i++) { f.mesh.getMatrixAt(i, m); out.push(new THREE.Vector3().setFromMatrixColumn(m, 1).length()); }
  return out;
};
function field(...nodes: FibreNode[]) {
  const left = new Map(nodes.map((n) => [n.id, 3]));
  let regrow = 75;
  const f = new FibreStands(flaxGeo()), count = (n: FibreNode) => left.get(n.id)!;
  f.enter(nodes, count);
  const run = (s: number, x = 0) => { for (let t = 0; t < s; t += 1 / 30) f.update(1 / 30, count, () => regrow, 75, { x, y: 2, z: 0 }, (away) => (away < 50 ? 1 : 0)); };
  return { f, left, run, wait: (s: number) => void (regrow = s) };
}

test("flax: one bundle goes for each cut the realm counts, and the stand never gives or takes one itself", () => {
  const n = node("a", 1), { f, left, run } = field(n);
  run(0.1);
  assert.equal(f.mesh.count, 3);
  assert.ok(heights(f).every((h) => h > 1) && !f.falling.length);
  for (const now of [2, 1, 0]) {
    left.set("a", now);
    run(0.01);
    assert.equal(heights(f).filter((h) => h > 1).length, now);
    assert.equal(f.falling.length, 1);
    const at = bundleAt(n, now), fell = f.falling[0];
    assert.ok(Math.hypot(fell.x - at.x, fell.z - at.z) < 0.05, "the bundle that fell is the one that is gone");
    assert.ok(fell.mine, "and it comes to the hero standing over it");
    run(1.2);
    assert.equal(f.falling.length, 0);
    assert.equal(f.mesh.count, 3);
  }
});

test("flax: a spent stand grows back as its wait runs down, and stands ripe only once the realm says so", () => {
  const { f, left, run, wait } = field(node("a", 1));
  run(0.1);
  left.set("a", 0);
  run(1.2);
  let was = 0;
  for (const s of [75, 40, 10, 0]) {
    wait(s);
    run(0.1);
    const h = Math.max(...heights(f));
    assert.ok(h > was && h < 1);
    was = h;
  }
  left.set("a", 3);
  run(2);
  assert.ok(heights(f).every((h) => h > 1));
  assert.ok(regrown(75, 75) < 0.2 && regrown(0, 75) < 0.6);
});

test("flax: arriving at a stand someone already cut shows it cut, with nothing falling", () => {
  const n = node("a", 1), f = new FibreStands(flaxGeo());
  f.enter([n], () => 1);
  f.update(1 / 30, () => 1, () => 0, 75, { x: 0, y: 2, z: 0 }, () => 1);
  assert.equal(f.falling.length, 0);
  assert.equal(heights(f).filter((h) => h > 1).length, 1);
});

test("flax: every stand in sight is one draw, and none is made when there are none", () => {
  const { f, run } = field(node("a", 0), node("b", 20), node("c", 400));
  run(0.1);
  assert.equal(f.mesh.count, 6);
  for (const x of [0, 20]) assert.ok(f.mesh.boundingSphere!.containsPoint(new THREE.Vector3(x, 3, 0)));
  run(0.1, 200);
  assert.equal(f.mesh.visible, false);
  assert.ok(flaxGeo().index!.count / 3 <= 85);
});

test("flax: it shudders when taken hold of, and not when the game sizes the node back up", () => {
  const n = node("a", 1), { f, run } = field(n), m = new THREE.Matrix4();
  const upright = () => { f.mesh.getMatrixAt(0, m); return Math.abs(new THREE.Vector3().setFromMatrixColumn(m, 1).normalize().y - 1) < 1e-6; };
  run(0.1);
  assert.ok(upright());
  n.mesh.scale.setScalar(0.92);
  run(0.1);
  assert.ok(!upright());
  run(1);
  n.mesh.scale.setScalar(1);
  run(0.1);
  assert.ok(upright());
});

test("flax: the bundles of a stand stand clear of one another and differ in height, so what is left can be counted", () => {
  const box = new THREE.Box3().setFromBufferAttribute(flaxGeo().getAttribute("position") as THREE.BufferAttribute);
  for (const x of [8, 25, -30, -6.5]) {
    const n = { x, z: x * 3 + 1, max: 3 }, b = [0, 1, 2].map((i) => bundleAt(n, i));
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) {
      const wide = ((box.max.x - box.min.x) / 2) * (b[i].size + b[j].size);
      assert.ok(Math.hypot(b[i].x - b[j].x, b[i].z - b[j].z) > wide, "their heads do not meet");
      assert.ok(Math.abs(b[i].size - b[j].size) > 0.1);
    }
  }
});

test("flax: a cut bundle sets off as the one that stood there, with no jump in place, size or facing", () => {
  const n = node("a", 1), { f, left, run } = field(n), was = new THREE.Matrix4(), now = new THREE.Matrix4();
  run(0.1);
  f.mesh.getMatrixAt(2, was);
  left.set("a", 2);
  f.update(1e-4, () => 2, () => 75, 75, { x: 0, y: 2, z: 0 }, () => 1);
  f.mesh.getMatrixAt(f.mesh.count - 1, now);
  was.elements.forEach((v, i) => assert.ok(Math.abs(v - now.elements[i]) < 0.01, `element ${i}: ${v} then ${now.elements[i]}`));
});

test("flax: petals fold exactly on to the heart of their flower, and nothing else moves with them", () => {
  const g = flaxGeo(), at = g.getAttribute("position"), petal = g.getAttribute("aPetal"), hearts = new Set<string>();
  let petals = 0;
  for (let i = 0; i < at.count; i++) {
    const off = Math.hypot(petal.getX(i), petal.getY(i), petal.getZ(i));
    if (g.getAttribute("color").getZ(i) < 0.5) { assert.equal(off, 0); continue; }
    if (!off) continue; // the heart itself
    petals++;
    hearts.add([at.getX(i) - petal.getX(i), at.getY(i) - petal.getY(i), at.getZ(i) - petal.getZ(i)].map((v) => v.toFixed(3)).join());
  }
  assert.ok(petals >= 25);
  assert.equal(hearts.size, petals / 5);
});

test("flax: height is the stand's own to set, so a bundle does not change size as it moves, and its stems curve", () => {
  const mat = new FibreStands(flaxGeo()).mesh.material as THREE.Material, sh = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: "#include <common>\n#include <begin_vertex>\n#include <project_vertex>", fragmentShader: "" };
  mat.onBeforeCompile(sh as never, {} as never);
  assert.equal(sh.uniforms.uWindVary.value, 0);
  assert.match(sh.vertexShader, /mix\(1\.0, 0\.78 \+ 0\.5 \* ph, uWindVary\)/);
  assert.match(sh.vertexShader, /attribute vec3 aPetal/);
  assert.equal(sh.uniforms.uWindCurl.value, 1);
  assert.match(sh.vertexShader, /mix\(k, k \* k, uWindCurl\)/);
});

test("flax: how far on a cut stand is can be told at a glance: gold stubble, green shoots, buds, and flowers only when it is ripe", () => {
  const { f, left, run, wait } = field(node("a", 1)), c = new THREE.Color(), m = new THREE.Matrix4();
  // the stems' own colour under the bundle's tint, as the shader has it
  const look = () => { f.mesh.getColorAt(0, c); f.mesh.getMatrixAt(0, m); const col = (i: number) => new THREE.Vector3().setFromMatrixColumn(m, i).length(); return { red: (c.r * 0.32) / (c.g * 0.42), grown: col(1) / col(0) }; };
  run(0.1);
  const whole = look();
  left.set("a", 0);
  wait(75);
  run(0.1);
  const cut = look(), seen = [cut];
  assert.ok(cut.red > 1.25, "gold, where all around is green");
  for (const s of [55, 35, 15, 0]) { wait(s); run(0.1); seen.push(look()); }
  assert.ok(seen.slice(2).every((q) => q.red < 0.8), "green by half way");
  assert.ok(seen.every((q, i) => !i || q.grown > seen[i - 1].grown + 0.02), "and taller at every look");
  const sh = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>\n#include <project_vertex>", fragmentShader: "" };
  (f.mesh.material as THREE.Material).onBeforeCompile(sh as never, {} as never);
  const [, bud, b0, b1, flower, f0, f1] = sh.vertexShader.match(/1\.0 - ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), grown\) - ([\d.]+) \* smoothstep\(([\d.]+), ([\d.]+), grown\)/)!.map(Number);
  const open = (g: number) => bud * THREE.MathUtils.smoothstep(g, b0, b1) + flower * THREE.MathUtils.smoothstep(g, f0, f1);
  assert.equal(open(cut.grown), 0);
  assert.equal(open(seen[2].grown), 0, "no blue by half way");
  assert.ok(open(seen[4].grown) > 0.4 && open(seen[4].grown) < 0.65, "closed buds at the last");
  assert.ok(open(whole.grown) > 0.99, "open only when ripe");
});
