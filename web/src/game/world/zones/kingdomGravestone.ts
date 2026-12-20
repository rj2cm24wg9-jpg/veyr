import * as THREE from "three";

export const BROKEN_GRAVESTONE = {
  url: "/models/kingdom_prop_gravestone_broken.glb",
  x: 5.2,
  z: -27,
} as const;

export function placeBrokenGravestone(
  root: THREE.Group,
  source: THREE.Object3D | undefined,
  ox: number,
  groundAt: (x: number, z: number) => number,
  yaw: number,
): boolean {
  if (!source?.getObjectByProperty("isMesh", true)) return false;
  const marker = source.clone();
  marker.name = "harrenvale-broken-gravestone";
  const { x, z } = BROKEN_GRAVESTONE;
  marker.position.set(ox + x, groundAt(ox + x, z), z);
  marker.rotation.y = yaw;
  marker.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => m.clone()) : mesh.material.clone();
    mesh.castShadow = false;
  });
  root.add(marker);
  return true;
}
