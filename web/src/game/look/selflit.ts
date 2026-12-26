import * as THREE from "three";

/**
 * Some of the generated models (the archer, the wolf, the rat) arrive as pure metal that glows with its own painted
 * colour: they took no light from the sun or a fire and shone flat in the dark. Wherever a model's glow is only its colour
 * map a second time, it becomes ordinary cloth, skin and fur that the world can light. Returns how many were changed.
 */
export function lightByTheWorld(root: THREE.Object3D): number {
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const m = material as THREE.MeshPhysicalMaterial;
      if (done.has(m) || !m.map || !m.emissiveMap || m.emissiveMap.source !== m.map.source) continue;
      m.emissive.setRGB(0, 0, 0);
      m.emissiveMap = null;
      if (!m.metalnessMap) m.metalness = 0;
      if (!m.roughnessMap) m.roughness = 0.82;
      m.specularColor?.setRGB(1, 1, 1);
      m.needsUpdate = true;
      done.add(m);
    }
  });
  return done.size;
}
