import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { FarSmall } from "./far-small.ts";
import { setLowTierModels } from "./lowTier.ts";
import { alike } from "./together.ts";

const iron = () => new THREE.MeshLambertMaterial({ color: 0x6d7278 });
function land(things: THREE.Object3D[]) {
  setLowTierModels(() => true);
  const scene = new THREE.Scene(), root = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 2, 0.1, 1500);
  scene.add(root);
  if (things.length) root.add(...things);
  const far = new FarSmall(root, () => 390);
  root.add(far);
  camera.position.set(0, 0, 20);
  /** what the renderer does: moves are worked out, then the land is gone through, and this file is asked on the way */
  const draw = (n = 1) => {
    const seen: string[] = [];
    for (; n > 0; n--) {
      seen.length = 0;
      camera.updateMatrixWorld(true);
      scene.updateMatrixWorld();
      const go = (o: THREE.Object3D) => {
        if (!o.visible) return;
        if ((o as THREE.LOD).isLOD) (o as THREE.LOD).update(camera);
        const m = o as THREE.BatchedMesh;
        if (m.isMesh && m.layers.test(camera.layers)) {
          if (m.isBatchedMesh) for (let i = 0; i < m.instanceCount; i++) { if (m.getVisibleAt(i)) seen.push(where(m, i)); }
          else seen.push(`${m.name} itself`);
        }
        for (const c of o.children) go(c);
      };
      go(root);
    }
    return seen.sort();
  };
  const bunches = () => far.children.filter((c) => (c as THREE.BatchedMesh).isBatchedMesh) as THREE.BatchedMesh[];
  return { root, far, draw, bunches, camera };
}
const where = (b: THREE.BatchedMesh, i: number) => {
  const m = new THREE.Matrix4();
  b.getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m.premultiply(b.matrixWorld)).toArray().map((v) => +v.toFixed(2)).join();
};
const strap = (x: number, material: THREE.Material = iron(), w = 1) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1, 1), material);
  m.position.x = x;
  m.name = `strap${x}`;
  return m;
};

test("straps of the same iron are one draw, each where it was, and none is missing for a frame on the way", () => {
  const l = land([strap(1), strap(2, iron(), 1.5), strap(3)]);
  assert.deepEqual(l.draw(), ["1,0,0", "2,0,0", "3,0,0", "strap1 itself", "strap2 itself", "strap3 itself"], "first beside them");
  l.draw();
  assert.deepEqual(l.draw(), ["1,0,0", "2,0,0", "3,0,0"]);
  assert.equal(l.bunches().length, 1);
  const [b] = l.bunches();
  l.draw(20);
  assert.equal(l.bunches()[0], b, "and it is not made again while nothing changes");
});

test("a door swings, is hidden and is taken away by whoever made it", () => {
  const door = new THREE.Group(), a = strap(1), c = strap(5);
  door.add(a);
  const l = land([door, c]);
  l.draw(3);
  door.position.y = 4;
  assert.deepEqual(l.draw(), ["1,4,0", "5,0,0"], "at once, not a draw later");
  door.visible = false;
  assert.deepEqual(l.draw(), ["5,0,0"]);
  door.visible = true;
  assert.deepEqual(l.draw(), ["1,4,0", "5,0,0"]);
  door.removeFromParent();
  assert.ok(l.draw().includes("5,0,0"));
  assert.ok(a.layers.isEnabled(0), "it can be drawn wherever it goes next");
  assert.ok(!l.draw(3).includes("1,4,0"));
  assert.deepEqual(l.draw(), ["strap5 itself"], "one alone draws itself");
  assert.equal(l.bunches().length, 0);
});

test("one that begins to glow draws itself from then on, and is never out of sight", () => {
  const glow = iron(), a = strap(1, glow), l = land([a, strap(2), strap(3)]);
  l.draw(3);
  glow.emissive.set(0xff8800);
  for (let i = 0; i < 6; i++) {
    const seen = l.draw();
    assert.ok(seen.includes("1,0,0") || seen.includes("strap1 itself"), `${i}: ${seen}`);
    assert.ok(seen.includes("2,0,0") || seen.includes("strap2 itself"), `${i}: ${seen}`);
  }
  glow.emissive.set(0);
  assert.deepEqual(l.draw(8), ["2,0,0", "3,0,0", "strap1 itself"]);
});

test("only what looks the same is joined, and nothing worn, seen through or drawn in a way of its own", () => {
  const one = strap(0), key = alike(one);
  assert.ok(key);
  assert.equal(alike(strap(4)), key);
  const paint = (o: THREE.MeshLambertMaterialParameters) => alike(strap(0, new THREE.MeshLambertMaterial({ color: 0x6d7278, ...o })));
  for (const o of [{ color: 0x6d7279 }, { side: THREE.DoubleSide }, { map: new THREE.Texture() }, { fog: false }, { emissive: 0x010000 }]) assert.notEqual(paint(o), key, JSON.stringify(Object.keys(o)));
  assert.equal(paint({ transparent: true }), null);
  const loose = [strap(0), strap(4)];
  for (const m of loose as THREE.Mesh[]) m.geometry = m.geometry.toNonIndexed();
  assert.ok(alike(loose[0]!) && alike(loose[0]!) === alike(loose[1]!) && alike(loose[0]!) !== key, "with no list of corners, only with others that have none");
  const l = land(loose);
  l.draw(3);
  assert.equal(l.bunches().length, 1);
  const patched = iron();
  patched.onBeforeCompile = (s) => void (s.vertexShader += " ");
  assert.equal(alike(strap(0, patched)), null);
  const worn = strap(0), bone = new THREE.Bone();
  bone.add(worn);
  assert.equal(alike(worn), null);
  const busy = strap(0);
  busy.onBeforeRender = () => {};
  assert.equal(alike(busy), null);
  const mirrored = strap(0);
  mirrored.scale.x = -1;
  mirrored.updateMatrixWorld();
  assert.equal(alike(mirrored), null);
});

test("off Low everything draws itself again, and what was made is let go", () => {
  const l = land([strap(1), strap(2)]);
  l.draw(3);
  let freed = 0;
  const [b] = l.bunches();
  b!.geometry.addEventListener("dispose", () => freed++);
  (b!.material as THREE.Material).addEventListener("dispose", () => freed++);
  setLowTierModels(() => false);
  assert.deepEqual(l.draw(), ["1,0,0", "2,0,0"], "none is missing in the frame of the change");
  assert.deepEqual(l.draw(), ["strap1 itself", "strap2 itself"]);
  assert.equal(freed, 2);
  setLowTierModels(() => true);
  assert.deepEqual(l.draw(3), ["1,0,0", "2,0,0"]);
});

test("a surface marked as changed when nothing is, as a change of quality does elsewhere, stays joined", () => {
  const glow = iron(), l = land([strap(1, glow), strap(2)]);
  l.draw(3);
  glow.needsUpdate = true;
  assert.deepEqual(l.draw(6), ["1,0,0", "2,0,0"]);
});

test("nothing is asked of the phone for things behind you, and a land made while you were elsewhere is ready", () => {
  const l = land([strap(1), strap(2)]);
  l.draw(3);
  l.camera.position.z = -20;
  assert.deepEqual(l.draw(), []);
  assert.ok(!l.bunches()[0]!.visible);
  l.camera.position.z = 20;
  assert.deepEqual(l.draw(), ["1,0,0", "2,0,0"], "back at once");
  setLowTierModels(() => true);
  const root = new THREE.Group();
  root.visible = false;
  root.add(strap(1), strap(2));
  assert.equal(new FarSmall(root, () => 390).children.length, 1);
});
