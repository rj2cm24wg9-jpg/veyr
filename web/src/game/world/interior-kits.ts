import * as THREE from "three";
import { boxUV } from "../engine/kit";
import type { Ctx } from "./props";
import { Frame, put } from "./props";

/** Reusable K3/K4 interior vocabulary. Geometry is deliberately low-poly and batchable. */
export type InteriorKitResult = { probes: THREE.Vector3[]; glows: THREE.Vector3[] };

const probe = (out: THREE.Vector3[], f: Frame, x: number, y: number, z: number) => out.push(f.at(x, y, z));

function banner(ctx: Ctx, f: Frame, x: number, z: number, color: number) {
  put(ctx, "flat", new THREE.BoxGeometry(0.08, 2.4, 0.08), f, x, 2.5, z, 0, 0, 0, 0x493d35, false);
  const cloth = new THREE.ConeGeometry(0.52, 1.5, 4, 1, true);
  cloth.rotateX(Math.PI / 2);
  put(ctx, "paint", cloth, f, x, 2.0, z + 0.1, 0, 0, 0, color, false);
}

function brazier(ctx: Ctx, f: Frame, x: number, z: number, glows: THREE.Vector3[]) {
  put(ctx, "metal", new THREE.CylinderGeometry(0.42, 0.28, 0.34, 8), f, x, 1.2, z, 0, 0, 0, 0x3c3734);
  put(ctx, "ember", new THREE.ConeGeometry(0.3, 0.42, 6), f, x, 1.55, z, 0, 0, 0, 0xff8a32, false);
  const p = f.at(x, 1.8, z); glows.push(p); ctx.glows.push({ x: p.x, y: p.y, z: p.z, size: 4.5, color: 0xff9a45 });
}

/** Castle throne hall: shell, columns, banners, braziers and a long table. */
export function buildCastleInteriorKit(ctx: Ctx, x: number, z: number, rot = 0): InteriorKitResult {
  const f = new Frame(x, ctx.h(x, z), z, rot), probes: THREE.Vector3[] = [], glows: THREE.Vector3[] = [];
  put(ctx, "flagstone", boxUV(18, 0.28, 12, 3, 3), f, 0, 0.14, 0, 0, 0, 0, 0xffffff, false);
  put(ctx, "stoneDark", boxUV(18, 5.8, 0.55, 2, 2), f, 0, 3, -6, 0, 0, 0, 0xffffff, false);
  put(ctx, "stoneDark", boxUV(0.55, 5.8, 12, 2, 2), f, -9, 3, 0, 0, 0, 0, 0xffffff, false);
  put(ctx, "stoneDark", boxUV(0.55, 5.8, 12, 2, 2), f, 9, 3, 0, 0, 0, 0, 0xffffff, false);
  put(ctx, "planksDark", boxUV(18.5, 0.3, 12.5, 2, 2), f, 0, 6, 0, 0, 0, 0, 0x493d35, false);
  for (const px of [-7, -3.5, 0, 3.5, 7]) {
    put(ctx, "stone", new THREE.CylinderGeometry(0.55, 0.68, 5.4, 8), f, px, 2.8, 4.9);
    put(ctx, "stone", boxUV(1.5, 0.3, 1.5), f, px, 5.55, 4.9);
  }
  banner(ctx, f, -7.8, -5.68, 0x8e2f2f); banner(ctx, f, 7.8, -5.68, 0xb5893a);
  brazier(ctx, f, -6.8, 3.2, glows); brazier(ctx, f, 6.8, 3.2, glows);
  put(ctx, "stone", boxUV(4.8, 0.35, 1.6), f, 0, 0.5, 4.9);
  put(ctx, "planks", boxUV(4.3, 1.0, 1.1), f, 0, 1.1, 4.9, 0, 0, 0, 0x4f3428);
  for (const px of [-1.7, 1.7]) put(ctx, "flat", boxUV(0.22, 1.0, 0.9), f, px, 0.48, 4.9, 0, 0, 0, 0x493d35, false);
  put(ctx, "planksDark", boxUV(3.2, 0.22, 1.0), f, 0, 0.94, -3.2);
  put(ctx, "stone", boxUV(2.4, 2.3, 1.5), f, 0, 1.15, -4.55);
  put(ctx, "planks", boxUV(1.8, 0.2, 1.2), f, 0, 2.35, -4.55);
  for (const px of [-4.2, 4.2]) probe(probes, f, px, 3.1, 0);
  probe(probes, f, 0, 4.8, 0);
  return { probes, glows };
}

/** Dungeon interior vocabulary: modular cells, gate, chain runs, torches and rubble. */
export function buildDungeonInteriorKit(ctx: Ctx, x: number, z: number, rot = 0, cells = 4): InteriorKitResult {
  const f = new Frame(x, ctx.h(x, z), z, rot), probes: THREE.Vector3[] = [], glows: THREE.Vector3[] = [];
  const width = cells * 2.8 + 1;
  put(ctx, "stoneDark", boxUV(width, 0.3, 8, 2, 2), f, 0, 0.15, 0, 0, 0, 0, 0xffffff, false);
  put(ctx, "stoneDark", boxUV(width, 3.8, 0.45, 2, 2), f, 0, 1.9, -4, 0, 0, 0, 0xffffff, false);
  put(ctx, "stoneDark", boxUV(width, 3.8, 0.45, 2, 2), f, 0, 1.9, 4, 0, 0, 0, 0xffffff, false);
  for (let i = 0; i <= cells; i++) {
    const px = -width / 2 + 0.5 + i * 2.8;
    put(ctx, "stone", boxUV(0.35, 3.4, 7.7), f, px, 1.7, 0);
    if (i < cells) {
      put(ctx, "metal", boxUV(0.12, 2.7, 1.9), f, px + 1.4, 1.38, -3.75, 0, 0, 0, 0x4e4b49, false);
      for (const py of [1.0, 1.8, 2.6]) put(ctx, "metal", new THREE.CylinderGeometry(0.035, 0.035, 1.6, 5), f, px + 1.4, py, -3.62, Math.PI / 2, 0, 0, 0x77706b, false);
    }
  }
  for (const px of [-width / 2 + 1.1, width / 2 - 1.1]) {
    put(ctx, "metal", new THREE.CylinderGeometry(0.18, 0.1, 1.7, 6), f, px, 2.2, 3.55);
    put(ctx, "ember", new THREE.ConeGeometry(0.22, 0.28, 5), f, px, 3.15, 3.55, 0, 0, 0, 0xff7a2a, false);
    const p = f.at(px, 3.35, 3.55); glows.push(p); ctx.glows.push({ x: p.x, y: p.y, z: p.z, size: 3.2, color: 0xff8538 });
  }
  put(ctx, "metal", boxUV(0.25, 3.1, 7.2), f, 0, 1.55, 0, 0, 0, 0, 0x33383c, false);
  put(ctx, "metal", boxUV(0.3, 0.3, 7.5), f, -0.7, 3.25, 0, 0, 0, 0, 0x55585b, false);
  for (let i = 0; i < 7; i++) {
    const link = new THREE.TorusGeometry(0.16, 0.045, 5, 8);
    put(ctx, "metal", link, f, 0.72, 2.85 - i * 0.38, 0.18, 0, i % 2 ? Math.PI / 2 : 0, 0, 0x77706b, false);
  }
  for (const [rx, rz, s] of [[-2.8, 1.2, 0.7], [2.4, -1.4, 0.55], [1.8, 2.4, 0.45]] as const) put(ctx, "stone", new THREE.DodecahedronGeometry(s, 0), f, rx, s * 0.65, rz, 0, 0.4, 0.2);
  probe(probes, f, 0, 2.2, 0); probe(probes, f, -width / 3, 2.2, 0); probe(probes, f, width / 3, 2.2, 0);
  return { probes, glows };
}
