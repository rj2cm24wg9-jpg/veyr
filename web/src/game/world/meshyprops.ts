import * as THREE from "three";
import { loadGobkit } from "../play/gobkit";
import { tag, type Cat } from "../engine/tag";

/**
 * MESHY-19: models from the Meshy library (CC-BY-4.0, see CREDITS.md) placed in the world as props. The world's own
 * dressing is merged procedural geometry; there is no slot for a loaded model, so these ride an InstancedMesh per model
 * part: one draw call per part however many are placed. The loader is the one the Gobkit bodies use (Meshopt + KTX2).
 * Visuals only: collision, spawning and rules stay with the caller.
 */
export const MESHY = {
  birch: "/models/over_tree_birch_a.glb",
  birchLod1: "/models/over_tree_birch_a_lod1.glb",
  birchLod2: "/models/over_tree_birch_a_lod2.glb",
  boulder: "/models/over_rock_boulder_weathered.glb",
  drum: "/models/shared_prop_drum_a.glb",
  hammer: "/models/shared_tool_hammer_builder.glb",
  crossbow: "/models/shared_weapon_crossbow_a.glb",
  guardian: "/models/shared_npc_guardian_mossmound.glb",
} as const;

/** x, y (ground), z in the parent's space; yaw in radians; uniform scale (the model is already in metres); `lean` tips it about its base. */
export type Spot = { x: number; y: number; z: number; yaw: number; s: number; lean?: number };

const prepared = new WeakSet<THREE.Material>();
const counts = { placed: 0, models: new Set<string>() };
/** what has been placed so far (the developer overlay and the bench can read it) */
export const meshyStats = () => ({ placed: counts.placed, models: [...counts.models] });

/**
 * Places `spots` of the model at `url` under `root` once it has loaded. A model that fails to load leaves the spot empty:
 * nothing is lost that was there before, as callers keep their own stand-in or none.
 */
export function placeMeshy(root: THREE.Object3D, url: string, spots: Spot[], cat: Cat = "prop"): Promise<void> {
  if (!spots.length) return Promise.resolve();
  return loadGobkit(url).then(
    (tpl) => {
      tpl.scene.updateMatrixWorld(true);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tip = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), fwd = new THREE.Vector3(0, 0, 1), v = new THREE.Vector3(), sc = new THREE.Vector3();
      tpl.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) {
          if (prepared.has(mat)) continue;
          prepared.add(mat);
          // the game has no image-based lighting yet (engine/models.ts floors roughness the same way)
          const std = mat as THREE.MeshStandardMaterial;
          if (std.isMeshStandardMaterial) { std.roughness = Math.max(std.roughness, 0.85); std.metalness = 0; }
          mat.userData.owner = "shared";
        }
        mesh.geometry.userData.owner = "shared";
        const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length);
        spots.forEach((p, i) => {
          q.setFromAxisAngle(up, p.yaw);
          if (p.lean) q.multiply(tip.setFromAxisAngle(fwd, p.lean));
          m.compose(v.set(p.x, p.y, p.z), q, sc.setScalar(p.s)).multiply(mesh.matrixWorld);
          inst.setMatrixAt(i, m);
        });
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.castShadow = true;
        inst.receiveShadow = true;
        tag(inst, cat);
        root.add(inst);
      });
      counts.placed += spots.length;
      counts.models.add(url);
    },
    () => {},
  );
}
