import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import * as THREE from "three";
import { ChunkBatch, Scatter, fernGeo, onLeafAtlas, rockGeo, treeGeo } from "./kit.ts";
import { setLowTierModels } from "./lowTier.ts";

const mat = new THREE.MeshBasicMaterial();
const sway = { from: 5, scale: 10 };
const tris = (g: THREE.BufferGeometry) => g.index!.count / 3;
/** triangles the batch would draw now, from the index the GPU gets */
const drawn = (root: THREE.Object3D) => root.children.reduce((n, o) => {
  const m = o as THREE.Mesh, count = m.geometry.drawRange.count;
  return n + (m.visible ? (Number.isFinite(count) ? count : m.geometry.index!.count) / 3 : 0);
}, 0);
afterEach(() => setLowTierModels(() => false));

/** a near and a distant oak in one 64 m chunk, with a rock and a mushroom-like plant that is not drawn far off */
function woodland() {
  const oak = treeGeo("oak", 1), rock = onLeafAtlas(rockGeo(1)), farRock = onLeafAtlas(rockGeo(1, true, 0x8a847a, 0));
  const batch = new ChunkBatch(64, 180), root = new THREE.Group();
  batch.lodNear = 32;
  batch.add("leaf", mat, oak.whole, 4, 0, 4, 0, 1, 1, true, sway, oak.far);
  batch.add("leaf", mat, oak.whole, 60, 0, 60, 0, 1, 1, true, sway, oak.far);
  batch.add("leaf", mat, rock, 6, 0, 4, 0, 1, 1, true, { from: 0, scale: Infinity }, farRock, 70);
  batch.add("leaf", mat, rock, 8, 0, 4, 0, 1, 1, true, { from: 0, scale: Infinity }, null, 28);
  batch.build(root);
  return { batch, root, oak, rock: tris(rock), farRock: tris(farRock) };
}

test("low: each plant takes the detail its own distance asks for, in one mesh a chunk", () => {
  setLowTierModels(() => true);
  const { batch, root, oak, rock, farRock } = woodland();
  const distant = tris(oak.far.userData.distant);
  assert.equal(root.children.length, 1);
  assert.ok(tris(oak.whole) > tris(oak.far) && tris(oak.far) > distant);
  batch.cull(4, 4);
  assert.equal(drawn(root), tris(oak.whole) + distant + rock * 2);
  batch.cull(60, 60);
  assert.equal(drawn(root), distant + tris(oak.whole), "rocks past their reach are not drawn");
  batch.cull(4, 50);
  assert.equal(drawn(root), tris(oak.far) * 2 + farRock);
  batch.cull(400, 400);
  assert.equal(drawn(root), 0);
});

test("low: the drawn index only ever names whole triangles of the plants it shows", () => {
  setLowTierModels(() => true);
  const { batch, root } = woodland();
  batch.cull(4, 4);
  const g = (root.children[0] as THREE.Mesh).geometry, at = g.getAttribute("position");
  for (let i = 0; i < g.drawRange.count; i += 3) {
    const x = [0, 1, 2].map((k) => at.getX(g.index!.getX(i + k)));
    assert.ok(Math.max(...x) - Math.min(...x) < 20, "a triangle must not join two trees");
  }
});

test("low: standing on the switch line does not flicker", () => {
  setLowTierModels(() => true);
  const { batch, root } = woodland();
  batch.cull(4, 34);
  const before = drawn(root);
  batch.cull(4, 36.5);
  assert.equal(drawn(root), before);
});

test("low, then a higher tier: every plant comes back in full", () => {
  setLowTierModels(() => true);
  const { batch, root, oak, rock } = woodland();
  batch.cull(60, 60);
  setLowTierModels(() => false);
  batch.cull(20, 20);
  assert.equal(drawn(root), tris(oak.whole) * 2 + rock * 2);
});

test("medium and high keep one plain mesh with everything in it", () => {
  const { batch, root, oak, rock } = woodland();
  batch.cull(60, 60);
  assert.equal(root.children.length, 1);
  assert.equal(drawn(root), tris(oak.whole) * 2 + rock * 2);
});

test("low: walking refreshes at most two chunks a tick, and every chunk catches up", () => {
  setLowTierModels(() => true);
  const oak = treeGeo("oak", 1), batch = new ChunkBatch(64, 180), root = new THREE.Group();
  batch.lodNear = 32;
  for (let x = 4; x < 190; x += 6) for (let z = 4; z < 60; z += 12) batch.add("leaf", mat, oak.whole, x, 0, z, 0, 1, 1, true, sway, oak.far);
  batch.build(root);
  const versions = () => root.children.map((o) => (o as THREE.Mesh).geometry.index!.version);
  batch.cull(20, 30);
  let x = 20;
  for (; x < 160; x += 1.5) { // 6 m/s, culled four times a second
    const was = versions();
    batch.cull(x, 30);
    assert.ok(versions().filter((v, i) => v !== was[i]).length <= 2);
  }
  for (let i = 0; i < 4; i++) batch.cull(x + 3, 30);
  const walked = drawn(root);
  batch.cull(x + 3, 1000);
  batch.cull(x + 3, 30);
  assert.ok(Math.abs(walked - drawn(root)) < tris(oak.whole) * 6, "walking there and arriving there show the same wood, but for trees held on the line");
});

test("Low gathers the ferns round the viewer into one draw, growing each in rather than popping it", () => {
  const sow = () => {
    const s = new Scatter([{ geo: fernGeo(), mat: new THREE.MeshBasicMaterial() }], 64, 70), root = new THREE.Group();
    for (let i = 0; i < 1600; i++) s.add(((i % 40) - 20) * 6, 0, (Math.floor(i / 40) - 20) * 6);
    s.build(root);
    return { s, root };
  };
  setLowTierModels(() => true);
  try {
    const { s, root } = sow(), mesh = root.children[0] as THREE.InstancedMesh, m = new THREE.Matrix4();
    assert.equal(root.children.length, 1);
    const shown = (x: number) => {
      s.cull(x, 0, 58);
      const out = new Map<string, number>();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        assert.ok(mesh.boundingSphere!.containsPoint(new THREE.Vector3().setFromMatrixPosition(m)));
        out.set(`${m.elements[12]},${m.elements[14]}`, Math.hypot(m.elements[0], m.elements[1], m.elements[2]));
      }
      return out;
    };
    let was = shown(0);
    assert.ok(was.get("0,0") === 1 && was.get("18,0") === 1, "all of them stand near the viewer");
    for (let x = 1; x < 40; x++) {
      const now = shown(x);
      for (const k of new Set([...was.keys(), ...now.keys()])) assert.ok(Math.abs((was.get(k) ?? 0) - (now.get(k) ?? 0)) < 0.2, `${k} jumped`);
      was = now;
    }
    s.cull(0, 0, 0);
    assert.equal(mesh.visible, false);
    s.cull(39, 0, 58);
    assert.equal(mesh.visible, true);
    s.cull(5000, 0, 58);
    assert.equal(mesh.visible, false);
  } finally {
    setLowTierModels(() => false);
  }
  assert.ok(sow().root.children.length > 1, "other tiers keep their blocks");
});
