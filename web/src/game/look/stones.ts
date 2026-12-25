import * as THREE from "three";
import { clamp, fbm, lerp, rng, smoothstep } from "../engine/noise.ts";
import { Grower, PLAIN, SKIN } from "./mesh.ts";

/** What lies on a woodland floor besides leaves: boulders split along planes, fallen trunks and stumps, each in three details. */
type Lods = [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** How far a boulder's skin is from its middle, in a direction: a lump cut by a dozen planes, their edges a little worn. */
export function boulderForm(seed: number) {
  const r = rng(seed * 4241 + 11), cuts: { n: THREE.Vector3; h: number }[] = [];
  for (let i = 0; i < 13; i++) {
    const y = lerp(-0.7, 1, r()), a = i * 2.39996 + r() * 1.1, s = Math.sqrt(1 - y * y);
    cuts.push({ n: V(Math.cos(a) * s, y, Math.sin(a) * s), h: lerp(0.62, 1.02, r()) });
  }
  const ox = seed * 3.7;
  return (d: THREE.Vector3) => {
    let sum = 0;
    for (const c of cuts) sum += Math.pow(Math.max(0, d.dot(c.n) / c.h), 14);
    const cut = Math.min(1.12, Math.pow(sum + 1e-6, -1 / 14));
    return cut * (0.93 + 0.17 * fbm(d.x * 2.1 + ox, d.z * 2.1 + d.y * 1.7, 3)) + 0.05 * (fbm(d.x * 6 + ox, d.y * 6 - d.z * 4, 2) - 0.5);
  };
}

export function growBoulder(seed: number, mossy = true, tone = 0x8a847a): Lods {
  const form = boulderForm(seed), stone = new THREE.Color(tone).multiplyScalar(1.4), c = new THREE.Color(), d = V(), at = V(), e1 = V(), e2 = V(), n = V();
  const put = (dir: THREE.Vector3, out: THREE.Vector3) => {
    out.copy(dir).multiplyScalar(form(dir));
    if (out.y < -0.2) out.y = -0.2 - (out.y + 0.2) * 0.25;
    out.y *= 0.78;
    return out;
  };
  const make = (detail: number) => {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute("position"), k = p.count, out = new Grower(), seen = new Map<string, number>();
    for (let i = 0; i < k; i++) {
      d.set(p.getX(i), p.getY(i), p.getZ(i)).normalize();
      const key = `${d.x.toFixed(4)},${d.y.toFixed(4)},${d.z.toFixed(4)}`;
      let v = seen.get(key);
      if (v === undefined) {
        seen.set(key, (v = out.count));
        // the slope of the form itself, so a coarse stone is lit like the fine one
        const eps = 0.05;
        e1.set(-d.z, 0, d.x);
        if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0);
        e1.normalize();
        e2.crossVectors(d, e1).normalize();
        const a = put(d.clone().addScaledVector(e1, eps).normalize(), V()).sub(put(d.clone().addScaledVector(e1, -eps).normalize(), V()));
        const b = put(d.clone().addScaledVector(e2, eps).normalize(), V()).sub(put(d.clone().addScaledVector(e2, -eps).normalize(), V()));
        n.crossVectors(a, b).normalize();
        if (n.dot(d) < 0) n.negate();
        put(d, at);
        c.copy(stone).multiplyScalar((0.8 + 0.3 * fbm(at.x * 1.4 + seed, at.z * 1.4 + at.y, 2)) * lerp(0.42, 1, smoothstep(-0.25, 0.4, at.y)));
        out.pos.push(at.x, at.y, at.z);
        out.nor.push(n.x, n.y, n.z);
        out.uv.push(PLAIN, PLAIN);
        out.col.push(c.r, c.g, c.b);
        out.bark.push(0, 0, SKIN.rock, mossy ? 1.05 : 0.12);
      }
      out.idx.push(v);
    }
    g.dispose();
    return out.build();
  };
  return [make(7), make(3), make(1)];
}

/** A fallen trunk along x, a little bent, stubs of boughs on it, both ends broken open. */
export function growLog(len: number, rad: number, seed = 1): Lods {
  const r = rng(seed * 911 + 3), wood = new THREE.Color(0x7d7060), path: THREE.Vector3[] = [], radii: number[] = [], b1 = (r() - 0.5) * 0.5, b2 = r() * 6;
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    path.push(V((t - 0.5) * len, Math.sin(t * 3.1 + b2) * 0.06 - (i === 8 ? 0.05 : 0), Math.sin(t * 2.6) * b1 * len * 0.12));
    radii.push(rad * lerp(1.12, 0.74, t) * (1 + 0.05 * Math.sin(i * 2.3 + b2)));
  }
  const stubs = Array.from({ length: 3 }, () => ({ t: 0.25 + r() * 0.6, a: r() * 2.6 + 0.25, l: rad * (0.9 + r() * 1.5) }));
  const color = (at: THREE.Vector3, _t: number, out: THREE.Color) => void out.copy(wood).multiplyScalar(lerp(0.45, 1, smoothstep(-rad, rad * 0.5, at.y)));
  const make = (lod: number) => {
    const g = new Grower(), n = [9, 4, 2][lod], pick = <T>(l: T[]) => Array.from({ length: n }, (_, i) => l[Math.round((i / (n - 1)) * 8)]), pts = pick(path), rr = pick(radii);
    g.tube({ path: pts, rad: rr, sides: [14, 8, 5][lod], skin: SKIN.oak, tile: 0.9, color, w: () => 1.05, cap: 0x9a8262, lobe: (a) => 1 + 0.05 * Math.sin(a * 3 + 1) });
    g.tube({ path: [pts[1], pts[0]], rad: [rr[1] * 0.2, rr[0]], sides: [14, 8, 5][lod], skin: SKIN.none, tile: 1, color: (_p, _t, o) => o.set(0x4a3b2b), cap: 0x7c664a });
    if (lod < 2) for (const s of stubs) {
      const at = path[Math.round(s.t * 8)], dir = V(0.35, Math.sin(s.a), Math.cos(s.a)).normalize();
      g.tube({ path: [at.clone(), at.clone().addScaledVector(dir, rad + s.l * 0.6), at.clone().addScaledVector(dir, rad + s.l)], rad: [rad * 0.3, rad * 0.2, rad * 0.13], sides: lod ? 3 : 6, skin: SKIN.oak, tile: 0.5, color, w: () => 0.6, cap: 0x9a8262 });
    }
    return g.build();
  };
  return [make(0), make(1), make(2)];
}

/** What is left of a felled tree: flared foot, spread roots, a pale ringed top with one splintered side. */
export function growStump(rad: number, h: number, seed = 1): Lods {
  const r = rng(seed * 577 + 9), dirs = Array.from({ length: 5 }, (_, i) => (i / 5) * 6.2832 + (r() - 0.5) * 0.7), wood = new THREE.Color(0x7d7060);
  const color = (at: THREE.Vector3, _t: number, out: THREE.Color) => void out.copy(wood).multiplyScalar(lerp(0.45, 1, smoothstep(-0.05, h * 0.8, at.y)));
  const make = (lod: number) => {
    const g = new Grower();
    g.tube({
      path: [V(0, -0.35, 0), V(0, 0, 0), V(0, h * 0.3, 0), V(0.01, h * 0.62, 0), V(0.02, h, 0.01)], rad: [rad * 1.25, rad * 1.12, rad * 0.95, rad * 0.87, rad * 0.85], sides: [16, 9, 5][lod], skin: SKIN.oak, tile: 0.9, color, w: (at) => clamp(1.2 - at.y / h * 0.6, 0, 1), cap: 0xb89a70,
      lobe: (a, t) => { let k = 0; for (const d of dirs) k = Math.max(k, Math.pow(Math.max(0, Math.cos(a + d)), 6)); return 1 + (1 - t) * 0.5 * k; },
    });
    if (lod === 0) for (const d of dirs) {
      const c = Math.cos(d), s = Math.sin(d), l = rad * (1.5 + r() * 0.8);
      g.tube({ path: [V(c * rad * 0.5, h * 0.42, s * rad * 0.5), V(c * rad, h * 0.16, s * rad), V(c * (rad + l * 0.5), 0.02, s * (rad + l * 0.5)), V(c * (rad + l), -0.3, s * (rad + l))], rad: [rad * 0.3, rad * 0.28, rad * 0.18, rad * 0.08], sides: 6, skin: SKIN.oak, tile: 0.6, color, w: () => 1 });
    }
    return g.build();
  };
  return [make(0), make(1), make(2)];
}
