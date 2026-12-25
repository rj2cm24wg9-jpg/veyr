import { BatchedMesh, Matrix4, Vector3, type BufferGeometry, type Camera, type Material, type Mesh, type Object3D, type Scene, type WebGLRenderer } from "three";

/**
 * Low: the stones and herbs you gather, scattered over a whole land, each used to be a draw of its own. Here they share one.
 * Each keeps its holder, which the game goes on shrinking and growing exactly as before; the batch reads it as it draws.
 * What is out of view is still left out, and nothing about what can be gathered, or where, is changed.
 */
export class NodeBatch extends BatchedMesh {
  private holders: Object3D[];
  private sizes: number[] = [];

  constructor(meshes: readonly Mesh<BufferGeometry>[], material: Material) {
    super(meshes.length, sum(meshes, (g) => g.getAttribute("position").count), sum(meshes, (g) => g.index!.count), material);
    this.name = "gather-nodes";
    this.castShadow = this.receiveShadow = true;
    this.holders = meshes.map((m) => m.parent!);
    this.position.copy(this.holders[0].position); // each is placed from here: lands lie thousands of metres out, where a phone's numbers are coarse
    // one draw takes only what every piece carries: a herb's sway beside a stone without it would stop the whole land from building
    const shared = (k: string) => meshes.every((m) => m.geometry.hasAttribute(k));
    const extra = [...new Set(meshes.flatMap((m) => Object.keys(m.geometry.attributes)))].filter((k) => !shared(k));
    for (const m of meshes) {
      for (const k of extra) m.geometry.deleteAttribute(k);
      this.addInstance(this.addGeometry(m.geometry));
      m.parent!.remove(m);
      m.geometry.dispose();
    }
    this.follow();
    this.computeBoundingSphere();
  }

  /** Takes over any size the game has changed since the last draw. */
  follow() {
    this.holders.forEach((h, i) => {
      if (h.scale.x === this.sizes[i]) return;
      this.sizes[i] = h.scale.x;
      h.updateMatrix();
      this.setMatrixAt(i, at.copy(h.matrix).setPosition(place.subVectors(h.position, this.position)));
    });
  }

  override onBeforeRender = (renderer: WebGLRenderer, scene: Scene, camera: Camera, geometry: BufferGeometry, material: Material) => {
    this.follow();
    (BatchedMesh.prototype.onBeforeRender as (...a: unknown[]) => void).call(this, renderer, scene, camera, geometry, material);
  };
}

const at = new Matrix4(), place = new Vector3();
const sum = (meshes: readonly Mesh<BufferGeometry>[], of: (g: BufferGeometry) => number) => meshes.reduce((n, m) => n + of(m.geometry), 0);
