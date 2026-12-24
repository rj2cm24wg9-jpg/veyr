import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { farLevel, thinFarBody, thinFarThing } from "./far-body.ts";
import { setLowTierModels } from "./lowTier.ts";
import type { ModelActor } from "./models.ts";

/** a person-sized body on two bones, painted top and bottom from different swatches */
function person() {
  const g = new THREE.CapsuleGeometry(0.25, 1.3, 12, 40).translate(0, 0.9, 0);
  const pos = g.getAttribute("position"), uv = g.getAttribute("uv");
  const bone: number[] = [], weight: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const top = pos.getY(i) > 0.9 ? 1 : 0;
    bone.push(top, 0, 0, 0);
    weight.push(1, 0, 0, 0);
    uv.setXY(i, top ? 0.9 : 0.1, 0.5);
  }
  g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(bone, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
  const mesh = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
  const hip = new THREE.Bone(), chest = new THREE.Bone();
  hip.add(chest);
  mesh.add(hip);
  mesh.bind(new THREE.Skeleton([hip, chest]));
  const root = new THREE.Group().add(mesh);
  const owned: THREE.Object3D[] = [];
  return { mesh, first: g, owned, actor: { root, ownGeometry: (o: THREE.Object3D) => void owned.push(o) } as unknown as ModelActor };
}
function drawn(mesh: THREE.SkinnedMesh, metres: number, fov = 60, tall = 390) {
  const camera = new THREE.PerspectiveCamera(fov, 2, 0.1, 500);
  camera.position.set(0, 0, metres);
  camera.updateMatrixWorld(true);
  mesh.updateMatrixWorld(true);
  mesh.onBeforeRender({ getDrawingBufferSize: (v: THREE.Vector2) => v.set(tall * 2, tall) } as never, null as never, camera, mesh.geometry, mesh.material as THREE.Material, null as never);
  const { start, count } = mesh.geometry.drawRange;
  return Array.from(mesh.geometry.index!.array.slice(start, start + count));
}

test("near by, a townsperson is drawn exactly as made; far off, with fewer triangles over the same vertices", async () => {
  setLowTierModels(() => true);
  const p = person();
  const whole = Array.from(p.first.index!.array);
  await thinFarBody(p.actor);
  const [near, mid, far] = [12.5, 14, 28].map((d) => drawn(p.mesh, d));
  assert.deepEqual(near, whole);
  assert.ok(mid.length > 0 && mid.length < near.length * 0.7, `${mid.length / 3} of ${near.length / 3}`);
  assert.ok(far.length > 0 && far.length < mid.length, `${far.length / 3} of ${mid.length / 3}`);
  assert.ok([...mid, ...far].every((i) => i < p.first.getAttribute("position").count));
  assert.ok(drawn(p.mesh, 5).length === whole.length, "walking back up to them brings the whole body back");
});

test("the outline and the paint of a far body stay where they were", async () => {
  setLowTierModels(() => true);
  const p = person();
  await thinFarBody(p.actor);
  const pos = p.first.getAttribute("position"), uv = p.first.getAttribute("uv");
  const box = (list: number[]) => new THREE.Box3().setFromPoints(list.map((i) => new THREE.Vector3().fromBufferAttribute(pos, i)));
  const a = box(drawn(p.mesh, 5)), b = box(drawn(p.mesh, 60));
  for (const [x, y] of [[a.min, b.min], [a.max, b.max]]) assert.ok(x.distanceTo(y) < 0.08, `${x.distanceTo(y)}`);
  const far = drawn(p.mesh, 60);
  assert.ok(far.some((i) => uv.getX(i) > 0.5) && far.some((i) => uv.getX(i) < 0.5), "both cloths are still worn");
});

test("the shared body is left alone, the copy is freed with the person, and a shadow gets the whole body", async () => {
  setLowTierModels(() => true);
  const p = person(), before = p.first.index;
  await thinFarBody(p.actor);
  assert.notEqual(p.mesh.geometry, p.first);
  assert.equal(p.first.index, before);
  assert.deepEqual(p.owned, [p.mesh]);
  drawn(p.mesh, 60);
  p.mesh.onBeforeShadow(null as never, null as never, null as never, null as never, null as never, null as never, null as never);
  assert.equal(p.mesh.geometry.drawRange.count, before!.count);
});

test("a body whose paint is cut into islands is still made light far off, and as it was near by", async () => {
  setLowTierModels(() => true);
  const p = person(), g = p.first, was = g.index!.array, list: number[] = [], from: number[] = [];
  // every triangle an island of its own: the same places, other paint
  const own = new Map<string, number>();
  for (let t = 0; t < was.length / 3; t++) for (let k = 0; k < 3; k++) {
    const v = was[t * 3 + k]!, key = `${t}:${v}`;
    if (!own.has(key)) own.set(key, from.push(v) - 1);
    list.push(own.get(key)!);
  }
  for (const name of Object.keys(g.attributes)) {
    const a = g.getAttribute(name) as THREE.BufferAttribute, to = new THREE.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)(from.length * a.itemSize), a.itemSize);
    from.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) to.setComponent(i, k, a.getComponent(v, k)); });
    g.setAttribute(name, to);
  }
  const paint = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < from.length; i++) paint.setX(i, paint.getX(i) + (Math.floor(i / 3) % 2) * 0.3); // and no two that touch alike
  g.setIndex(list);
  await thinFarBody(p.actor);
  assert.deepEqual(drawn(p.mesh, 5), list);
  assert.ok(drawn(p.mesh, 60).length > list.length * 0.7, "its paint keeps its seams while anyone could see them move");
  assert.ok(drawn(p.mesh, 90).length < list.length / 2, `${drawn(p.mesh, 90).length} of ${list.length}`);
});

test("the size of the file's own units does not matter, nor does a rig that scales them", async () => {
  setLowTierModels(() => true);
  const counts = [];
  for (const k of [1, 100]) {
    const p = person();
    p.first.scale(k, k, k);
    p.actor.root.scale.setScalar(1 / k);
    await thinFarBody(p.actor);
    counts.push(drawn(p.mesh, 40).length);
  }
  assert.ok(Math.abs(counts[0]! - counts[1]!) <= counts[0]! * 0.05, `${counts}`);
});

test("parts already joined for one person are thinned in place, with no spare copy", async () => {
  setLowTierModels(() => true);
  const p = person();
  p.mesh.name = "merged_parts";
  await thinFarBody(p.actor);
  assert.equal(p.mesh.geometry, p.first);
  assert.ok(drawn(p.mesh, 40).length < drawn(p.mesh, 5).length);
});

test("a zoomed-in view, or a switch to a higher quality, shows the whole body", async () => {
  setLowTierModels(() => true);
  assert.deepEqual([200, 27, 20, 8, 5].map(farLevel), [0, 0, 1, 2, 3]);
  const p = person();
  await thinFarBody(p.actor);
  const whole = p.first.index!.count;
  assert.ok(drawn(p.mesh, 14).length < whole);
  assert.equal(drawn(p.mesh, 14, 30).length, whole);
  assert.equal(drawn(p.mesh, 14, 60, 844).length, whole, "a phone held upright shows people larger");
  setLowTierModels(() => false);
  assert.equal(drawn(p.mesh, 100).length, p.first.index!.count);
});

test("those who share a body share one thinned copy, and the file's own is let go by each as it changes over", async () => {
  setLowTierModels(() => true);
  const a = person(), b = person();
  b.mesh.geometry = a.first;
  let freed = 0;
  a.first.addEventListener("dispose", () => freed++);
  await Promise.all([a, b].map((p) => thinFarBody(p.actor)));
  assert.notEqual(a.mesh.geometry, a.first);
  assert.equal(b.mesh.geometry, a.mesh.geometry);
  assert.equal(freed, 2, "b may have put it back on the card after a let it go");
  const near = drawn(b.mesh, 5).length;
  assert.ok(drawn(a.mesh, 60).length < near, "each picks for itself, as it is drawn");
  assert.equal(drawn(b.mesh, 5).length, near);
});

const ball = (size: number, g = new THREE.SphereGeometry(1, 48, 32) as THREE.BufferGeometry) => {
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
  m.scale.setScalar(size);
  m.updateMatrixWorld(true);
  return m as unknown as THREE.SkinnedMesh;
};

test("the same stone made large is not thinned as the small one was", async () => {
  setLowTierModels(() => true);
  const small = ball(0.2), large = ball(5, small.geometry), alone = ball(5);
  for (const m of [small, large, alone]) await thinFarThing(m);
  for (const d of [20, 40, 100]) assert.equal(drawn(large, d).length, drawn(alone, d).length);
});

test("what cannot be made simpler is left as it was, with no copy", async () => {
  setLowTierModels(() => true);
  const parts = new THREE.BufferGeometry(), at: number[] = [], index: number[] = [];
  for (let i = 0; i < 1500; i++) {
    const x = (i % 40) * 3, z = Math.floor(i / 40) * 3;
    at.push(x, 0, z, x + 2, 0, z, x, 2, z);
    index.push(i * 3, i * 3 + 1, i * 3 + 2);
  }
  parts.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setIndex(index);
  const m = ball(1, parts);
  await thinFarThing(m);
  assert.equal(m.geometry, parts);
  assert.equal(parts.index!.count, 4500);
});

test("a boulder far off is thinned; something reshaped as you play is not touched", async () => {
  setLowTierModels(() => true);
  const stone = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial());
  await thinFarThing(stone);
  assert.ok(drawn(stone as unknown as THREE.SkinnedMesh, 90).length < drawn(stone as unknown as THREE.SkinnedMesh, 5).length / 4);
  const shifting = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial());
  (shifting.geometry.getAttribute("position") as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  const was = shifting.geometry;
  await thinFarThing(shifting);
  assert.equal(shifting.geometry, was);
  assert.equal(was.drawRange.count, Infinity);
});
