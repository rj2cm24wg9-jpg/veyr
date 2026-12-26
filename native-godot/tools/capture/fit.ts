/**
 * Finds a skeleton for a body whose vertices were animated one by one (the crowd's baked frames, the hens and cats).
 * Vertices that move as one piece are one bone; a body with no pieces is divided until each bone's vertices nearly do.
 */
import * as THREE from "three";
import type { Action } from "./record.ts";

type Pose = { p: THREE.Vector3; q: THREE.Quaternion; s: number };

/** The turn, move and size that best carry the points `ids` of `a` onto `b` (Horn's quaternion method). */
function rigid(a: Float32Array, b: Float32Array, ids: number[], w: Float32Array | null, was: THREE.Quaternion): Pose {
  let W = 0;
  const ca = [0, 0, 0], cb = [0, 0, 0];
  for (const i of ids) { const k = w ? w[i] : 1; W += k; for (let x = 0; x < 3; x++) { ca[x] += a[i * 3 + x] * k; cb[x] += b[i * 3 + x] * k; } }
  for (let x = 0; x < 3; x++) { ca[x] /= W; cb[x] /= W; }
  const S = new Float64Array(9);
  let aa = 0, bb = 0;
  for (const i of ids) {
    const k = w ? w[i] : 1;
    for (let r = 0; r < 3; r++) {
      const p = a[i * 3 + r] - ca[r], o = b[i * 3 + r] - cb[r];
      aa += p * p * k; bb += o * o * k;
      for (let c = 0; c < 3; c++) S[r * 3 + c] += p * (b[i * 3 + c] - cb[c]) * k;
    }
  }
  const s = aa > 1e-12 ? Math.sqrt(bb / aa) : 1, q = was.clone();
  if (aa > 1e-9 && s > 0.02) {
    const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = S;
    const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, -xx + yy - zz, yz + zy], [xy - yx, zx + xz, yz + zy, -xx - yy + zz]];
    const lift = 2 * (Math.abs(xx) + Math.abs(yy) + Math.abs(zz) + Math.abs(xy) + Math.abs(xz) + Math.abs(yz) + Math.abs(yx) + Math.abs(zx) + Math.abs(zy)) + 1e-12;
    let v = [was.w, was.x, was.y, was.z].map((x, i) => x + 0.01 * (i + 1));
    for (let n = 0; n < 260; n++) {
      const u = N.map((row, r) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2] + row[3] * v[3] + lift * v[r]), l = Math.hypot(...u);
      const next = u.map((x) => x / l), d = Math.abs(next[0] - v[0]) + Math.abs(next[1] - v[1]) + Math.abs(next[2] - v[2]) + Math.abs(next[3] - v[3]);
      v = next;
      if (d < 1e-8) break;
    }
    q.set(v[1], v[2], v[3], v[0]).normalize();
    if (q.dot(was) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  }
  const keep = Math.abs(s - 1) < 0.03 ? 1 : Math.max(1e-4, s);
  const p = new THREE.Vector3(ca[0], ca[1], ca[2]).multiplyScalar(keep).applyQuaternion(q).negate().add(new THREE.Vector3(cb[0], cb[1], cb[2]));
  return { p, q, s: keep };
}

export class Fitted {
  readonly root = new THREE.Group();
  /** the furthest any vertex strays from the shipped motion, and the usual distance, in metres */
  readonly error: { most: number; usual: number };
  readonly weight: Float32Array;
  readonly index: Uint16Array;
  private bones: THREE.Bone[] = [];
  private poses: Pose[][];
  private pivot: THREE.Vector3[];
  private back = new Map<THREE.Mesh, number[]>();

  constructor(g: THREE.BufferGeometry, mat: THREE.Material, rows: Float32Array[], label: string[] | null, count: number, first: string, like: Fitted | null = null) {
    const rest = new Float32Array(g.getAttribute("position").array), n = rest.length / 3;
    this.weight = new Float32Array(n * 4);
    this.index = new Uint16Array(n * 4);
    let names: string[];
    if (label) {
      names = [first, ...new Set(label)].filter((x, i, a) => a.indexOf(x) === i && label.includes(x));
      const sets = names.map((x) => label.flatMap((l, i) => (l === x ? [i] : [])));
      this.poses = sets.map((ids) => this.follow(rest, rows, ids, null));
      this.pivot = sets.map((ids) => mean(rest, ids));
      label.forEach((l, i) => { this.index[i * 4] = names.indexOf(l); this.weight[i * 4] = 1; });
    } else if (like) {
      names = like.bones.map((b) => b.name);
      this.poses = like.poses;
      this.pivot = like.pivot;
      this.weight.set(like.weight);
      this.index.set(like.index);
    } else {
      const made = this.divide(rest, rows, count);
      this.poses = made.poses;
      this.pivot = made.pivot;
      names = made.poses.map((_, i) => (i ? "part" + i : first));
    }
    const sm = new THREE.SkinnedMesh(g, mat);
    sm.name = "body_mesh";
    g.setAttribute("skinIndex", new THREE.BufferAttribute(this.index, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(this.weight, 4));
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    names.forEach((x, i) => { const b = new THREE.Bone(); b.name = x; b.position.copy(this.pivot[i]); this.bones.push(b); this.root.add(b); });
    this.root.add(sm);
    this.root.updateMatrixWorld(true);
    sm.bind(new THREE.Skeleton(this.bones), new THREE.Matrix4());
    this.back.set(sm, Array.from({ length: n }, (_, i) => i));
    let most = 0, sum = 0, cnt = 0;
    const v = new THREE.Vector3(), t = new THREE.Vector3();
    for (let r = 0; r < rows.length; r += 1) for (let i = 0; i < n; i++) {
      t.set(0, 0, 0);
      for (let c = 0; c < 4; c++) { const w = this.weight[i * 4 + c]; if (!w) continue; const P = this.poses[this.index[i * 4 + c]][r]; t.addScaledVector(v.fromArray(rest, i * 3).multiplyScalar(P.s).applyQuaternion(P.q).add(P.p), w); }
      const e = Math.hypot(t.x - rows[r][i * 3], t.y - rows[r][i * 3 + 1], t.z - rows[r][i * 3 + 2]);
      most = Math.max(most, e); sum += e; cnt++;
    }
    this.error = { most: Math.round(most * 1e4) / 1e4, usual: Math.round((sum / cnt) * 1e5) / 1e5 };
  }

  source(m: THREE.Mesh, vertex: number) { return this.back.get(m)![vertex]; }

  private follow(rest: Float32Array, rows: Float32Array[], ids: number[], w: Float32Array | null) {
    let was = new THREE.Quaternion();
    return rows.map((r) => { const p = rigid(rest, r, ids, w, was); was = p.q; return p; });
  }

  /** Splits the body where it bends: start from spread seeds, then fit and share out in turns, and blend at the joins. */
  private divide(rest: Float32Array, all: Float32Array[], count: number) {
    const n = rest.length / 3, every = Math.max(1, Math.floor(all.length / 60)), rows = all.filter((_, i) => i % every === 0);
    const seeds = [0];
    const far = new Float32Array(n).fill(Infinity);
    while (seeds.length < count) {
      const s = seeds[seeds.length - 1];
      let best = 0;
      for (let i = 0; i < n; i++) { far[i] = Math.min(far[i], Math.hypot(rest[i * 3] - rest[s * 3], rest[i * 3 + 1] - rest[s * 3 + 1], rest[i * 3 + 2] - rest[s * 3 + 2])); if (far[i] > far[best]) best = i; }
      seeds.push(best);
    }
    let own = Array.from({ length: n }, (_, i) => { let b = 0, d = Infinity; seeds.forEach((s, k) => { const e = Math.hypot(rest[i * 3] - rest[s * 3], rest[i * 3 + 1] - rest[s * 3 + 1], rest[i * 3 + 2] - rest[s * 3 + 2]); if (e < d) { d = e; b = k; } }); return b; });
    const v = new THREE.Vector3();
    const errors = (sets: number[][]) => {
      const E = sets.map(() => new Float32Array(n).fill(1));
      sets.forEach((ids, k) => {
        if (ids.length < 3) return;
        const P = this.follow(rest, rows, ids, null), c = mean(rest, ids);
        for (let i = 0; i < n; i++) {
          let e = 0;
          rows.forEach((r, f) => { v.fromArray(rest, i * 3).multiplyScalar(P[f].s).applyQuaternion(P[f].q).add(P[f].p); e += (v.x - r[i * 3]) ** 2 + (v.y - r[i * 3 + 1]) ** 2 + (v.z - r[i * 3 + 2]) ** 2; });
          // a far-off piece that happens to move alike does not get the vertex
          E[k][i] = e / rows.length + 2e-6 * (((rest[i * 3] - c.x) ** 2 + (rest[i * 3 + 1] - c.y) ** 2 + (rest[i * 3 + 2] - c.z) ** 2) / 0.01);
        }
      });
      return E;
    };
    const setsOf = () => seeds.map((_, k) => own.flatMap((o, i) => (o === k ? [i] : [])));
    let E = errors(setsOf());
    for (let turn = 0; turn < 14; turn++) {
      own = own.map((_, i) => { let b = 0; for (let k = 1; k < E.length; k++) if (E[k][i] < E[b][i]) b = k; return b; });
      E = errors(setsOf());
    }
    const live = setsOf().map((ids, k) => [ids, k] as const).filter(([ids]) => ids.length >= 3);
    for (let i = 0; i < n; i++) {
      const near = live.map(([, k], j) => [E[k][i] + 1e-7, j]).sort((a, b) => a[0] - b[0]).slice(0, 3);
      const w = near.map(([e]) => (e < near[0][0] * 9 ? 1 / e : 0)), sum = w.reduce((a, b) => a + b, 0);
      near.forEach(([, j], c) => { this.index[i * 4 + c] = j; this.weight[i * 4 + c] = w[c] / sum; });
    }
    const of = live.map(([,], j) => { const w = new Float32Array(n), ids: number[] = []; for (let i = 0; i < n; i++) for (let c = 0; c < 4; c++) if (this.index[i * 4 + c] === j && this.weight[i * 4 + c] > 0.25) { w[i] = this.weight[i * 4 + c]; ids.push(i); } return { w, ids: ids.length > 2 ? ids : live[j][0].slice(), all: ids.length > 2 }; });
    return { poses: of.map((o) => this.follow(rest, all, o.ids, o.all ? o.w : null)), pivot: of.map((o) => mean(rest, o.ids)) };
  }

  private show(a: number, b: number, k: number) {
    this.bones.forEach((bone, i) => {
      const A = this.poses[i][a], B = this.poses[i][b], s = A.s + (B.s - A.s) * k;
      bone.quaternion.copy(A.q).slerp(B.q, k);
      bone.scale.setScalar(Math.max(1e-4, s));
      const pa = this.pivot[i].clone().multiplyScalar(A.s).applyQuaternion(A.q).add(A.p), pb = this.pivot[i].clone().multiplyScalar(B.s).applyQuaternion(B.q).add(B.p);
      bone.position.copy(pa.lerp(pb, k));
    });
  }

  clip(name: string, row: number, frames: number, seconds: number, ref: number): Action {
    let t = 0;
    const put = () => { const f = (((t / seconds) % 1) + 1) % 1 * frames, a = Math.floor(f) % frames; this.show(row + a, row + ((a + 1) % frames), f - Math.floor(f)); };
    return { name, loop: true, dur: seconds, settle: 0, ref, period: () => seconds, begin: () => { t = 0; put(); }, step: (dt) => { t += dt; put(); } };
  }
}
function mean(a: Float32Array, ids: number[]) {
  const v = new THREE.Vector3();
  for (const i of ids) { v.x += a[i * 3]; v.y += a[i * 3 + 1]; v.z += a[i * 3 + 2]; }
  return v.divideScalar(Math.max(1, ids.length));
}
