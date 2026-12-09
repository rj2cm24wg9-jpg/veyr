import * as THREE from "three";
import { mineCenter, mineWidth } from "../../data/mining";
import { ZONES } from "../../data/zones";
import { Batch, boxUV, rockGeo, tint } from "../../engine/kit";
import { rng } from "../../engine/noise";
import { seamNodes } from "../mining";
import { Frame, lamp, put, type Ctx } from "../props";
import type { ZoneBuild, ZoneEnv } from "../zone";

const X = ZONES.mine.ox;
const floor = (z: number) => -Math.max(0, z - 6) * 0.13;
const groundAt = (_x: number, z: number) => floor(z);
const ceiling = (_x: number, z: number) => floor(z) + 8;

export function buildMine({ M, col }: ZoneEnv): ZoneBuild {
  const root = new THREE.Group();
  root.name = "mine";
  const random = rng(73121);
  const batch = new Batch();
  const ctx: Ctx = { M, col, batch, h: groundAt, fires: [], lamps: [], glows: [], smoke: [] };
  const box = (key: keyof typeof M, f: Frame, w: number, h: number, d: number, x: number, y: number, color: number) =>
    put(ctx, key, boxUV(w, h, d, 2, 2), f, x, y, 0, 0, 0, 0, color, false);
  const floorVertices: number[] = [], roofVertices: number[] = [];
  for (let z = 0; z < 90; z += 3) {
    const mx = mineCenter(z), nx = mineCenter(z + 3);
    const w = mineWidth(z), nw = mineWidth(z + 3);
    const a = [X + mx - w - 1.5, floor(z), z], b = [X + mx + w + 1.5, floor(z), z];
    const c = [X + nx - nw - 1.5, floor(z + 3), z + 3], d = [X + nx + nw + 1.5, floor(z + 3), z + 3];
    floorVertices.push(...a, ...c, ...b, ...b, ...c, ...d);
    for (const [x, y, rz] of [a, b, c, b, d, c]) roofVertices.push(x, y + 8, rz);
    for (const side of [-1, 1]) {
      const x = X + mx + side * (w + 0.85);
      for (const [h, s] of [[1.1, 2.7], [4.1, 2.9], [6.6, 2.6]]) {
        const g = rockGeo(z * 3 + side * 17 + h, false, z < 45 ? 0x595156 : 0x444350);
        g.scale(s * 0.73, s * 2.4, s);
        g.rotateY(random() * Math.PI);
        g.translate(x, floor(z) + h, z);
        batch.add("mine-rock", M.flat, g, false);
      }
    }
  }
  for (const [verts, color] of [[floorVertices, 0x57505b], [roofVertices, 0x26232c]] as const) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    batch.add("mine-rock", M.flat, tint(geo, (x, _y, z) =>
      new THREE.Color(color).multiplyScalar(0.9 + 0.12 * Math.sin(x * 2 + z * 1.27))), false);
  }
  for (let z = 4; z <= 84; z += 10) {
    const cx = mineCenter(z), w = mineWidth(z) - 0.35;
    const f = new Frame(X + cx, floor(z), z, 0);
    for (const s of [-1, 1]) box("planksDark", f, 0.36, 5, 0.45, s * w, 2.4, 0x8c6750);
    box("planksDark", f, 2 * w + 0.55, 0.34, 0.48, 0, 4.85, 0x8c6750);
    lamp(ctx, X + cx + (z % 20 < 10 ? -1 : 1) * (w - 0.7), z + 1.6);
  }
  for (let z = 4; z < 63; z += 1.7) {
    const yaw = Math.atan2(mineCenter(z + 1) - mineCenter(z), 1);
    const f = new Frame(X + mineCenter(z) - 1, floor(z), z, yaw);
    box("planksDark", f, 1.6, 0.1, 0.22, 0, 0.035, 0x725a4d);
    for (const s of [-1, 1]) box("metal", f, 0.065, 0.08, 1.76, s * 0.52, 0.06, 0x635b5a);
  }
  for (const z of [0, 87]) {
    const f = new Frame(X + mineCenter(z), floor(z), z, 0);
    box("stoneDark", f, 2 * mineWidth(z) + 2, 8, 0.6, 0, 4, 0x635963);
  }
  const nodes = seamNodes(root, "mine", groundAt);
  batch.build(root);
  return {
    root, groundAt, ceiling, nodes, anchors: {},
    blocked: (x, z) => Math.abs(x - X - mineCenter(z)) > mineWidth(z) - 0.3,
    surfaceAt: () => "stone",
    regionAt: (_x, z) => z < 26 ? "mouth" : z < 60 ? "galleries" : "deep",
    regions: {
      mouth: ["Lanternvein Mine", "Copper in the old cut"],
      galleries: ["The Lower Galleries", "Coal and iron below the quarry"],
      deep: ["The Violet Lode", "Black iron and grave iron"],
    },
    fires: ctx.lamps, lamps: [], glows: ctx.glows,
    fog: { color: 0x29232d, density: 0.034 },
  };
}
