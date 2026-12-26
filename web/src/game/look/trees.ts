import * as THREE from "three";
import { clamp, lerp, rng, smoothstep, type Rand } from "../engine/noise.ts";
import { Grower, SKIN, type Tube } from "./mesh.ts";

/**
 * Trees grown from a skeleton: a bent trunk with a flared foot, limbs set round it like a real tree's, side limbs, and
 * leaves only where the wood ends. Every shape comes in three details that share one skeleton and one set of leaf cards,
 * so a tree keeps its outline as it is walked up to (look/woodland.ts picks between them).
 */
export type Species = "oak" | "beech" | "pine" | "giant" | "young" | "snag" | "bush";
export type Grown = { lods: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry]; wood: THREE.BufferGeometry };

type Blob = { c: THREE.Vector3; r: number };
type Limb = { path: THREE.Vector3[]; rad: number[]; level: 1 | 2 };
/** a leaf card: middle, half axes, how deep in the crown it sits (0 heart, 1 rim) */
type Leaf = { p: THREE.Vector3; a: THREE.Vector3; b: THREE.Vector3; blob: Blob; deep: number; turn: number; hue: number };
type Bough = { from: THREE.Vector3; dir: number; len: number; drop: number; wide: number; hue: number; t: number };

const TILE: Record<string, readonly [number, number]> = { oak: [0, 0], beech: [0.5, 0], pine: [0, 0.5], bush: [0.5, 0.5] };
const GOLD = 2.39996;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const range = (r: Rand, lo: number, hi: number) => lo + (hi - lo) * r();
const DEEP = new THREE.Color(0x4c5a48), LIT = new THREE.Color(0xffffff);

/** A limb: out at `az`, rising at `pitch`, crooked by `gnarl`, sagging or lifting by `curl` toward its tip. */
function limbPath(r: Rand, from: THREE.Vector3, az: number, pitch: number, len: number, points: number, gnarl: number, curl: number) {
  const out = [from.clone()], p = from.clone();
  let a = az, e = pitch;
  for (let i = 1; i < points; i++) {
    a += (r() - 0.5) * gnarl;
    e += curl / points + (r() - 0.5) * gnarl * 0.7;
    const s = len / (points - 1);
    p.add(V(Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s));
    out.push(p.clone());
  }
  return out;
}
const taper = (n: number, r0: number, r1: number, pow = 1) => Array.from({ length: n }, (_, i) => lerp(r0, r1, Math.pow(i / (n - 1), pow)));
const along = (path: THREE.Vector3[], t: number) => {
  const f = clamp(t, 0, 1) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f));
  return path[i].clone().lerp(path[i + 1], f - i);
};
/** every `step`-th point, ends kept: the same bend in fewer rings */
function thin<T>(list: T[], want: number) {
  if (list.length <= want) return list;
  return Array.from({ length: want }, (_, i) => list[Math.round((i / (want - 1)) * (list.length - 1))]);
}

type Plan = {
  height: number; radius: number; skin: number; tile: number; bark: THREE.Color; barkTop?: THREE.Color;
  trunk: THREE.Vector3[]; trunkRad: number[]; forks: { path: THREE.Vector3[]; rad: number[] }[];
  limbs: Limb[]; blobs: Blob[]; boughs: Bough[]; roots: number; flare: number; lobes: number; moss: number;
  leaf: string; cards: number; size: number; hue: THREE.Color; sides: number;
};

function trunkOf(r: Rand, top: number, R: number, tip: number, wander: number, lean: number, points = 12) {
  const path: THREE.Vector3[] = [], rad: number[] = [], la = r() * 6.28, p1 = r() * 6.28, p2 = r() * 6.28;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1), y = -0.5 + Math.pow(t, 1.35) * (top + 0.5), h = Math.max(0, y) / top;
    path.push(V(Math.cos(la) * lean * top * h * h + (Math.sin(h * 5 + p1) - Math.sin(p1)) * wander * h, y, Math.sin(la) * lean * top * h * h + (Math.sin(h * 4.2 + p2) - Math.sin(p2)) * wander * h));
    rad.push(R * lerp(1, tip, Math.pow(h, 0.85)));
  }
  return { path, rad };
}

function plan(kind: Species, seed: number, H: number, R: number): Plan {
  const r = rng(seed * 7919 + kind.length * 101 + 17);
  const base = { barkTop: undefined, forks: [], limbs: [] as Limb[], blobs: [] as Blob[], boughs: [] as Bough[], roots: 5, flare: 0.55, lobes: 5, moss: 0.8, leaf: "oak", hue: new THREE.Color(0xffffff), sides: 11 };
  const limb = (from: THREE.Vector3, az: number, pitch: number, len: number, r0: number, r1: number, gnarl: number, curl: number, level: 1 | 2, points = level === 1 ? 6 : 4): Limb => {
    const path = limbPath(r, from, az, pitch, len, points, gnarl, curl), l = { path, rad: taper(points, r0, r1, 0.8), level };
    base.limbs.push(l);
    return l;
  };
  if (kind === "pine") {
    const scots = seed % 3 === 2;
    const t = trunkOf(r, H * 0.97, R, 0.1, scots ? 0.5 : 0.12, scots ? 0.05 : 0.015, 12);
    if (scots) {
      // a Scots pine: a long bare stem, warm toward the top, and a few flat clouds of needles
      for (let i = 0; i < 9; i++) {
        const f = 0.52 + 0.46 * (i / 8), from = along(t.path, Math.pow(f, 1 / 1.35)), az = i * GOLD + r(), len = lerp(3.4, 1.2, i / 8) * range(r, 0.8, 1.2);
        const l = limb(from, az, range(r, 0.05, 0.5), len, R * 0.26, 0.04, 0.5, 0.5, 1);
        const end = l.path[l.path.length - 1];
        base.blobs.push({ c: end.clone().add(V(0, 0.35, 0)), r: range(r, 1.1, 1.7) }, { c: along(l.path, 0.6).add(V(0, 0.5, 0)), r: range(r, 0.8, 1.2) });
      }
      base.blobs.push({ c: t.path[11].clone(), r: 1.5 });
      return { ...base, height: H, radius: R, skin: SKIN.pine, tile: 1.1, bark: new THREE.Color(0x77614f), barkTop: new THREE.Color(0xb06a3c), trunk: t.path, trunkRad: t.rad, leaf: "pine", cards: 300, size: 1.35, hue: new THREE.Color(0xb4c4a4), moss: 0.35, roots: 4, lobes: 4 };
    }
    const slim = seed % 3 === 1 ? 0.76 : 1, tiers = 16, foot = range(r, 0.2, 0.27), thinSide = r() * 6.28;
    for (let i = 0; i < tiers; i++) {
      const f = i / (tiers - 1), n = f > 0.85 ? 4 : f > 0.45 ? 5 : 6;
      // the lowest boughs are old and short, the widest stand a little above them
      const reach = lerp(3.7, 0.6, Math.pow(f, 1.05)) * lerp(0.62, 1, smoothstep(0, 0.14, f)) * slim * range(r, 0.86, 1.12);
      const y = H * lerp(foot, 0.965, Math.pow(f, 0.94));
      for (let k = 0; k < n; k++) {
        const dir = (k / n) * 6.283 + i * GOLD + range(r, -0.3, 0.3), gone = r();
        if (gone < (f < 0.2 ? 0.34 : 0.1)) continue; // boughs die back and leave gaps
        const len = reach * range(r, 0.66, 1.2) * (1 - 0.16 * Math.cos(dir - thinSide)), up = y + range(r, -0.42, 0.42) * lerp(1, 0.4, f);
        base.boughs.push({ from: along(t.path, Math.pow(up / (H * 0.97), 1 / 1.35)).setY(up), dir, len, drop: range(r, 0.34, 0.7) * lerp(1.15, 0.5, f), wide: len * range(r, 0.34, 0.46) + 0.2, hue: r(), t: f });
      }
    }
    return { ...base, height: H, radius: R, skin: SKIN.pine, tile: 1.1, bark: new THREE.Color(0x75604e), trunk: t.path, trunkRad: t.rad, leaf: "pine", cards: 0, size: 0, hue: new THREE.Color(0xc6cfbc), moss: 0.5, roots: 4, flare: 0.4, lobes: 4 };
  }
  if (kind === "beech") {
    const t = trunkOf(r, H * 0.93, R, 0.16, 0.42, 0.05, 11);
    const n = 13;
    for (let i = 0; i < n; i++) {
      const f = lerp(0.3, 0.94, i / (n - 1)), from = along(t.path, Math.pow(f, 1 / 1.35)), az = i * GOLD + range(r, -0.3, 0.3);
      const len = lerp(2.9, 0.9, i / (n - 1)) * range(r, 0.75, 1.15);
      const l = limb(from, az, range(r, 0.55, 0.95), len, R * lerp(0.34, 0.16, i / n), 0.02, 0.35, -0.95, 1, 5);
      const end = l.path[l.path.length - 1];
      base.blobs.push({ c: end.clone().add(V(0, -0.25, 0)), r: range(r, 0.8, 1.15) }, { c: along(l.path, 0.55).add(V(0, 0.1, 0)), r: range(r, 0.6, 0.9) });
    }
    base.blobs.push({ c: t.path[10].clone(), r: 0.9 });
    return { ...base, height: H, radius: R, skin: SKIN.birch, tile: 0.95, bark: new THREE.Color(0xe2dccf), trunk: t.path, trunkRad: t.rad, leaf: "beech", cards: 330, size: 1.15, hue: new THREE.Color(0xeef0cc), moss: 0.45, roots: 4, flare: 0.45, lobes: 4 };
  }
  if (kind === "young") {
    const t = trunkOf(r, H * 0.9, R, 0.18, 0.22, 0.05, 9);
    for (let i = 0; i < 8; i++) {
      const f = lerp(0.3, 0.92, i / 7), from = along(t.path, Math.pow(f, 1 / 1.35)), len = lerp(1.7, 0.7, i / 7) * range(r, 0.8, 1.15);
      const l = limb(from, i * GOLD + r() * 0.4, range(r, 0.5, 0.9), len, R * 0.36, 0.015, 0.4, 0.2, 1, 4);
      base.blobs.push({ c: l.path[3].clone(), r: range(r, 0.62, 0.95) });
    }
    base.blobs.push({ c: t.path[8].clone(), r: 0.75 });
    return { ...base, height: H, radius: R, skin: SKIN.oak, tile: 0.7, bark: new THREE.Color(0x857a69), trunk: t.path, trunkRad: t.rad, leaf: seed % 2 ? "oak" : "bush", cards: 150, size: 1.05, hue: new THREE.Color(0xf4f8dc), moss: 0.4, roots: 3, flare: 0.35, lobes: 3, sides: 8 };
  }
  // oak, its dead form, and the giants: one habit at three scales
  const giant = kind === "giant", snag = kind === "snag", k = giant ? 2.35 : 1;
  const forked = !giant && seed % 2 === 1, top = H * (giant ? 0.62 : snag ? 0.78 : 0.74);
  const t = trunkOf(r, top, R, giant ? 0.32 : 0.26, giant ? 1.2 : snag ? 0.75 : 0.5, giant ? 0.03 : snag ? 0.1 : 0.06, giant ? 15 : 12);
  const forks: Plan["forks"] = [];
  const stems = [t.path];
  if (forked) {
    const f = range(r, 0.42, 0.52), from = along(t.path, f), path = limbPath(r, from, r() * 6.28, 1.02, H * 0.42, 7, 0.3, 0.35);
    forks.push({ path, rad: taper(7, R * 0.66, R * 0.2, 0.9) });
    stems.push(path);
  }
  const n = giant ? 13 : snag ? 8 : 10, side = r() * 6.28;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), stem = stems[forked && i % 2 ? 1 : 0], f = stem === t.path ? lerp(giant ? 0.5 : 0.52, 0.99, u) : lerp(0.25, 0.98, u);
    const from = along(stem, stem === t.path ? Math.pow(f, 0.8) : f), az = i * GOLD + range(r, -0.35, 0.35);
    const len = lerp(4.9, 2.5, u) * k * range(r, 0.8, 1.15) * (1 + 0.22 * Math.cos(az - side)) * (snag ? range(r, 0.45, 1) : 1);
    const l = limb(from, az, lerp(0.22, 1.05, u) + range(r, -0.12, 0.16), len, R * lerp(0.4, 0.22, u), snag ? 0.05 : 0.04 * k, snag ? 1.15 : 0.62, snag ? 0.2 : 0.35, 1, 7);
    if (snag && r() < 0.3) l.rad[6] = l.rad[5] = l.rad[4]; // snapped off
    const end = l.path[6];
    if (!snag) base.blobs.push({ c: end.clone().add(V(0, 0.4 * k, 0)), r: range(r, 1.35, 1.95) * k });
    for (let s = 0; s < 2 + (snag ? 1 : 0); s++) {
      const q = lerp(0.42, 0.78, s) + range(r, -0.06, 0.06), f2 = along(l.path, snag ? 0.35 + 0.22 * s : q), m = limb(f2, az + (s % 2 ? -1 : 1) * range(r, 0.55, 1.1), range(r, 0.15, 0.9), len * range(r, 0.36, 0.54), R * 0.16, 0.025 * k, snag ? 1.3 : 0.7, 0.3, 2);
      if (!snag) base.blobs.push({ c: m.path[3].clone().add(V(0, 0.25 * k, 0)), r: range(r, 1.05, 1.5) * k });
      else if (r() < 0.8) limb(along(m.path, 0.55), az + range(r, -1.6, 1.6), range(r, 0, 1), len * 0.24, R * 0.07, 0.015, 1.4, 0, 2);
    }
  }
  if (!snag) for (const s of stems) base.blobs.push({ c: s[s.length - 1].clone().add(V(0, 0.5 * k, 0)), r: 1.8 * k });
  return {
    ...base, forks, height: H, radius: R, skin: SKIN.oak, tile: giant ? 2.1 : 1.15, trunk: t.path, trunkRad: t.rad,
    bark: new THREE.Color(giant ? 0x7d7364 : snag ? 0x8d867b : 0x82766a), roots: giant ? 9 : 6, flare: giant ? 0.5 : 0.62, lobes: giant ? 9 : 6, moss: giant ? 1 : snag ? 0.6 : 0.85,
    leaf: "oak", cards: snag ? 0 : giant ? 760 : 430, size: 1.75 * (giant ? 2 : 1), hue: new THREE.Color(giant ? 0xe6eccc : 0xffffff), sides: giant ? 20 : 12,
  };
}

/** The leaf cards of a crown, set over its blobs: thick at the rim, sparse below so the limbs show, none buried. */
function leavesOf(p: Plan, r: Rand) {
  const out: Leaf[] = [];
  if (!p.cards || !p.blobs.length) return { out, centre: V(), rad: V(1, 1, 1) };
  const box = new THREE.Box3();
  for (const b of p.blobs) box.expandByPoint(b.c.clone().addScalar(b.r)).expandByPoint(b.c.clone().addScalar(-b.r));
  const centre = box.getCenter(V()), rad = box.getSize(V()).multiplyScalar(0.5);
  const area = p.blobs.reduce((s, b) => s + b.r * b.r, 0), d = V(), n = V(), q = V();
  let tries = 0;
  while (out.length < p.cards && tries++ < p.cards * 12) {
    let pick = r() * area, b = p.blobs[0];
    for (const c of p.blobs) { b = c; if ((pick -= c.r * c.r) < 0) break; }
    const y = r() * 2 - 1, a = r() * 6.2832, s = Math.sqrt(1 - y * y);
    d.set(Math.cos(a) * s, y, Math.sin(a) * s);
    if (d.y < -0.25 && r() < 0.62) continue;
    const at = b.c.clone().addScaledVector(d, b.r * (0.62 + 0.38 * Math.sqrt(r())));
    if (p.blobs.some((c) => c !== b && c.c.distanceToSquared(at) < c.r * c.r * 0.3)) continue;
    q.subVectors(at, centre).divide(rad);
    n.copy(d).add(V(range(r, -0.8, 0.8), range(r, -0.5, 0.8), range(r, -0.8, 0.8))).normalize();
    const u = V(range(r, -1, 1), range(r, -0.4, 0.4), range(r, -1, 1)).cross(n).normalize(), w = V().crossVectors(n, u), size = p.size * range(r, 0.78, 1.22) * 0.5;
    out.push({ p: at, a: u.multiplyScalar(size), b: w.multiplyScalar(size), blob: b, deep: clamp(q.length(), 0, 1.2) * 0.6 + clamp((d.y + 1) / 2, 0, 1) * 0.4, turn: Math.floor(r() * 8), hue: r() });
  }
  return { out, centre, rad };
}

const NEAR = 0, MID = 1, FAR = 2;

/** Build one tree. `H` and `R` are the height and the trunk's radius: collision is worked out from them, so they come from outside. */
export function growTree(kind: Exclude<Species, "bush">, seed: number, H: number, R: number): Grown {
  const p = plan(kind, seed, H, R), r = rng(seed * 104729 + kind.length * 31 + 5);
  const crown = leavesOf(p, r), tmp = new THREE.Color();
  const barkAt = (at: THREE.Vector3, out: THREE.Color) => {
    out.copy(p.bark);
    if (p.barkTop) out.lerp(p.barkTop, smoothstep(0.3, 0.75, at.y / p.height));
    // the foot stands in its own shade, and so does wood under the leaves
    out.multiplyScalar(lerp(0.5, 1, smoothstep(-0.15, 0.9 + p.radius * 0.6, at.y)));
    if (p.cards || p.boughs.length) out.multiplyScalar(lerp(1, 0.66, smoothstep(0.35, 0.7, at.y / p.height)));
  };
  const color: Tube["color"] = (at, _t, out) => barkAt(at, out);
  const rootDirs = Array.from({ length: p.roots }, (_, i) => (i / p.roots) * 6.2832 + range(r, -0.3, 0.3)), rootLen = rootDirs.map(() => range(r, 1.7, 2.7));
  const lobes = Array.from({ length: p.lobes }, (_, i) => rootDirs[i % p.roots]);
  const flareAt = (y: number) => Math.exp(-Math.max(0, y) / (p.radius * 0.9 + 0.12));

  const make = (lod: number, wood = false) => {
    const g = new Grower();
    const rings = [p.trunk.length, 6, 4][lod], sides = [p.sides, Math.max(6, Math.round(p.sides * 0.55)), p.sides > 14 ? 7 : 4][lod];
    const path = thin(p.trunk, rings), rad = thin(p.trunkRad, rings);
    g.tube({
      path, rad, sides, skin: p.skin, tile: p.tile, color,
      w: (at) => p.moss * clamp(1.15 - at.y / (p.radius * 5 + 1.6), 0.12, 1),
      lobe: (a, t) => {
        const y = lerp(-0.5, p.trunk[p.trunk.length - 1].y, Math.pow(t, 1.35)), f = flareAt(y);
        let ridge = 0;
        for (const d of lobes) ridge = Math.max(ridge, Math.pow(Math.max(0, Math.cos(a - (6.2832 - d))), 6));
        return 1 + f * p.flare * (0.35 + 0.9 * ridge) + (lod === NEAR ? 0.045 * Math.sin(a * 3 + y * 1.3) * (1 - f) : 0);
      },
    });
    for (const f of p.forks) g.tube({ path: thin(f.path, [7, 4, 3][lod]), rad: thin(f.rad, [7, 4, 3][lod]), sides: [9, 5, 3][lod], skin: p.skin, tile: p.tile, color, w: () => p.moss * 0.2 });
    if (lod === NEAR) {
      rootDirs.forEach((d, i) => {
        const len = rootLen[i] * (p.radius + 0.12), c = Math.cos(d), s = Math.sin(d), R0 = p.radius, bend = range(rng(i + seed * 13), -0.45, 0.45);
        const at = (out: number, y: number, turn: number) => V((c * Math.cos(bend * turn) - s * Math.sin(bend * turn)) * out, y, (s * Math.cos(bend * turn) + c * Math.sin(bend * turn)) * out);
        const rr = Math.min(0.55, R0 * 0.34 + 0.02);
        g.tube({
          path: [at(R0 * 0.5, R0 * 1.15, 0), at(R0 * 0.98, R0 * 0.62, 0), at(R0 + len * 0.32, rr * 0.55, 0.4), at(R0 + len * 0.66, rr * 0.05, 0.8), at(R0 + len, -rr * 0.9 - 0.12, 1), at(R0 + len * 1.25, -0.75, 1.1)],
          rad: [rr * 0.8, rr * 1.15, rr, rr * 0.72, rr * 0.45, rr * 0.2], sides: p.sides > 14 ? 9 : 7, skin: p.skin, tile: p.tile * 0.8, color, w: () => p.moss,
        });
      });
    }
    for (const l of p.limbs) {
      if (lod === FAR && (l.level === 2 || kind !== "snag") && !(kind === "giant" && l.level === 1)) continue;
      if (lod === MID && l.level === 2 && kind !== "snag") continue;
      const n = [l.path.length, 3, 2][lod];
      g.tube({ path: thin(l.path, n), rad: thin(l.rad, n), sides: [l.level === 1 ? (kind === "giant" ? 8 : 6) : 4, 3, 3][lod], skin: p.skin, tile: p.tile, color, w: (_at, t) => (kind === "snag" ? 0 : -0.55 * t * t) });
    }
    if (wood) return g.build();
    const quad = TILE[p.leaf], share = [1, 0.56, p.cards > 500 ? 0.17 : 0.2][lod], grow = [1.12, 1.36, 2][lod], vary = [1, 0.55, 0.25][lod], c = new THREE.Color(), d = V(), e = V();
    crown.out.forEach((l, i) => {
      if (i >= crown.out.length * share) return;
      const lit = smoothstep(0.32, 0.92, l.deep);
      c.copy(DEEP).lerp(LIT, lit).multiply(p.hue).multiplyScalar(1 + (l.hue - 0.5) * 0.2 * vary);
      // young leaves at the rim are yellower than the old ones inside
      c.multiply(tmp.setRGB(lerp(0.96, 1.06, l.hue * lit * vary), 1, lerp(1, 0.88, l.hue * lit * vary)));
      const s = grow, a = l.a.clone().multiplyScalar(s), b = l.b.clone().multiplyScalar(s);
      g.card(l.p, a, b, lod === NEAR ? a.length() * 0.34 : 0, quad, l.turn, (at, out) => {
        d.subVectors(at, l.blob.c).normalize();
        e.subVectors(at, crown.centre).divide(crown.rad).normalize();
        out.copy(d).multiplyScalar(0.3 + 0.3 * vary).addScaledVector(e, 0.8 - 0.3 * vary); // far off, one mass
        out.y += 0.22;
        out.normalize();
      }, c);
    });
    boughs(g, p, lod, tmp);
    return g.build();
  };
  return { lods: [make(NEAR), make(MID), make(FAR)], wood: make(NEAR, true) };
}

/** A fir's boughs: each a sheet of needles hung over its own branch, spine up and sides down, tip lowest. */
function boughs(g: Grower, p: Plan, lod: number, c: THREE.Color) {
  if (!p.boughs.length) return;
  const q = TILE.pine, share = [1, 0.62, 0.36][lod], fat = [1.1, 1.5, 2.3][lod], hang = [0.55, 0.8, 0.85][lod], u = V(), w = V(), n = V(), at = V();
  p.boughs.forEach((b, i) => {
    if (Math.floor(i * share) === Math.floor((i - 1) * share)) return;
    u.set(Math.cos(b.dir), 0, Math.sin(b.dir));
    w.set(-u.z, 0, u.x);
    const rows = lod === NEAR ? 4 : lod === MID ? 3 : 2, base = g.count, wide = b.wide * fat, len = b.len * (lod === FAR ? 1.15 : 1);
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1), out = len * t, y = b.from.y + 0.12 - b.drop * len * (0.35 * t + 0.65 * t * t) + 0.16 * len * Math.pow(t, 6);
      for (let k = -1; k <= 1; k++) {
        const side = k * wide * lerp(0.72, 1, Math.sin(Math.min(1, t * 1.35) * 1.57)), sag = Math.abs(k) * wide * hang;
        at.copy(b.from).setY(y - sag).addScaledVector(u, out).addScaledVector(w, side);
        n.copy(u).multiplyScalar(0.35 + 0.5 * t).addScaledVector(w, k * 0.55).setY(0.75).normalize();
        const lit = lerp(0.36, 1.02, Math.pow(t, 0.8)) * (k ? 0.94 : 1.04) * lerp(0.84, 1.12, b.t) * lerp(0.9, 1.1, b.hue);
        c.copy(p.hue).multiplyScalar(lit);
        g.pos.push(at.x, at.y, at.z);
        g.nor.push(n.x, n.y, n.z);
        // the needles are painted hanging from the top edge of their tile
        g.uv.push(q[0] + 0.25 + k * 0.23, q[1] + lerp(0.485, 0.02, t));
        g.col.push(c.r * lerp(0.95, 1.08, t), c.g, c.b * lerp(1.05, 0.92, t));
        g.bark.push(0, 0, 0, 0);
      }
    }
    for (let j = 0; j < rows - 1; j++)
      for (let k = 0; k < 2; k++) {
        const a = base + j * 3 + k;
        g.idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    if (lod === NEAR && i % 2 === 0) {
      const y = (t: number) => b.from.y + 0.04 - b.drop * b.len * (0.35 * t + 0.65 * t * t);
      g.tube({ path: [0, 0.4, 0.85].map((t) => b.from.clone().setY(y(t)).addScaledVector(u, b.len * t)), rad: [0.055, 0.035, 0.012], sides: 3, skin: SKIN.pine, tile: 0.6, color: (_a, _t, o) => o.copy(p.bark).multiplyScalar(0.5), w: (_a, t) => -0.5 * t * t });
    }
  });
}

/** A bush: a few stems from one root, leaves in three or four lobes, low and wide. */
export function growBush(seed: number, size = 1): Grown {
  const r = rng(seed * 613 + 29), blobs: Blob[] = [], stems: THREE.Vector3[][] = [], n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + r() * 0.8, out = range(r, 0.45, 0.95) * size, c = V(Math.cos(a) * out, range(r, 0.62, 1.15) * size, Math.sin(a) * out);
    blobs.push({ c, r: range(r, 0.5, 0.78) * size });
    stems.push([V(Math.cos(a) * 0.08, -0.15, Math.sin(a) * 0.08), V(c.x * 0.45, c.y * 0.6, c.z * 0.45), c.clone()]);
  }
  blobs.push({ c: V(0, 1.15 * size, 0), r: 0.7 * size });
  const p = { cards: 120, blobs, size: 0.72 * size } as Plan, crown = leavesOf(p, r), col = new THREE.Color();
  const make = (lod: number) => {
    const g = new Grower(), share = [1, 0.5, 0.2][lod], grow = [1.12, 1.45, 2.05][lod], vary = [1, 0.55, 0.25][lod], d = V();
    if (lod < FAR) for (const s of stems) g.tube({ path: s, rad: [0.045, 0.03, 0.01], sides: lod ? 3 : 5, skin: SKIN.oak, tile: 0.4, color: (_a, _t, o) => o.set(0x6b5f50).multiplyScalar(0.7), w: () => 0.3 });
    crown.out.forEach((l, i) => {
      if (i >= crown.out.length * share) return;
      col.copy(DEEP).lerp(LIT, smoothstep(0.3, 0.9, l.deep)).multiplyScalar(1 + (l.hue - 0.5) * 0.2 * vary);
      g.card(l.p, l.a.clone().multiplyScalar(grow), l.b.clone().multiplyScalar(grow), lod === NEAR ? l.a.length() * 0.3 : 0, TILE.bush, l.turn, (at, out) => {
        d.subVectors(at, l.blob.c).normalize();
        out.set(at.x, at.y - 0.2 * size, at.z).normalize().multiplyScalar(0.6).addScaledVector(d, 0.5);
        out.y += 0.25;
        out.normalize();
      }, col);
    });
    return g.build();
  };
  return { lods: [make(NEAR), make(MID), make(FAR)], wood: make(MID) };
}
