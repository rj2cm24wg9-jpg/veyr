import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clipGroundSpeed, gaitPick, NPC_PACE_REF } from "./gait.ts";

const expected = new Map([
  ["forger", 0.691],
  ["mouser", 0.649],
  ["miner", 0.610],
  ["lumber", 0.728],
  ["outrider", 0.828],
]);

async function load(file: string): Promise<any> {
  const bytes = readFileSync(new URL(`../../../public/models/${file}`, import.meta.url));
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({
    name: "KHR_texture_basisu",
    loadTexture: async () => new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1),
  } as any));
  return loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    "",
  );
}

test("walking ground speed matches stance reference in body heights per second", async (t) => {
  for (const [npc, expectedRatio] of expected) {
    await t.test(npc, async () => {
      const gltf = await load(`shared_npc_${npc}_a.glb`);
      const clip = gltf.animations.find((animation: THREE.AnimationClip) => animation.name === "Walking");
      assert.ok(clip, `${npc} Walking clip exists`);
      const height = new THREE.Box3();
      const root = gltf.scene as THREE.Object3D;
      root.updateMatrixWorld(true);
      const rootInverse = root.matrixWorld.clone().invert();
      root.traverse((object) => {
        if (!(object as THREE.SkinnedMesh).isSkinnedMesh) return;
        const mesh = object as THREE.SkinnedMesh;
        mesh.skeleton.update();
        mesh.computeBoundingBox();
        if (mesh.boundingBox) {
          height.union(mesh.boundingBox.clone().applyMatrix4(rootInverse.clone().multiply(mesh.matrixWorld)));
        }
      });
      const bodyHeight = height.max.y - height.min.y;
      const speed = clipGroundSpeed(root, clip);
      const ratio = speed / bodyHeight;
      console.log(`${npc}: ground speed ${speed.toFixed(3)} root units/s, H=${bodyHeight.toFixed(3)}, ${ratio.toFixed(3)} H/s`);
      assert.ok(
        Math.abs(ratio - expectedRatio) <= expectedRatio * 0.03,
        `${npc}: measured ${ratio.toFixed(6)} H/s, expected ${expectedRatio}`,
      );
    });
  }
});

test("gaitPick matches walking and running speed, with the requested clamps", () => {
  assert.deepEqual(gaitPick(1.35, 1.35, 3.2), { clip: "walk", rate: 1 });
  assert.deepEqual(gaitPick(3.2, 1.35, 3.2), { clip: "run", rate: 1 });
  assert.deepEqual(gaitPick(3.2, 1.35, undefined), { clip: "walk", rate: 1.8 });
  const walkV = 1.4;
  assert.deepEqual(gaitPick(0.7, walkV, undefined), { clip: "walk", rate: 0.7 / walkV });
});

test("gaitPick with a NaN speed falls back to the slowest walk rate, never NaN", () => {
  const pick = gaitPick(Number.NaN, 1.4, 4);
  assert.equal(pick.clip, "walk");
  assert.equal(pick.rate, 0.4);
  assert.ok(Number.isFinite(gaitPick(Number.POSITIVE_INFINITY, 1.4, 4).rate));
});

test("NPC pace conversion uses one shared reference speed on both sides", () => {
  // npcs.ts divides actual speed by NPC_PACE_REF into pose.move;
  // npcdress.ts multiplies it back before gaitPick. If the two literals
  // drift apart every NPC walk cycle runs at the wrong rate.
  assert.equal(NPC_PACE_REF, 1.35);
  const npcs = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8");
  const dress = readFileSync(new URL("./npcdress.ts", import.meta.url), "utf8");
  assert.ok(npcs.includes("this.speed / NPC_PACE_REF"), "npcs.ts must divide by NPC_PACE_REF");
  assert.ok(dress.includes("p.move * NPC_PACE_REF"), "npcdress.ts must multiply by NPC_PACE_REF");
});
