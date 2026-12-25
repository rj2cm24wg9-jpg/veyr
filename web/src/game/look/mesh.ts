import * as THREE from "three";

/**
 * Growing meshes for the woods: tubes for wood, bent cards for leaves, all into one geometry.
 * `aBark` says how a vertex of wood or stone is skinned (look/wood-shader.ts): x, y the place on the scan in tiles,
 * z which scan (0 none), w above 0 how readily moss takes there, below 0 how far the wood gives in a gust.
 */
export const SKIN = { none: 0, oak: 1, pine: 2, birch: 3, rock: 4 } as const;
/** where wood samples the leaf atlas: a plain patch in its corner */
export const PLAIN = 0.012;

const t0 = new THREE.Vector3(), n0 = new THREE.Vector3(), b0 = new THREE.Vector3(), p0 = new THREE.Vector3(), a0 = new THREE.Vector3(), a1 = new THREE.Vector3();

export type Tube = {
  path: THREE.Vector3[];
  /** radius at each point of the path */
  rad: number[];
  sides: number;
  skin: number;
  /** size of one tile of the scan, metres */
  tile: number;
  color: (p: THREE.Vector3, t: number, out: THREE.Color) => void;
  /** moss (above 0) or give in the wind (below 0) at t along the path */
  w?: (p: THREE.Vector3, t: number) => number;
  /** radius multiplier round the trunk: `a` the angle, `t` along the path */
  lobe?: (a: number, t: number) => number;
  /** close the far end */
  cap?: THREE.ColorRepresentation;
};

export class Grower {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  bark: number[] = [];
  idx: number[] = [];
  private readonly c = new THREE.Color();

  get count() { return this.pos.length / 3; }

  private vert(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color, bu: number, bv: number, skin: number, w: number) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.col.push(c.r, c.g, c.b);
    this.bark.push(bu, bv, skin, w);
  }

  tube(o: Tube) {
    const { path, rad, sides } = o, rings = path.length, base = this.count;
    let along = 0;
    // a frame carried along the path, so a bend never twists the bark
    t0.subVectors(path[1], path[0]).normalize();
    n0.set(1, 0, 0).addScaledVector(t0, -t0.x);
    if (n0.lengthSq() < 0.05) n0.set(0, 0, 1).addScaledVector(t0, -t0.z);
    n0.normalize();
    const around = Math.max(1, Math.round((Math.PI * 2 * Math.max(...rad.slice(0, Math.max(1, rings - 1)))) / o.tile));
    const aspect = (Math.PI * 2 * rad[Math.floor(rings * 0.4)]) / around || 1;
    const at: THREE.Vector3[] = [];
    for (let i = 0; i < rings; i++) {
      if (i) along += path[i].distanceTo(path[i - 1]);
      t0.subVectors(path[Math.min(rings - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
      n0.addScaledVector(t0, -n0.dot(t0)).normalize();
      b0.crossVectors(t0, n0);
      const t = i / (rings - 1);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2, r = rad[i] * (o.lobe ? o.lobe(a, t) : 1);
        p0.copy(path[i]).addScaledVector(n0, Math.cos(a) * r).addScaledVector(b0, Math.sin(a) * r);
        at.push(p0.clone());
        o.color(p0, t, this.c);
        this.vert(p0, a0.subVectors(p0, path[i]).normalize(), PLAIN, PLAIN, this.c, (k / sides) * around, along / aspect, o.skin, o.w ? o.w(p0, t) : 0);
      }
    }
    // the true surface normal, from the neighbours round and along: a flared foot has to look flared
    const row = sides + 1;
    for (let i = 0; i < rings; i++)
      for (let k = 0; k <= sides; k++) {
        const j = k % sides, r = rad[i];
        if (r < 1e-3) continue;
        a0.subVectors(at[i * row + ((j + 1) % sides)], at[i * row + ((j + sides - 1) % sides)]);
        a1.subVectors(at[Math.min(rings - 1, i + 1) * row + j], at[Math.max(0, i - 1) * row + j]);
        a0.cross(a1).normalize();
        const v = (base + i * row + k) * 3;
        if (a0.x * this.nor[v] + a0.y * this.nor[v + 1] + a0.z * this.nor[v + 2] < 0) a0.negate();
        this.nor[v] = a0.x; this.nor[v + 1] = a0.y; this.nor[v + 2] = a0.z;
      }
    for (let i = 0; i < rings - 1; i++)
      for (let k = 0; k < sides; k++) {
        const a = base + i * row + k, b = a + row;
        this.idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    if (o.cap !== undefined) {
      const end = path[rings - 1], first = this.count;
      t0.subVectors(end, path[rings - 2]).normalize();
      this.c.set(o.cap);
      this.vert(end, t0, PLAIN, PLAIN, this.c, 0, 0, SKIN.none, 0);
      for (let k = 0; k <= sides; k++) this.vert(at[(rings - 1) * row + k], t0, PLAIN, PLAIN, this.c, 0, 0, SKIN.none, 0);
      for (let k = 0; k < sides; k++) this.idx.push(first, first + 1 + k, first + 2 + k);
    }
  }

  /** One leaf card: corners p +-a +-b, its middle raised by `bulge` along the card so it never reads as a plane. `q` the atlas tile, `turn` 0-7 how the paint lies on it. */
  card(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, bulge: number, q: readonly [number, number], turn: number, normal: (p: THREE.Vector3, out: THREE.Vector3) => void, c: THREE.Color) {
    const base = this.count, lo = 0.02, hi = 0.48, n = new THREE.Vector3();
    for (let m = 0; m < 4; m++) {
      const sx = m === 0 || m === 3 ? -1 : 1, sy = m < 2 ? -1 : 1;
      p0.copy(p).addScaledVector(a, sx).addScaledVector(b, sy);
      normal(p0, n);
      let u = sx, v = sy;
      if (turn & 1) u = -u;
      if (turn & 2) v = -v;
      if (turn & 4) [u, v] = [v, u];
      this.vert(p0, n, q[0] + (u < 0 ? lo : hi), q[1] + (v < 0 ? lo : hi), c, 0, 0, 0, 0);
    }
    if (!bulge) {
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      return;
    }
    a0.crossVectors(a, b).normalize();
    p0.copy(p).addScaledVector(a0, bulge);
    normal(p0, n);
    this.vert(p0, n, q[0] + 0.25, q[1] + 0.25, c, 0, 0, 0, 0);
    for (let m = 0; m < 4; m++) this.idx.push(base + m, base + ((m + 1) % 4), base + 4);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("aBark", new THREE.Float32BufferAttribute(this.bark, 4));
    g.setIndex(this.idx);
    return g;
  }
}
