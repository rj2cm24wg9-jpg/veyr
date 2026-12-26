import * as THREE from "three";

/**
 * Low tier: things that look alike, each a draw of its own, drawn in one. A gate's six iron straps, a mill's eight boards,
 * the banners down a wall: small, plain, and made one by one. The things themselves stay where they are and go on being
 * swung, shown, hidden and taken away by whoever made them; they are only no longer drawn, by layer. In their stead one
 * mesh holds a copy of each shape, and before every draw takes up where each now stands and whether it is to be seen.
 *
 * Alike is told by what a material says, not by which it is, so a dozen copies of one iron count as one. A thing whose
 * look is then changed is let go again for good, and draws itself.
 */
export const HIDDEN = 31;
/** heavier than this and a thing has far shapes of its own to choose from (far-body.ts) */
const HEAVIEST = 1200;

type Plain = THREE.MeshStandardMaterial;
type Thing = THREE.Mesh<THREE.BufferGeometry, Plain>;
type Member = { mesh: Thing; material: Plain; version: number; moved: number; geometry: THREE.BufferGeometry; shape: number; leaving: boolean; gone: boolean };

const UNTOUCHED = new THREE.MeshBasicMaterial().customProgramCacheKey();
/** what a material holds that says nothing of how it looks */
const ASIDE = new Set(["uuid", "name", "id", "version", "userData", "_listeners", "onBeforeCompile", "customProgramCacheKey", "clone"]);

/** What a material looks like, in words; null if it cannot be told. */
function look(m: THREE.Material): string | null {
  // a drawn-over shader may read what is not here; what is seen through must be drawn in its turn
  if (m.transparent || !m.visible || m.customProgramCacheKey() !== UNTOUCHED) return null;
  const words: string[] = [];
  for (const [key, v] of Object.entries(m)) {
    if (ASIDE.has(key) || v === null || v === undefined) continue;
    if (typeof v !== "object") words.push(`${key}=${v}`);
    else if ((v as THREE.Texture).isTexture) words.push(`${key}=${(v as THREE.Texture).uuid}`);
    else if (key === "defines") words.push(`${key}=${JSON.stringify(v)}`);
    else if (typeof v.toArray === "function") words.push(`${key}=${v.toArray().join()}`);
    else return null;
  }
  return words.sort().join(" ");
}

/** Things with the same words can be drawn as one; null for what must be drawn by itself. */
export function alike(mesh: THREE.Mesh): string | null {
  const o = mesh as THREE.Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; isSkinnedMesh?: boolean };
  const g = mesh.geometry;
  if (o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || Array.isArray(mesh.material) || !g.attributes.position) return null;
  if ((g.index ?? g.attributes.position).count > HEAVIEST * 3 || g.drawRange.start || g.drawRange.count !== Infinity || Object.keys(g.morphAttributes).length) return null;
  if (mesh.renderOrder || mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return null;
  if (!(mesh.matrixWorld.determinant() > 0)) return null; // turned inside out, or shrunk to nothing just now
  for (let q = mesh.parent; q; q = q.parent) if ((q as THREE.Bone).isBone || q.userData.cat === "actor") return null; // worn or carried, and may be taken to another land
  const paint = look(mesh.material);
  if (paint === null) return null;
  const shape = Object.entries(g.attributes).map(([k, a]) => `${k}:${a.itemSize}${a.normalized}${a.array.constructor.name}${(a as THREE.BufferAttribute).gpuType}`).sort();
  return `${shape.join()} ${!!g.index} ${mesh.receiveShadow} ${mesh.castShadow} ${paint}`;
}

/** Has nobody touched it since it was joined? Asked for every thing before every draw, so only of what is ever changed. */
function untouched({ mesh, material: m, version, moved, geometry }: Member, as: Plain) {
  return (
    mesh.material === m && m.version === version && mesh.geometry === geometry && at(geometry).version === moved && m.visible && m.transparent === as.transparent &&
    m.opacity === as.opacity && m.map === as.map && m.side === as.side && m.roughness === as.roughness && m.metalness === as.metalness &&
    m.emissiveIntensity === as.emissiveIntensity && (!m.color || m.color.equals(as.color)) && (!m.emissive || m.emissive.equals(as.emissive))
  );
}

const at = (g: THREE.BufferGeometry) => g.attributes.position as THREE.BufferAttribute;
const place = new THREE.Matrix4();
const changed: Member[] = [];
const ball = new THREE.Sphere();

class Bunch extends THREE.BatchedMesh {
  readonly members: Member[];
  readonly key: string;
  /** drawn at least once: only then are the things themselves put away, so that none is missing for a frame */
  drawn = false;
  private from = new THREE.Vector3();

  constructor(key: string, things: Thing[]) {
    const first = things[0]!, shapes = [...new Set(things.map((t) => t.geometry))];
    const paint = first.material.clone();
    super(things.length, sum(shapes, (g) => g.attributes.position!.count), sum(shapes, (g) => g.index?.count ?? 0), paint);
    this.name = "together";
    this.key = key;
    this.castShadow = first.castShadow;
    this.receiveShadow = first.receiveShadow;
    this.frustumCulled = false; // each thing in it is looked at by itself
    this.sortObjects = false;
    // placed from the first of them: lands lie thousands of metres out, where a phone's numbers are coarse
    this.from.setFromMatrixPosition(first.matrixWorld);
    this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false;
    this.matrixWorld.setPosition(this.from);
    const ids = new Map(shapes.map((g) => [g, this.addGeometry(g)]));
    this.members = things.map((mesh) => ({ mesh, material: mesh.material, version: mesh.material.version, moved: at(mesh.geometry).version, geometry: mesh.geometry, shape: this.addInstance(ids.get(mesh.geometry)!), leaving: false, gone: false }));
  }

  /** Where each now stands, and whether it is seen. Returns those that must draw themselves from now on. */
  follow(land: THREE.Object3D, faint: ReadonlySet<THREE.Mesh>, view: THREE.Frustum) {
    this.visible = false;
    changed.length = 0;
    for (const m of this.members) {
      let o: THREE.Object3D | null = m.mesh, seen = !m.leaving && !faint.has(m.mesh);
      for (; o && o !== land; o = o.parent) seen &&= o.visible;
      m.gone = !o;
      if (!m.leaving && (m.gone || !this.keeps(m))) changed.push(m);
      seen &&= !m.gone;
      this.setVisibleAt(m.shape, seen);
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (seen && !this.visible) this.visible = view.intersectsSphere(ball.copy(m.geometry.boundingSphere!).applyMatrix4(m.mesh.matrixWorld));
      const now = m.mesh.matrixWorld.elements, was = this.getMatrixAt(m.shape, place).elements;
      const x = now[12]! - this.from.x, y = now[13]! - this.from.y, z = now[14]! - this.from.z;
      let still = was[12] === Math.fround(x) && was[13] === Math.fround(y) && was[14] === Math.fround(z);
      for (let i = 0; still && i < 11; i++) still = was[i] === Math.fround(now[i]!);
      if (!still) this.setMatrixAt(m.shape, place.copy(m.mesh.matrixWorld).setPosition(x, y, z));
    }
    return changed;
  }

  /** Does it still look as it did when it was joined? */
  keeps(m: Member) {
    if (untouched(m, this.material as Plain)) return true;
    // marked as changed though nothing is: going to another quality and back does that to every surface
    if (m.version === m.mesh.material.version || m.moved !== at(m.mesh.geometry).version || m.mesh.geometry !== m.geometry || m.mesh.material !== m.material || alike(m.mesh) !== this.key) return false;
    m.version = m.material.version;
    return untouched(m, this.material as Plain);
  }
}

const sum = (shapes: readonly THREE.BufferGeometry[], of: (g: THREE.BufferGeometry) => number) => shapes.reduce((n, g) => n + of(g), 0);

export class Together {
  private bunches = new Map<string, Bunch>();
  private held = new Map<THREE.Mesh, { b: Bunch; m: Member }>();
  /** its look was changed while it was joined: it draws itself */
  private loose = new WeakSet<THREE.Mesh>();
  /** bunches whose things have changed: they go on being drawn for the frame in which their things come back */
  private spent: Bunch[] = [];
  private land: THREE.Object3D;
  private by: THREE.Object3D;

  constructor(land: THREE.Object3D, by: THREE.Object3D) {
    this.land = land;
    this.by = by;
  }

  has(mesh: THREE.Mesh) {
    return this.held.has(mesh);
  }

  /** What a thing met on the walk through the land may be joined by: words that others may share, or null. */
  kind(mesh: THREE.Mesh) {
    if (this.loose.has(mesh)) return null;
    const h = this.held.get(mesh);
    return h && h.b.keeps(h.m) ? h.b.key : alike(mesh);
  }

  /** All the small things in the land and the kind of each, as last found: sorts them into bunches, and leaves a bunch alone if it is as it was. */
  sort(things: Iterable<{ mesh: THREE.Mesh; kind: string | null }>, faint: ReadonlySet<THREE.Mesh>) {
    const kinds = new Map<string, Thing[]>();
    for (const { mesh, kind: key } of things) {
      if (this.loose.has(mesh)) continue;
      const b = this.held.get(mesh)?.b;
      if (b && b.key !== key) this.loose.add(mesh); // changed since: it may well change again
      if (key === null) continue;
      const kind = kinds.get(key);
      if (kind) kind.push(mesh as Thing);
      else kinds.set(key, [mesh as Thing]);
    }
    for (const [key, b] of this.bunches) {
      const now = kinds.get(key);
      // one that is only hidden for now keeps its place
      if (now) for (const m of b.members) if (!m.leaving && !m.gone && !now.includes(m.mesh) && !this.loose.has(m.mesh)) now.push(m.mesh);
      if (now && now.length === b.members.length && now.every((m) => this.held.get(m)?.b === b)) kinds.delete(key);
      else this.part(key, b, faint);
    }
    for (const [key, things] of kinds) {
      if (things.length < 2) continue;
      const b = new Bunch(key, things);
      this.bunches.set(key, b);
      this.by.add(b);
      for (const m of b.members) this.held.set(m.mesh, { b, m });
    }
  }

  /** Before every draw, once it is known what is too faint to see. */
  follow(faint: ReadonlySet<THREE.Mesh>, view: THREE.Frustum) {
    for (const b of this.spent) b.follow(this.land, faint, view);
    for (const b of this.bunches.values()) {
      if (b.drawn) for (const m of b.members) if (!m.leaving) m.mesh.layers.set(HIDDEN);
      for (const m of b.follow(this.land, faint, view)) {
        // shown again now, and gone from the bunch at the next draw: the land may have been looked through already
        m.leaving = true;
        if (!m.gone) this.loose.add(m.mesh);
        this.release(m.mesh, b, faint);
      }
      b.drawn = true;
    }
  }

  /** Lets go of what the last draw still needed. Called first. */
  tidy() {
    for (const b of this.spent) free(b);
    this.spent.length = 0;
  }

  clear(faint: ReadonlySet<THREE.Mesh>) {
    for (const [key, b] of this.bunches) this.part(key, b, faint);
  }

  private part(key: string, b: Bunch, faint: ReadonlySet<THREE.Mesh>) {
    for (const m of b.members) this.release(m.mesh, b, faint);
    this.bunches.delete(key);
    this.spent.push(b);
  }

  private release(mesh: THREE.Mesh, b: Bunch, faint: ReadonlySet<THREE.Mesh>) {
    if (this.held.get(mesh)?.b !== b) return;
    this.held.delete(mesh);
    mesh.layers.set(faint.has(mesh) ? HIDDEN : 0);
  }
}

function free(b: Bunch) {
  b.removeFromParent();
  b.dispose();
  (b.material as THREE.Material).dispose();
}
