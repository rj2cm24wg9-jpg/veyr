import * as THREE from "three";

export class ShadowCache {
  private zone?: string;
  private target = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private snapshots = new Map<THREE.Object3D, (number | string)[]>();

  invalidate() {
    this.zone = undefined;
    this.snapshots.clear();
  }

  needsUpdate(scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, zone: string) {
    const target = sun.target.position;
    const direction = sun.position.clone().sub(target).normalize();
    const moved = this.zone !== zone || !this.target.equals(target)
      || this.direction.distanceToSquared(direction) > 0.0003 ** 2;
    if (moved) sun.shadow.updateMatrices(sun);
    const frustum = sun.shadow.getFrustum();
    const current = new Map<THREE.Object3D, (number | string)[]>();
    let dirty = moved;
    scene.traverseVisible((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.castShadow || !mesh.layers.test(camera.layers)
        || (mesh.frustumCulled && !mesh.intersectsFrustum(frustum))) return;
      const position = mesh.geometry.getAttribute("position");
      const version = position instanceof THREE.InterleavedBufferAttribute ? position.data.version : position?.version;
      const values: (number | string)[] = [...mesh.matrixWorld.elements, mesh.geometry.id, version ?? 0];
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of materials) values.push(mat.uuid, mat.version, Number(mat.visible));
      values.push(...(mesh.morphTargetInfluences ?? []));
      const instances = mesh as THREE.InstancedMesh;
      if (instances.isInstancedMesh) values.push(instances.count, instances.instanceMatrix.version);
      const skin = mesh as THREE.SkinnedMesh;
      if (skin.isSkinnedMesh) for (const bone of skin.skeleton.bones) values.push(...bone.matrixWorld.elements);
      // Texture-driven custom depth shaders can move vertices without changing mesh transforms.
      if (mesh.customDepthMaterial && (!instances.isInstancedMesh || instances.count > 0)) dirty = true;
      const previous = this.snapshots.get(mesh);
      if (!previous || values.length !== previous.length
          || values.some((v, i) => {
            const old = previous[i];
            return typeof v === "number" && typeof old === "number" ? Math.abs(v - old) > 0.0001 : v !== old;
          })) dirty = true;
      current.set(mesh, values);
    });
    if (current.size !== this.snapshots.size) dirty = true;
    if (dirty) {
      this.zone = zone;
      this.target.copy(target);
      this.direction.copy(direction);
      this.snapshots = current;
    }
    return dirty;
  }
}
