import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FarSmall, showing } from "./far-small.ts";
import { setLowTierModels } from "./lowTier.ts";

function land() {
  const scene = new THREE.Scene(), root = new THREE.Group();
  scene.fog = new THREE.FogExp2(0xffffff, 0.007);
  scene.add(root);
  const put = (w: number, material: THREE.Material = new THREE.MeshLambertMaterial()) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, w, w), material);
    root.add(m);
    return m;
  };
  const far = new FarSmall(root, () => 390);
  root.add(far);
  const from = (metres: number, turns = 7) => {
    const camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1500);
    camera.position.set(0, 0, metres);
    camera.updateMatrixWorld(true);
    scene.updateMatrixWorld(true);
    for (let i = 0; i < turns; i++) far.update(camera);
  };
  /** by itself, or in the one mesh that draws all that look like it (together.ts) */
  const drawn = (m: THREE.Object3D) =>
    m.layers.test(new THREE.PerspectiveCamera().layers) ||
    far.children.some((b) => (b as unknown as { members: { mesh: THREE.Object3D; shape: number }[] }).members.some((q) => q.mesh === m && (b as THREE.BatchedMesh).getVisibleAt(q.shape)));
  return { scene, root, put, far, from, drawn };
}

test("a plank far down a hazy road is left out, and is back before you could see it", () => {
  setLowTierModels(() => true);
  const l = land(), plank = l.put(0.8), house = l.put(8);
  l.from(20);
  assert.ok(l.drawn(plank));
  l.from(230);
  assert.ok(!l.drawn(plank));
  assert.ok(l.drawn(house), "what makes up the view stays");
  assert.ok(plank.visible, "whoever else hides and shows it is not disturbed");
  l.from(100);
  assert.ok(l.drawn(plank));
});

test("nothing is left out while a phone could still show it", () => {
  // half a pixel of difference in clear air, more than that in haze
  assert.ok(showing(1, 100, 338, 0.007) > 1);
  assert.ok(showing(1, 230, 338, 0) > 1);
  assert.ok(showing(1, 230, 338, 0.007) < 0.5);
  setLowTierModels(() => true);
  const l = land(), beacon = l.put(0.8, new THREE.MeshLambertMaterial({ fog: false }));
  const glow = l.put(0.3, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true }));
  l.from(230);
  assert.ok(l.drawn(beacon) && l.drawn(glow), "a thing the haze does not touch, or added light, is still seen");
});

test("a long thin thing counts for what it covers, one whose own point is elsewhere is left alone", () => {
  setLowTierModels(() => true);
  const l = land(), plank = l.put(1), wall = l.put(1), moved = l.put(1);
  plank.scale.set(4, 0.1, 0.1);
  wall.scale.set(4, 4, 0.2);
  moved.geometry.translate(0, 0, 190); // joined where it stands: its own point is far from it
  l.from(200);
  assert.ok(!l.drawn(plank));
  assert.ok(l.drawn(wall) && l.drawn(moved));
});

test("a thing that comes back towards you is drawn again without waiting to be looked for", () => {
  setLowTierModels(() => true);
  const l = land(), hen = l.put(0.5);
  l.from(230);
  assert.ok(!l.drawn(hen));
  hen.position.z = 215;
  l.from(230, 7);
  assert.ok(l.drawn(hen));
});

test("a far person is judged by how tall they stand, whatever unit their rig is in", () => {
  setLowTierModels(() => true);
  const l = land(), hip = new THREE.Bone(), head = new THREE.Bone();
  head.position.y = 90; // centimetres
  hip.add(head);
  const body = new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial());
  body.add(hip);
  body.bind(new THREE.Skeleton([hip, head]));
  const actor = new THREE.Group().add(body);
  actor.scale.setScalar(0.01);
  l.root.add(actor);
  l.from(120);
  assert.ok(l.drawn(body));
  l.from(230);
  assert.ok(!l.drawn(body));
});

test("foes far off get their far shapes, one copy for the pack, gone when their own is; not the player, nor one made up for itself", async () => {
  setLowTierModels(() => true);
  const l = land(), shape = new THREE.CapsuleGeometry(0.25, 1.3, 12, 40);
  const n = shape.getAttribute("position").count, one = () => {
    const hip = new THREE.Bone(), head = new THREE.Bone(), body = new THREE.SkinnedMesh(shape, new THREE.MeshLambertMaterial());
    head.position.y = 1.7;
    body.add(hip.add(head));
    body.bind(new THREE.Skeleton([hip, head]));
    l.root.add(body);
    return body;
  };
  shape.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  shape.setAttribute("skinWeight", new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const standIn = one(), gone = one(), a = one(), b = one(), player = one(), made = one(); // looked at from the last to the first
  b.skeleton.bones[1]!.position.y = 1.5; // caught in another pose
  b.skeleton.bones[1]!.scale.setScalar(1.15);
  standIn.geometry = shape.clone();
  gone.geometry = shape.clone();
  const spare = [standIn.geometry, gone.geometry];
  player.position.z = 60;
  made.name = "merged_parts";
  l.from(70); // all found, and then:
  standIn.visible = false;
  gone.removeFromParent();
  for (let i = 0; i < 60; i++) {
    l.from(70);
    await new Promise((r) => setTimeout(r, 5));
  }
  assert.notEqual(a.geometry, shape);
  assert.equal(a.geometry, b.geometry);
  assert.equal(player.geometry, shape);
  assert.equal(made.geometry, shape);
  assert.deepEqual([standIn.geometry, gone.geometry], spare, "no work for a body that has given way to another");
  let freed = 0;
  a.geometry.addEventListener("dispose", () => freed++);
  shape.dispose();
  assert.equal(freed, 1);
});

test("what works as it is drawn goes on working, however small and far (the toy soldier's lead: world/toy-find.ts)", () => {
  setLowTierModels(() => true);
  const l = land();
  const speck = l.put(0.001, new THREE.MeshBasicMaterial()), spark = l.put(0.075, new THREE.MeshBasicMaterial()), listener = l.put(0.2);
  speck.frustumCulled = spark.frustumCulled = false; // each says it is to be drawn wherever it is
  listener.onBeforeRender = () => {};
  l.scene.fog = new THREE.FogExp2(0xffffff, 0.04); // foul weather
  l.from(230);
  assert.ok([speck, spark, listener].every(l.drawn));
});

test("high up, where the air is thinner, a thing is kept longer", () => {
  assert.ok(showing(1.8, 194, 338, 0.007, 20) > 1.5 * showing(1.8, 194, 338, 0.007));
});

test("a land of thousands is looked through a little at a time", () => {
  setLowTierModels(() => true);
  const l = land(), all = Array.from({ length: 1000 }, () => l.put(0.8));
  l.from(230, 6);
  assert.ok(all.some((m) => l.drawn(m)));
  l.from(230, 24);
  assert.ok(all.every((m) => !l.drawn(m)));
});

test("a land with nothing new in it is not gone through again and again, and what is put into it is found at once", () => {
  setLowTierModels(() => true);
  const l = land(), chest = new THREE.Group();
  l.root.add(chest);
  l.put(0.8);
  l.from(230, 3);
  let looked = 0;
  Object.defineProperty(chest, "visible", { get: () => (looked++, true) });
  l.from(230, 60);
  assert.ok(looked > 0 && looked < 4, `${looked} times in 60 draws`);
  const late = l.put(0.8);
  l.from(230, 7);
  assert.ok(!l.drawn(late));
});

test("the renderer asks it, once for each draw", () => {
  const far = new FarSmall(new THREE.Group(), () => 390) as unknown as { isLOD: boolean; autoUpdate: boolean };
  assert.ok(far.isLOD && far.autoUpdate);
});

test("a switch to a higher quality brings everything back at once", () => {
  setLowTierModels(() => true);
  const l = land(), plank = l.put(0.8);
  l.from(230);
  assert.ok(!l.drawn(plank));
  setLowTierModels(() => false);
  l.from(230, 1);
  assert.ok(l.drawn(plank));
});

test("things added later are found, and one hidden by its owner is let go", () => {
  setLowTierModels(() => true);
  const l = land();
  l.from(230);
  const late = l.put(0.8);
  l.from(230, 70);
  assert.ok(!l.drawn(late));
  late.visible = false;
  l.from(230, 70);
  assert.ok(l.drawn(late), "when its owner shows it again, it is drawn");
});
