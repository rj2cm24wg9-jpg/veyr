import * as THREE from "three";
import { distToPolyline, rng } from "../engine/noise";
import { fernGeo, type Gathered } from "../engine/kit";
import { fernMaterial } from "../engine/materials";
import { tag } from "../engine/tag";
import { CLEARINGS, PATH_MAIN, PATH_SHRINE } from "./layout";

/**
 * The ferns that have grown in along the road to the old oath grove, where Bram keeps his watch. They crowd the verge
 * and the grove's edge but never the road or the fighting ground, and part for whoever wades in (engine/brush.ts).
 * One draw, and none from beyond the wood; on Low they join the one draw that wood's other ferns already make.
 */
const GROVE = CLEARINGS.find((c) => c.name === "shrine")!;
export const VERGE = { near: 1.9, far: 4.3, along: 105, ring: 34, sight: 58 } as const;

export type Fern = { x: number; z: number; yaw: number; size: number };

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

export function buildOathVerge(parent: THREE.Object3D, groundAt: (x: number, z: number) => number, clear: (x: number, z: number) => boolean) {
  const ferns = vergeFerns(clear);
  if (!ferns.length) return;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
  const at = (f: Fern, x: number, y: number, z: number) => m.compose(p.set(f.x - x, groundAt(f.x, f.z) - y - 0.04, f.z - z), q.setFromAxisAngle(up, f.yaw), s.setScalar(f.size));
  const wood = parent.children.find((o) => o.userData.gathered)?.userData.gathered as Gathered | undefined;
  if (wood) return wood.add(ferns.map((f) => at(f, 0, 0, 0).clone()));
  const cx = ferns.reduce((s, f) => s + f.x, 0) / ferns.length, cz = ferns.reduce((s, f) => s + f.z, 0) / ferns.length, cy = groundAt(cx, cz);
  const mesh = new THREE.InstancedMesh(fernGeo(), fernMaterial(), ferns.length);
  mesh.name = "oath-verge";
  mesh.receiveShadow = true;
  ferns.forEach((f, i) => mesh.setMatrixAt(i, at(f, cx, cy, cz)));
  mesh.computeBoundingSphere();
  const lod = tag(new THREE.LOD(), "foliage", "over");
  lod.position.set(cx, cy, cz);
  lod.addLevel(mesh, 0);
  lod.addLevel(new THREE.Object3D(), VERGE.sight);
  parent.add(lod);
}
