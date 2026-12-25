import * as THREE from "three";
import { distToPolyline, rng } from "../engine/noise";
import { fernGeo, type Gathered, type Plants } from "../engine/kit";
import { fernMaterial } from "../engine/materials";
import { tag } from "../engine/tag";
import type { Tint } from "../engine/wind";
import { CLEARINGS, PATH_MAIN, PATH_SHRINE } from "./layout";

/**
 * The ferns that have grown in along the road to the old oath grove, where Bram keeps his watch. They crowd the verge
 * and the grove's edge but never the road or the fighting ground, and part for whoever wades in (engine/brush.ts).
 * One draw, and none from beyond the wood; on Low they join the one draw that wood's other ferns already make.
 */
const PLAIN: Tint = [1, 1, 1];
const GROVE = CLEARINGS.find((c) => c.name === "shrine")!;
export const VERGE = { near: 1.9, far: 4.3, along: 105, ring: 34, sight: 58 } as const;

/**
 * The climb to Cookie's gate, from the last root arch to the foot of his doors: bracken in drifts down both sides of the
 * road, thick and then thin, so a gust can be seen coming up the hill to meet you.
 */
export const CLIMB = { from: 90, to: 154, near: 2.9, far: 10, drifts: 30, each: 8 } as const;

/** What each drift has turned to, multiplied over the frond: moss, sage, honey, antique gold, copper. */
const TURNED: readonly Tint[] = [[1, 1, 1], [1.55, 1.12, 0.5], [0.86, 0.96, 0.8], [1.8, 0.92, 0.42], [1.3, 1.1, 0.66], [2, 0.76, 0.4]];

export type Fern = { x: number; z: number; yaw: number; size: number; tone?: Tint };

export function vergeFerns(clear: (x: number, z: number) => boolean): Fern[] {
  const r = rng(0x0a7b), out: Fern[] = [];
  const plant = (x: number, z: number, gap: number) => {
    const yaw = r() * Math.PI * 2, size = 0.85 + r() * 0.65;
    if (distToPolyline(x, z, PATH_SHRINE) < VERGE.near || distToPolyline(x, z, PATH_MAIN) < 3.2 || !clear(x, z)) return;
    if (Math.hypot(x - GROVE.x, z - GROVE.z) < GROVE.r + 0.6 || out.some((f) => Math.hypot(f.x - x, f.z - z) < gap)) return;
    out.push({ x, z, yaw, size });
  };
  const ends = PATH_SHRINE.length - 1;
  for (let i = 0; i < 900 && out.length < VERGE.along; i++) {
    const k = r() * ends, j = Math.min(ends - 1, Math.floor(k)), [ax, az] = PATH_SHRINE[j], [bx, bz] = PATH_SHRINE[j + 1];
    const len = Math.hypot(bx - ax, bz - az) || 1, off = (VERGE.near + r() ** 1.6 * (VERGE.far - VERGE.near)) * (r() < 0.5 ? -1 : 1);
    plant(ax + (bx - ax) * (k - j) - ((bz - az) / len) * off, az + (bz - az) * (k - j) + ((bx - ax) / len) * off, 0.7);
  }
  const road = out.length;
  for (let i = 0; i < 300 && out.length < road + VERGE.ring; i++) {
    const a = r() * Math.PI * 2, d = GROVE.r + 0.7 + r() * 2.6;
    plant(GROVE.x + Math.sin(a) * d, GROVE.z + Math.cos(a) * d, 1);
  }
  return out;
}

export function climbFerns(clear: (x: number, z: number) => boolean): Fern[] {
  const r = rng(0xc00c), out: Fern[] = [];
  const road = PATH_MAIN.filter(([, z]) => z >= CLIMB.from && z <= CLIMB.to);
  for (let i = 0; i < CLIMB.drifts; i++) {
    const k = Math.min(road.length - 2, Math.floor(((i + r()) / CLIMB.drifts) * (road.length - 1))), [ax, az] = road[k], [bx, bz] = road[k + 1];
    const len = Math.hypot(bx - ax, bz - az) || 1, side = i % 2 ? 1 : -1;
    const ux = (bx - ax) / len, uz = (bz - az) / len, from = (off: number) => [ax - uz * side * off, az + ux * side * off] as const;
    let edge: number = CLIMB.near; // the trodden ground widens and narrows up the hill: grow from wherever it ends
    while (edge < CLIMB.far - 1 && !clear(...from(edge))) edge += 0.25;
    const [cx, cz] = from(edge + 0.5);
    const turned = TURNED[((i >> 1) + (i % 2) * 3) % TURNED.length]; // warm across from green, all the way up
    for (let j = 0; j < CLIMB.each; j++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()), along = Math.sin(a) * d * 2.6, away = Math.cos(a) * d * 1.1;
      const x = cx + ux * along - uz * side * away, z = cz + uz * along + ux * side * away;
      const yaw = r() * Math.PI * 2, size = 1.75 - d * 0.6 + r() * 0.25; // tallest at a drift's heart
      const way = distToPolyline(x, z, PATH_MAIN);
      if (way < CLIMB.near || way > CLIMB.far || z > CLIMB.to || !clear(x, z) || out.some((f) => Math.hypot(f.x - x, f.z - z) < 0.65)) continue;
      const lum = 0.88 + r() * 0.24;
      out.push({ x, z, yaw, size, tone: [turned[0] * lum, turned[1] * lum, turned[2] * lum] });
    }
  }
  return out;
}

export function buildOathVerge(parent: THREE.Object3D, groundAt: (x: number, z: number) => number, clear: (x: number, z: number) => boolean) {
  for (const [name, ferns] of [["oath-verge", vergeFerns(clear)], ["castle-climb", climbFerns(clear)]] as const) plantFerns(parent, groundAt, name, ferns);
}

function plantFerns(parent: THREE.Object3D, groundAt: (x: number, z: number) => number, name: string, ferns: Fern[]) {
  if (!ferns.length) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  const at = (f: Fern, x: number, y: number, z: number) => m.compose(p.set(f.x - x, groundAt(f.x, f.z) - y - 0.04, f.z - z), q.setFromAxisAngle(up, f.yaw), s.setScalar(f.size));
  const wood = parent.children.find((o) => o.userData.gathered)?.userData.gathered as Gathered | undefined;
  if (wood) return wood.add(ferns.map((f) => at(f, 0, 0, 0).clone()), ferns.map((f) => f.tone ?? PLAIN));
  const cx = ferns.reduce((s, f) => s + f.x, 0) / ferns.length, cz = ferns.reduce((s, f) => s + f.z, 0) / ferns.length, cy = groundAt(cx, cz);
  const mesh = new THREE.InstancedMesh(fernGeo(), fernMaterial(), ferns.length);
  mesh.name = name;
  mesh.receiveShadow = true;
  ferns.forEach((f, i) => mesh.setMatrixAt(i, at(f, cx, cy, cz)));
  if (ferns[0].tone) mesh.instanceColor = new THREE.InstancedBufferAttribute(Float32Array.from(ferns.flatMap((f) => [...(f.tone ?? PLAIN)])), 3);
  mesh.computeBoundingSphere();
  mesh.userData.plants = {
    pluck(gone) {
      const a = mesh.instanceMatrix, was = ferns.flatMap((f, i) => (a.array[i * 16 + 5] && gone(f.x, f.z) ? [[i * 16, a.array.slice(i * 16, i * 16 + 12)] as const] : []));
      if (!was.length) return null;
      for (const [o] of was) a.array.fill(0, o, o + 12);
      a.needsUpdate = true;
      return () => { for (const [o, v] of was) a.array.set(v, o); a.needsUpdate = true; };
    },
  } satisfies Plants;
  const lod = tag(new THREE.LOD(), "foliage", "over");
  lod.position.set(cx, cy, cz);
  lod.addLevel(mesh, 0);
  lod.addLevel(new THREE.Object3D(), VERGE.sight);
  parent.add(lod);
}
