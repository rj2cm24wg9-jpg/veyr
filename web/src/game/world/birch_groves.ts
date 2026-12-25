import * as THREE from "three";
import { distToPolyline, rng } from "../engine/noise";
import { tag } from "../engine/tag";
import { loadGobkit } from "../play/gobkit";
import type { ModelTemplate } from "../engine/models";
import type { Colliders } from "./collide";
import { buildOathVerge } from "./oath_verge";
import { CLEARINGS, GATE, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, VILLAGE } from "./layout";

// The 2-tri impostor is omitted because its single quad can disappear edge-on at random yaws.
export const BIRCH_LODS = [
  "/models/over_tree_birch_a.glb",
  "/models/over_tree_birch_a_lod1.glb",
  "/models/over_tree_birch_a_lod2.glb",
] as const;

const LOD_DIST = [0, 30, 60] as const;
/** Where the trunk stands in the model: half a metre beside its middle. A birch is planted by its trunk, for its wall is there, and there its ground is kept. */
export const TRUNK = { x: -0.035, z: 0.5 };
const byTheTrunk = new THREE.Matrix4().makeTranslation(-TRUNK.x, 0, -TRUNK.z);
const PATHS = [PATH_MAIN, PATH_EAST, PATH_CAMP, PATH_SHRINE];

export const GROVES: readonly { x: number; z: number; r: number; n: number }[] = [
  { x: -50, z: 30, r: 9, n: 7 },
  { x: -28, z: 52, r: 8, n: 6 },
  { x: 28, z: 58, r: 9, n: 7 },
  { x: 50, z: 40, r: 8, n: 6 },
  { x: -70, z: 48, r: 9, n: 7 },
  { x: -58, z: 80, r: 9, n: 7 },
];

type Grove = (typeof GROVES)[number];
type Spot = { x: number; z: number; yaw: number; scale: number };

export function groveSpots(g: Grove, index: number, clear: (x: number, z: number) => boolean): Spot[] {
  const random = rng(0x51ec + index);
  const spots: Spot[] = [];

  for (let i = 0; i < g.n; i++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * g.r;
      const x = g.x + Math.cos(angle) * radius;
      const z = g.z + Math.sin(angle) * radius;
      if (!clear(x, z)) continue;
      if (CLEARINGS.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 2)) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r + 6) continue;
      if (x > GATE.x - 6) continue;
      if (PATHS.some((path) => distToPolyline(x, z, path) < 4.5)) continue;
      if (spots.some((s) => Math.hypot(x - s.x, z - s.z) < 2.6)) continue;
      spots.push({ x, z, yaw: random() * Math.PI * 2, scale: 0.85 + random() * 0.3 });
      break;
    }
  }

  return spots;
}

function share(template: ModelTemplate) {
  template.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.userData.owner = "shared";
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.userData.owner = "shared";
  });
}

/** Returns where its trees stand, on Low as well, which draws none of them: their ground is not to be dug on any preset. */
export function buildBirchGroves(
  parent: THREE.Object3D,
  groundAt: (x: number, z: number) => number,
  col: Colliders,
  clear: (x: number, z: number) => boolean,
  quality: "low" | "medium" | "high",
): readonly Spot[] {
  buildOathVerge(parent, groundAt, clear);
  const groves = GROVES.map((g, index) => ({ g, spots: groveSpots(g, index, clear) })), trees = groves.flatMap(({ spots }) => spots);
  if (quality === "low") return trees;

  void Promise.all(BIRCH_LODS.map((url) => loadGobkit(url))).then((templates) => {
    for (const template of templates) share(template);
    for (const { g, spots } of groves) {
      if (!spots.length) continue;
      const y = groundAt(g.x, g.z);
      const lod = tag(new THREE.LOD(), "foliage", "over");
      lod.name = "birch-grove";
      lod.position.set(g.x, y, g.z);

      templates.forEach((template, level) => {
        let mesh: THREE.Mesh | undefined;
        template.scene.traverse((o) => {
          if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
        });
        if (!mesh) return;
        mesh.updateWorldMatrix(true, false);
        const instances = new THREE.InstancedMesh(mesh.geometry, mesh.material, spots.length);
        instances.name = `birch-grove@${g.x},${g.z}`;
        instances.castShadow = level < 2;
        instances.receiveShadow = true;
        const matrix = new THREE.Matrix4();
        const rotation = new THREE.Quaternion();
        const up = new THREE.Vector3(0, 1, 0);
        const scale = new THREE.Vector3();
        for (const [i, spot] of spots.entries()) {
          matrix.compose(
            new THREE.Vector3(spot.x - g.x, groundAt(spot.x, spot.z) - y - 0.05, spot.z - g.z),
            rotation.setFromAxisAngle(up, spot.yaw),
            scale.setScalar(spot.scale),
          ).multiply(byTheTrunk).multiply(mesh.matrixWorld);
          instances.setMatrixAt(i, matrix);
        }
        instances.instanceMatrix.needsUpdate = true;
        instances.computeBoundingSphere();
        lod.addLevel(instances, LOD_DIST[level]);
      });
      lod.addLevel(new THREE.Object3D(), 150);
      parent.add(lod);
      for (const spot of spots) col.circle(spot.x, spot.z, 0.35 * spot.scale);
    }
  }, () => {});
  return trees;
}
