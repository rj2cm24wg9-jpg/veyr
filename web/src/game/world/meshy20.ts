import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { loadGobkit } from "../play/gobkit";
import { tag } from "../engine/tag";
import type { ModelTemplate } from "../engine/models";
import type { Colliders } from "./collide";

/**
 * MESHY-20 (visuals only): eight Meshy library models (CC-BY-4.0, CREDITS.md) placed in the overworld. No new items, stats,
 * AI, quests, spawns or saves. They load through the KTX2-aware loader in play/gobkit.ts (their atlas is embedded KTX2).
 *
 *   hammer    held by the smith NPC in place of the code-built hammer (play/weapons.ts); Medium and High
 *   well      one fixed placement in Hearthfen             \
 *   pumpkins  patches on the Hearthfen plot at the west     |  hidden on Low (as is the hammer: measured +1 call, +1.8k tris there): the tier is over budget, so
 *   scythe    leaning on that plot's fence                  |  nothing is added there that does not replace
 *   exorcist  one static NPC, rest of the Walking clip      |  a model in the same role
 *   demon     one static landmark statue, outside the east gate (no encounter slot takes a static model)
 *   boulders  scatter on the south road (one instanced draw call)
 *   badgers   two static animals beside the deer spawns (no rig, no movement)
 */
export const MESHY20 = {
  hammer: "/models/shared_weapon_hammer_stonebound.glb",
  scythe: "/models/shared_tool_scythe_a.glb",
  pumpkin: "/models/over_crop_pumpkin_mature.glb",
  badger: "/models/shared_creature_badger_a.glb",
  exorcist: "/models/shared_npc_exorcist_silent.glb",
  demon: "/models/shared_boss_demon_red.glb",
  boulder: "/models/over_rock_boulder_crystal.glb",
  well: "/models/over_prop_well_wishing.glb",
} as const;

type At = { x: number; z: number; yaw?: number; scale?: number };

/** the cached template's geometry and materials are shared by every clone: never disposed with a zone */
function share(t: ModelTemplate) {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
  });
}

export function buildMeshy20(parent: THREE.Object3D, groundAt: (x: number, z: number) => number, col: Colliders, quality: "low" | "medium" | "high") {
  if (quality === "low") return; // see the header: Low shows none of them
  const root = new THREE.Group();
  root.name = "meshy20";
  const place = (o: THREE.Object3D, p: At, lift = 0) => {
    o.position.set(p.x, groundAt(p.x, p.z) + lift, p.z);
    o.rotation.y = p.yaw ?? 0;
    if (p.scale) o.scale.multiplyScalar(p.scale);
    return o;
  };
  const single = (url: string, p: At, radius = 0, lift = 0) =>
    loadGobkit(url).then((t) => {
      share(t);
      const o = place(tag(t.scene.clone(true), "prop", "over"), p, lift);
      root.add(o);
      if (radius) col.circle(p.x, p.z, radius);
      return o;
    }, () => null);
  const instanced = (url: string, spots: At[], radius = 0, lift = 0) =>
    loadGobkit(url).then((t) => {
      share(t);
      let mesh: THREE.Mesh | undefined;
      t.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
      if (!mesh) return;
      mesh.updateWorldMatrix(true, false);
      const im = tag(new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length), "prop", "over");
      im.castShadow = im.receiveShadow = true;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3();
      spots.forEach((p, i) => {
        s.setScalar(p.scale ?? 1);
        m.compose(new THREE.Vector3(p.x, groundAt(p.x, p.z) + lift, p.z), q.setFromAxisAngle(up, p.yaw ?? 0), s).multiply(mesh!.matrixWorld);
        im.setMatrixAt(i, m);
        if (radius) col.circle(p.x, p.z, radius * (p.scale ?? 1));
      });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      root.add(im);
    }, () => {});

  // Hearthfen
  void single(MESHY20.well, { x: -0.5, z: 8.5, yaw: 0.35 }, 1.0);
  void instanced(MESHY20.pumpkin, [
    { x: -22.2, z: 4.3, yaw: 0.4 }, { x: -20.1, z: 4.6, yaw: 2.1, scale: 0.9 }, { x: -22.4, z: 7.6, yaw: 4.0, scale: 0.95 },
    { x: -20.0, z: 7.9, yaw: 5.3 }, { x: -21.2, z: 6.0, yaw: 1.2, scale: 0.8 },
  ], 0.5, -0.04);
  // the scythe leans on the plot's east fence: foot on the ground, head tipped over the rail
  void single(MESHY20.scythe, { x: -18.0, z: 6.2, yaw: 0.25 }).then((o) => { if (o) o.rotation.set(0, 0.25, 0.3, "YXZ"); });
  void loadGobkit(MESHY20.exorcist).then((t) => {
    share(t);
    const o = cloneSkinned(t.scene);
    tag(o, "actor", "over");
    place(o, { x: 2.6, z: 11.2, yaw: Math.PI + 0.6 });
    // its own Walking clip, held at the first frame: a standing figure, not a walk on the spot
    const clip = t.clips.get("Walking") ?? [...t.clips.values()][0];
    if (clip) { const mixer = new THREE.AnimationMixer(o); mixer.clipAction(clip).play(); mixer.setTime(0); }
    o.traverse((c) => { if ((c as THREE.SkinnedMesh).isSkinnedMesh) c.frustumCulled = false; });
    root.add(o);
    col.circle(2.6, 11.2, 0.4);
  }, () => {});
  // outside the east gate, facing the village
  void single(MESHY20.demon, { x: 37, z: -2.5, yaw: -Math.PI / 2 - 0.2 }, 1.4);
  // south road scatter and the wildlife
  void instanced(MESHY20.boulder, [
    { x: -9, z: 35, yaw: 0.5 }, { x: 8, z: 36, yaw: 2.2, scale: 1.2 }, { x: -15, z: 29, yaw: 4.1, scale: 0.8 },
    { x: 15, z: 30, yaw: 1.3, scale: 0.9 }, { x: -4, z: 26, yaw: 5.6, scale: 1.1 }, { x: 20, z: 36, yaw: 3.3 },
  ], 0.7);
  void single(MESHY20.badger, { x: 44.2, z: 64.6, yaw: 2.4 });
  void single(MESHY20.badger, { x: -31, z: 120.5, yaw: 5.0 });
  parent.add(root);
}
