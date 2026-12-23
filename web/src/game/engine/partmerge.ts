import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ModelActor } from "./models";

/**
 * Low tier: let the renderer skip a townsperson who is out of view. A skinned mesh is normally drawn wherever the camera
 * looks, because its bounds follow its bones; a fixed sphere wider than any pose and any held tool is safe instead.
 * Call it once the actor is sized and dressed, before it is placed in the world. `size` is 1 for a person.
 */
export function cullOutOfView(a: ModelActor, size = 1) {
  a.root.updateMatrixWorld(true);
  a.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = true;
    if (mesh.isSkinnedMesh) mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size, 0), 2.5 * size).applyMatrix4(mesh.matrixWorld.clone().invert());
  });
}

/**
 * A body painted in flat colours, one material each (the deer and the stag), is one draw per colour. Put each colour on
 * its vertices and give the skinned parts one shared material, so that mergeSkinnedParts can join them. A hit still
 * flashes the same: it scales the material's colour, which is now white. Call it once the actor has its final finish.
 */
export function paintVertices(a: ModelActor) {
  const looks = new Map<string, { mesh: THREE.SkinnedMesh; material: THREE.MeshStandardMaterial }[]>();
  const elsewhere = new Set<THREE.Material>();
  a.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.MeshStandardMaterial;
    const plain = mesh.isSkinnedMesh && material.isMeshStandardMaterial && !Object.values(material).some((v) => (v as THREE.Texture | null)?.isTexture);
    if (!plain) return void elsewhere.add(material);
    const look = [material.roughness, material.metalness, material.emissive.getHex(), material.emissiveIntensity, material.opacity, material.transparent, material.side, material.flatShading, material.depthWrite].join();
    looks.set(look, [...(looks.get(look) ?? []), { mesh, material }]);
  });
  for (const parts of looks.values()) {
    const shared = parts.find((p) => !elsewhere.has(p.material))?.material;
    if (!shared || new Set(parts.map((p) => p.material)).size < 2) continue;
    for (const { mesh, material } of parts) {
      const geometry = mesh.geometry.clone(); // the template's own stays as it is
      const had = material.vertexColors ? geometry.getAttribute("color") : undefined;
      const { r, g, b } = material.color;
      const paint = new Float32Array(geometry.getAttribute("position").count * 3);
      for (let i = 0; i < paint.length / 3; i++) paint.set([r * (had?.getX(i) ?? 1), g * (had?.getY(i) ?? 1), b * (had?.getZ(i) ?? 1)], i * 3);
      geometry.setAttribute("color", new THREE.BufferAttribute(paint, 3));
      mesh.geometry = geometry;
      a.ownGeometry(mesh);
    }
    for (const { mesh } of parts) mesh.material = shared;
    shared.color.setRGB(1, 1, 1);
    shared.vertexColors = true;
    shared.needsUpdate = true;
  }
}

/** PERF-03: join an actor's visible skinned parts that share a skeleton and a material into one SkinnedMesh. Returns draw calls saved. */
export function mergeSkinnedParts(a: ModelActor): number {
  a.root.updateMatrixWorld(true);

  const groups = new Map<THREE.Skeleton, Map<THREE.Material, THREE.SkinnedMesh[]>>();
  a.root.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.skeleton || Array.isArray(mesh.material)) return;
    if (mesh.bindMode !== THREE.AttachedBindMode || mesh.geometry.groups.length || Object.keys(mesh.geometry.morphAttributes).length) return;
    for (let parent: THREE.Object3D | null = mesh; parent; parent = parent.parent) {
      if (!parent.visible) return;
      if (parent === a.root) break;
    }

    let byMaterial = groups.get(mesh.skeleton);
    if (!byMaterial) groups.set(mesh.skeleton, (byMaterial = new Map()));
    const material = mesh.material as THREE.Material;
    let parts = byMaterial.get(material);
    if (!parts) byMaterial.set(material, (parts = []));
    parts.push(mesh);
  });

  let saved = 0;
  const identity = new THREE.Matrix4();
  for (const [skeleton, byMaterial] of groups) {
    for (const [material, parts] of byMaterial) {
      if (parts.length < 2) continue;
      const first = parts[0]!;
      const parent = first.parent;
      if (!parent) continue;

      const baseBind = first.bindMatrix.clone();
      const baseBindInverse = baseBind.clone().invert();
      const mixedIndexing = parts.some((part) => !!part.geometry.index) && parts.some((part) => !part.geometry.index);
      const geometries: THREE.BufferGeometry[] = [];
      let failed = false;

      for (const part of parts) {
        let geometry = part.geometry.clone();
        geometries.push(geometry);
        for (const [name, raw] of Object.entries(geometry.attributes)) {
          const attribute = raw as THREE.BufferAttribute;
          const components = [attribute.getX, attribute.getY, attribute.getZ, attribute.getW];
          if (name === "skinIndex") {
            const values = new Uint16Array(attribute.count * attribute.itemSize);
            for (let i = 0; i < attribute.count; i++) {
              for (let c = 0; c < attribute.itemSize; c++) {
                const get = components[c];
                if (!get) {
                  failed = true;
                  break;
                }
                values[i * attribute.itemSize + c] = get.call(attribute, i);
              }
              if (failed) break;
            }
            geometry.setAttribute(name, new THREE.Uint16BufferAttribute(values, attribute.itemSize, false));
          } else {
            const values = new Float32Array(attribute.count * attribute.itemSize);
            for (let i = 0; i < attribute.count; i++) {
              for (let c = 0; c < attribute.itemSize; c++) {
                const get = components[c];
                if (!get) {
                  failed = true;
                  break;
                }
                values[i * attribute.itemSize + c] = get.call(attribute, i);
              }
              if (failed) break;
            }
            geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, attribute.itemSize, false));
          }
          if (failed) break;
        }
        if (failed) break;

        if (mixedIndexing) {
          const expanded = geometry.toNonIndexed();
          if (expanded !== geometry) {
            geometries[geometries.length - 1] = expanded;
            geometry.dispose();
            geometry = expanded;
          }
        }
        const transform = baseBindInverse.clone().multiply(part.bindMatrix);
        if (!transform.equals(identity)) geometry.applyMatrix4(transform);
      }

      let merged: THREE.BufferGeometry | null = null;
      if (!failed) {
        try {
          merged = mergeGeometries(geometries, false);
        } catch {
          merged = null;
        }
      }
      for (const geometry of geometries) geometry.dispose();
      if (!merged) continue;

      const mesh = new THREE.SkinnedMesh(merged, material);
      mesh.name = "merged_parts";
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.frustumCulled = first.frustumCulled;
      mesh.renderOrder = first.renderOrder;
      mesh.position.copy(first.position);
      mesh.quaternion.copy(first.quaternion);
      mesh.scale.copy(first.scale);
      mesh.bind(skeleton, baseBind);
      parent.add(mesh);
      for (const part of parts) part.parent?.remove(part);
      a.ownGeometry(mesh);
      saved += parts.length - 1;
    }
  }
  return saved;
}
