import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { BIRCH_LODS, GROVES, TRUNK, buildBirchGroves, groveSpots } = await import("./birch_groves.ts");
const { Colliders } = await import("./collide.ts");
const { CLEARINGS, VILLAGE } = await import("./layout.ts");

test("groveSpots is deterministic and respects its radius, spacing, and clearings", () => {
  for (const [index, g] of GROVES.entries()) {
    const spots = groveSpots(g, index, () => true);
    assert.deepEqual(spots, groveSpots(g, index, () => true));
    assert.ok(spots.length <= g.n);

    for (const [i, spot] of spots.entries()) {
      assert.ok(Math.hypot(spot.x - g.x, spot.z - g.z) <= g.r + 1e-9);
      assert.ok(Math.hypot(spot.x - VILLAGE.x, spot.z - VILLAGE.z) >= VILLAGE.r + 6 - 1e-9);
      for (const clearing of CLEARINGS) {
        assert.ok(Math.hypot(spot.x - clearing.x, spot.z - clearing.z) >= clearing.r + 2 - 1e-9);
      }
      for (const other of spots.slice(i + 1)) {
        assert.ok(Math.hypot(spot.x - other.x, spot.z - other.z) >= 2.6 - 1e-9);
      }
    }
  }
});

test("groveSpots respects the clear callback", () => {
  for (const [index, g] of GROVES.entries()) {
    const spots = groveSpots(g, index, (x) => x > g.x);
    assert.ok(spots.length <= g.n);
    assert.ok(spots.every((spot) => spot.x > g.x));
  }
});

test("Low draws no birches and has no walls where they would be, and still tells where they stand", () => {
  const root = new THREE.Group(), wood = new THREE.Group(), col = new Colliders();
  wood.userData.gathered = { add() {} }; // the wood's own ferns, which the road's join on Low
  root.add(wood);
  const trees = buildBirchGroves(root, () => 0, col, () => true, "low");
  assert.deepEqual(trees, GROVES.flatMap((g, index) => groveSpots(g, index, () => true)));
  assert.ok(trees.length >= 36 && trees.every((t) => !col.hit(t.x, t.z, 0.5)));
  assert.equal(root.children.length, 1);
});

test("the trunk of every detail level is where TRUNK says: there a birch has its wall, and there its ground may not be dug", async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: "KHR_texture_basisu", loadTexture: async () => new THREE.DataTexture(new Uint8Array(4), 1, 1) }) as never);
  for (const url of BIRCH_LODS) {
    const file = readFileSync(new URL(`../../../public${url}`, import.meta.url));
    const { scene } = await loader.parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, "");
    scene.updateMatrixWorld(true);
    const foot = new THREE.Box3(), v = new THREE.Vector3();
    scene.traverse((o) => {
      const at = (o as THREE.Mesh).geometry?.getAttribute("position");
      for (let i = 0; at && i < at.count; i++) if (v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).y < 1) foot.expandByPoint(v);
    });
    const middle = foot.getCenter(new THREE.Vector3()), size = foot.getSize(v);
    assert.ok(Math.hypot(middle.x - TRUNK.x, middle.z - TRUNK.z) < 0.08, `${url} stands at ${middle.x.toFixed(2)}, ${middle.z.toFixed(2)}`);
    assert.ok(size.x > 0.3 && size.x < 1 && size.z > 0.3 && size.z < 1, `${url}: that is its trunk and nothing else`);
  }
});
