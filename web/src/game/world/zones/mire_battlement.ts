import * as THREE from "three";
import { tag } from "../../engine/tag";
import type { ModelTemplate } from "../../engine/models";
import { loadGobkit } from "../../play/gobkit";
import { npcQuality } from "../../play/npcs";
import type { Colliders } from "../collide";

const MODEL_URL = "/models/shared_building_stone_bridge.glb";
const MIRE_TINT = new THREE.Color(0x7a756a); // Match the Mire's wet stone.
const PLACEMENTS = [-98, -107] as const;

type Point = readonly [number, number];

function share(t: ModelTemplate) {
  t.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.userData.owner = "shared";
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.userData.owner = "shared";
  });
}

function placementAtZ(path: readonly Point[], z: number) {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    if (z < Math.min(az, bz) || z > Math.max(az, bz)) continue;
    const dz = bz - az;
    if (Math.abs(dz) < 1e-8) continue;
    const t = (z - az) / dz;
    const dx = bx - ax;
    const length = Math.hypot(dx, dz);
    return { x: ax + dx * t, z, dx: dx / length, dz: dz / length };
  }
  return null;
}

export function buildMireBattlement(
  root: THREE.Object3D,
  groundAt: (x: number, z: number) => number,
  col: Colliders,
  ox: number,
  path: readonly Point[],
): (x: number, z: number) => number {
  const none = () => -Infinity;
  if (npcQuality.detail === 0) return none; // Low is already over budget and must not get heavier.

  const placements = PLACEMENTS.flatMap((z) => {
    const p = placementAtZ(path, z);
    if (!p) return [];
    const nx = -p.dz;
    const nz = p.dx;
    const yaw = Math.atan2(-p.dz, p.dx);
    const maxGround = Math.max(
      ...[-4.5, -2.25, 0, 2.25, 4.5].flatMap((along) =>
        [-1.2, 0, 1.2].map((across) =>
          groundAt(
            ox + p.x + p.dx * along + nx * across,
            p.z + p.dz * along + nz * across,
          ),
        ),
      ),
    );
    return [{ x: ox + p.x, z: p.z, y: maxGround - 0.18 + 0.04, dx: p.dx, dz: p.dz, nx, nz, yaw }];
  });

  let loaded = false;
  void loadGobkit(MODEL_URL).then((t) => {
    t.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const material = mat as THREE.Material & { color?: THREE.Color };
        material.color?.multiply(MIRE_TINT);
      }
    });
    share(t);
    for (const p of placements) {
      const clone = t.scene.clone(true);
      clone.position.set(p.x, p.y, p.z);
      clone.rotation.y = p.yaw;
      clone.scale.multiplyScalar(1.5);
      clone.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.castShadow = mesh.receiveShadow = true;
      });
      root.add(tag(clone, "prop", "mire"));
      col.box(p.x + p.nx * 1.5, p.z + p.nz * 1.5, 9, 0.5, p.yaw);
      col.box(p.x - p.nx * 1.5, p.z - p.nz * 1.5, 9, 0.5, p.yaw);
    }
    loaded = true;
  }, () => {});

  // The walkable deck top (0.12 m × 1.5) between the parapets, so feet stand on the stone, not the bank below it.
  return (x, z) => {
    if (!loaded) return -Infinity;
    for (const p of placements) {
      const along = (x - p.x) * p.dx + (z - p.z) * p.dz;
      const across = (x - p.x) * p.nx + (z - p.z) * p.nz;
      if (Math.abs(along) <= 4.5 && Math.abs(across) <= 1.35) return p.y + 0.18;
    }
    return -Infinity;
  };
}
