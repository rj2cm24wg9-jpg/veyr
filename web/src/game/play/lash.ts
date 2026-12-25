/**
 * FIGURES-01: the kennelmaster's whip. A handle in the fist and a lash that hangs from it, drags over the flagstones and flies after a
 * blow: a chain of links under gravity, drawn as one thin tube in the space of the body that holds it. Looks only: his reach is his attack's.
 */
import * as THREE from "three";

/** Metres: the lash, in how many links, and the handle before it. */
export const LASH = { long: 2.2, links: 14, handle: 0.32 } as const;
const { long, links, handle } = LASH;
const LINK = long / links, SIDES = 5, STEP = 1 / 60, FOOT = -0.09;
/** Rings of the tube: the two ends of the handle, then every joint of the lash. */
const RINGS = 3 + links;
const thick = (ring: number) => (ring === 0 ? 0.021 : ring === 1 ? 0.026 : THREE.MathUtils.lerp(0.0165, 0.0055, (ring - 2) / links));

const V = () => new THREE.Vector3();
const root = V(), way = V(), was = V(), d = V(), tangent = V(), side = V(), over = V(), corner = V(), centre = V(), inverse = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), AWAY = new THREE.Vector3(1, 0, 0);

export class Lash {
  readonly mesh: THREE.Mesh;
  private now = Array.from({ length: links + 1 }, V);
  private old = Array.from({ length: links + 1 }, V);
  private foot = V();
  private ready = false;

  constructor(material: THREE.Material) {
    const g = new THREE.BufferGeometry(), index: number[] = [], colour: number[] = [], hide = [new THREE.Color(0x3a2618), new THREE.Color(0x2a1a10), new THREE.Color(0x8a6546), new THREE.Color(0xb39a78)];
    for (let r = 0; r < RINGS; r++) for (let i = 0; i < SIDES; i++) {
      const c = r < 2 ? hide[r] : hide[2].clone().lerp(hide[3], (r - 2) / links).multiplyScalar(r % 2 ? 0.78 : 1);
      colour.push(c.r, c.g, c.b);
      if (r) { const a = (r - 1) * SIDES + i, b = (r - 1) * SIDES + ((i + 1) % SIDES); index.push(a, a + SIDES, b + SIDES, a, b + SIDES, b); }
    }
    g.setIndex(index);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
    g.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.castShadow = true;
  }

  /** The joints of the lash in the world, the first at the handle's end. */
  points(): readonly THREE.Vector3[] { return this.now; }

  /** `hand` holds the handle along its +y; `space` is what the mesh hangs in; `floor` the height of the ground there. Both matrices are up to date. */
  follow(hand: THREE.Object3D, space: THREE.Object3D, floor: number, dt: number) {
    way.setFromMatrixColumn(hand.matrixWorld, 1).normalize();
    this.foot.setFromMatrixPosition(hand.matrixWorld);
    root.copy(this.foot).addScaledVector(way, handle + FOOT);
    this.foot.addScaledVector(way, FOOT);
    if (!this.ready) {
      this.now.forEach((p, i) => p.copy(root).addScaledVector(way, Math.min(i, 2) * LINK * 0.7).setY(Math.max(floor + 0.02, root.y - i * LINK)));
      this.now.forEach((p, i) => this.old[i].copy(p));
      this.ready = true;
    }
    d.copy(root).sub(this.now[0]);
    if (d.length() > 1.5) for (const list of [this.now, this.old]) for (const p of list) p.add(d); // he was set down elsewhere
    was.copy(this.now[0]);
    const n = Math.min(3, Math.max(1, Math.round(dt / STEP)));
    for (let s = 1; s <= n; s++) this.step(d.copy(was).lerp(root, s / n), floor);
    this.draw(space);
  }

  private step(at: THREE.Vector3, floor: number) {
    const { now, old } = this, ground = floor + 0.012;
    now[0].copy(at);
    for (let i = 1; i <= links; i++) {
      const p = now[i], q = old[i], keep = p.y <= ground + 0.002 ? 0.55 : 0.988;
      corner.copy(p).sub(q).multiplyScalar(keep);
      q.copy(p);
      p.add(corner);
      p.y -= 9.8 * STEP * STEP;
    }
    now[1].lerp(corner.copy(at).addScaledVector(way, LINK), 0.75); // stiff where it leaves the handle
    now[2].lerp(corner.copy(at).addScaledVector(way, 2 * LINK), 0.12);
    for (let k = 0; k < 8; k++) for (let i = 1; i <= links; i++) {
      const a = now[i - 1], b = now[i];
      corner.copy(b).sub(a);
      const l = corner.length() || 1e-6, pull = (l - LINK) / l;
      if (i === 1) b.addScaledVector(corner, -pull);
      else { a.addScaledVector(corner, pull / 2); b.addScaledVector(corner, -pull / 2); }
    }
    for (let i = 1; i <= links; i++) { // whatever the blow, no link gives
      if (now[i].y < ground) now[i].y = ground;
      corner.copy(now[i]).sub(now[i - 1]);
      const l = corner.length();
      if (l > LINK * 1.02) now[i].copy(now[i - 1]).addScaledVector(corner, (LINK * 1.02) / l);
      if (now[i].y < ground) now[i].y = ground;
    }
  }

  private draw(space: THREE.Object3D) {
    const g = this.mesh.geometry, pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
    inverse.copy(space.matrixWorld).invert();
    centre.copy(this.now[0]).applyMatrix4(inverse);
    let far = 0;
    for (let r = 0; r < RINGS; r++) {
      const at = r === 0 ? this.foot : this.now[Math.max(0, r - 2)], next = r === 0 ? this.now[0] : this.now[Math.min(links, Math.max(1, r - 1))], prev = r < 3 ? this.foot : this.now[r - 3];
      tangent.copy(next).sub(prev).normalize();
      side.crossVectors(Math.abs(tangent.y) > 0.95 ? AWAY : UP, tangent).normalize();
      over.crossVectors(tangent, side);
      for (let i = 0; i < SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2, k = r * SIDES + i;
        d.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
        corner.copy(at).addScaledVector(d, thick(r)).applyMatrix4(inverse);
        far = Math.max(far, corner.distanceTo(centre));
        pos.setXYZ(k, corner.x, corner.y, corner.z);
        d.transformDirection(inverse);
        nor.setXYZ(k, d.x, d.y, d.z);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;
    g.boundingSphere!.set(centre, far + 0.01);
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
}
