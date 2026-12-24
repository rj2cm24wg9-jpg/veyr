import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { farLevel, thinFarBody } from "./far-body.ts";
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
  assert.deepEqual([200, 27, 20, 5].map(farLevel), [0, 0, 1, 2]);
  const p = person();
  await thinFarBody(p.actor);
  const whole = p.first.index!.count;
  assert.ok(drawn(p.mesh, 14).length < whole);
  assert.equal(drawn(p.mesh, 14, 30).length, whole);
  assert.equal(drawn(p.mesh, 14, 60, 844).length, whole, "a phone held upright shows people larger");
  setLowTierModels(() => false);
  assert.equal(drawn(p.mesh, 100).length, p.first.index!.count);
});
