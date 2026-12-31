import * as THREE from "three";

/** What a caster was like when the shadows were last drawn, and is like now. The two lists change places at a redraw. */
type Caster = { drawn: number[]; now: number[]; walk: number };
/** redraws in a row after which only the thing that caused them is asked first, and not the whole land */
const RUN = 3;
const direction = new THREE.Vector3();

export class ShadowCache {
  private zone?: string;
  private target = new THREE.Vector3();
  private direction = new THREE.Vector3();
  private casters = new Map<THREE.Mesh, Caster>();
  private walk = 0;
  /** redraws in a row so far, and what was last seen to call for one */
  private run = 0;
  private mover: THREE.Mesh | null = null;
  /** the last redraw was made without going through the land: what is known of the rest is older than the shadows are */
  private stale = false;

  invalidate() {
    this.zone = undefined;
    this.casters.clear();
    this.mover = null;
    this.run = 0;
  }

  needsUpdate(scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, zone: string) {
    const target = sun.target.position;
    direction.copy(sun.position).sub(target).normalize();
    const moved = this.zone !== zone || !this.target.equals(target)
      || this.direction.distanceToSquared(direction) > 0.0003 ** 2;
    if (moved) sun.shadow.updateMatrices(sun);
    const frustum = sun.shadow.getFrustum();
    // with someone walking about, every frame is redrawn: then the answer is known from the one look. The first frame
    // in which they stand still is drawn once more, for whatever else has happened meanwhile
    const known = this.run >= RUN && this.zone === zone && (moved || this.stirs(scene, camera, frustum));
    let dirty = moved || known || this.stale;
    this.stale = known;
    if (!known) {
      const walk = ++this.walk;
      let count = 0;
      scene.traverseVisible((object) => {
        const mesh = object as THREE.Mesh;
        if (!casts(mesh, camera, frustum)) return;
        count++;
        let c = this.casters.get(mesh);
        if (!c) this.casters.set(mesh, (c = { drawn: [], now: [], walk }));
        c.walk = walk;
        note(mesh, c.now);
        if (dirty || !(alwaysMoves(mesh) || differs(c))) return;
        dirty = true;
        this.mover = mesh;
      });
      if (count !== this.casters.size) dirty = true;
      if (dirty) for (const [mesh, c] of this.casters) {
        if (c.walk !== walk) this.casters.delete(mesh);
        else [c.drawn, c.now] = [c.now, c.drawn];
      }
    }
    this.run = dirty ? this.run + 1 : 0;
    if (dirty) {
      this.zone = zone;
      this.target.copy(target);
      this.direction.copy(direction);
    }
    return dirty;
  }

  /** Has the thing that called for the last redraw changed again since? */
  private stirs(scene: THREE.Scene, camera: THREE.Camera, frustum: THREE.Frustum) {
    const mesh = this.mover, c = mesh && this.casters.get(mesh);
    if (!mesh || !c) return false;
    let o: THREE.Object3D | null = mesh;
    while (o && o !== scene && o.visible) o = o.parent;
    if (o !== scene || !scene.visible || !casts(mesh, camera, frustum)) return false;
    if (alwaysMoves(mesh)) return true;
    note(mesh, c.now);
    if (!differs(c)) return false;
    [c.drawn, c.now] = [c.now, c.drawn];
    return true;
  }
}

const casts = (mesh: THREE.Mesh, camera: THREE.Camera, frustum: THREE.Frustum) =>
  mesh.isMesh && mesh.castShadow && mesh.layers.test(camera.layers) && (!mesh.frustumCulled || mesh.intersectsFrustum(frustum));

/** Texture-driven custom depth shaders can move vertices without changing mesh transforms. */
const alwaysMoves = (mesh: THREE.Mesh) =>
  !!mesh.customDepthMaterial && (!(mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.InstancedMesh).count > 0);

function differs({ drawn, now }: Caster) {
  if (drawn.length !== now.length) return true;
  for (let i = 0; i < now.length; i++) if (Math.abs(now[i]! - drawn[i]!) > 0.0001) return true;
  return false;
}

/** Writes down all that shapes its shadow, over what the list held before: this runs for every caster in every frame. */
function note(mesh: THREE.Mesh, out: number[]) {
  let n = 0;
  const matrix = (e: number[]) => { for (let i = 0; i < 16; i++) out[n++] = e[i]!; };
  const material = (m: THREE.Material) => { out[n++] = (m as THREE.Material & { id: number }).id; out[n++] = m.version; out[n++] = Number(m.visible); };
  matrix(mesh.matrixWorld.elements);
  const position = mesh.geometry.getAttribute("position");
  out[n++] = mesh.geometry.id;
  out[n++] = (position instanceof THREE.InterleavedBufferAttribute ? position.data.version : position?.version) ?? 0;
  if (Array.isArray(mesh.material)) mesh.material.forEach(material);
  else material(mesh.material);
  for (const v of mesh.morphTargetInfluences ?? []) out[n++] = v;
  const instances = mesh as THREE.InstancedMesh;
  if (instances.isInstancedMesh) { out[n++] = instances.count; out[n++] = instances.instanceMatrix.version; }
  const skin = mesh as THREE.SkinnedMesh;
  if (skin.isSkinnedMesh) for (const bone of skin.skeleton.bones) matrix(bone.matrixWorld.elements);
  out.length = n;
}
