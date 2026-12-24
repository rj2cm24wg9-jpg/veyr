import { NOTICE_TURN, OWN_HOME, homeChimney, homePaneColor, homeTurn, noticePaneColor, turnGlow } from "../engine/home-windows";
import { BOARD } from "./noticeboard-sight";
import * as THREE from "three";
import { boxUV } from "../engine/kit";
import type { Ctx } from "./props";
import { Frame, groundMin, put } from "./props";

/** K1's small, reusable vocabulary. All pieces are code-built and batched by material. */
export type VillageHouseSpec = {
  roof?: "thatch" | "shingle";
  chimney?: boolean;
  doorX?: number;
  h?: number;
  seed?: number;
  stoneGround?: boolean;
};

export type VillageHouse = { frame: Frame; door: THREE.Vector3; base: number };

const WOOD = 0x4a3f34;
const bevelCache = new Map<string, THREE.BufferGeometry>();

/** Metres a texture tile covers: plaster is painted 4 m x 3 m, stone and planks 2 m x 2 m. */
const PLASTER = [4, 3] as const, BLOCKS = [2, 2] as const;

/** ExtrudeGeometry writes uv in metres, and lays its sides on their backs: lay every face upright in tiles, v counted from `foot` below. */
function tiles(g: THREE.BufferGeometry, [tu, tv]: readonly [number, number], foot = 0) {
  const uv = g.getAttribute("uv"), p = g.getAttribute("position"), n = g.getAttribute("normal");
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
    const top = ny > nx && ny > nz;
    uv.setXY(i, (nx > nz && !top ? p.getZ(i) : p.getX(i)) / tu, (top ? p.getZ(i) : p.getY(i) + foot) / tv);
  }
  return g;
}

/** A deliberately shallow bevel: it catches the physical-sky light without making a costly hero mesh. `tile` is the texture's size in metres. */
export function bevelledBox(w: number, h: number, d: number, bevel = 0.08, tile: readonly [number, number] = BLOCKS) {
  const key = `${w}|${h}|${d}|${bevel}|${tile}`;
  const cached = bevelCache.get(key);
  if (cached) return cached.clone();
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2, b = Math.min(bevel, x * 0.35, y * 0.35);
  s.moveTo(-x + b, -y); s.lineTo(x - b, -y); s.quadraticCurveTo(x, -y, x, -y + b);
  s.lineTo(x, y - b); s.quadraticCurveTo(x, y, x - b, y); s.lineTo(-x + b, y);
  s.quadraticCurveTo(-x, y, -x, y - b); s.lineTo(-x, -y + b); s.quadraticCurveTo(-x, -y, -x + b, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: bevel * 0.45, bevelThickness: bevel * 0.35, bevelSegments: 1, curveSegments: 1 });
  tiles(g.translate(0, 0, -d / 2), tile, y);
  bevelCache.set(key, g);
  return g.clone();
}

export function wallPanel(ctx: Ctx, f: Frame, w: number, h: number, d: number, y: number, stone = false) {
  put(ctx, stone ? "stone" : "plaster", bevelledBox(w, h, d, 0.1, stone ? BLOCKS : PLASTER), f, 0, y, 0, 0, 0, 0, stone ? 0xd5c7ae : 0xffffff);
}

export function timberFrame(ctx: Ctx, f: Frame, w: number, h: number, z: number, braces = true) {
  for (const x of [-w / 2, w / 2]) put(ctx, "flat", boxUV(0.18, h, 0.16), f, x, h / 2, z, 0, 0, 0, WOOD, false);
  put(ctx, "flat", boxUV(w + 0.18, 0.18, 0.16), f, 0, h, z, 0, 0, 0, WOOD, false);
  put(ctx, "flat", boxUV(w + 0.12, 0.14, 0.14), f, 0, h * 0.42, z, 0, 0, 0, WOOD, false);
  if (braces) for (const side of [-1, 1]) {
    const g = boxUV(Math.hypot(0.72, h * 0.34), 0.14, 0.14);
    put(ctx, "flat", g, f, side * (w / 2 - 0.5), h * 0.7, z, 0, 0, side * 0.6, WOOD, false);
  }
}

export function roofModule(ctx: Ctx, f: Frame, w: number, d: number, top: number, pitch: number, roof: "thatch" | "shingle") {
  const over = 0.55, half = d / 2 + over, rise = (d / 2) * Math.tan(pitch), ridge = top + rise;
  const length = half / Math.cos(pitch), thick = roof === "thatch" ? 0.42 : 0.18;
  const key = roof === "thatch" ? "thatch" : "shingle";
  for (const side of [-1, 1]) {
    const n = new THREE.Vector3(0, Math.cos(pitch), side * Math.sin(pitch));
    put(ctx, key, boxUV(w + over * 2, thick, length, 2, 2), f, 0, ridge - (half * Math.tan(pitch)) / 2 + n.y * thick * 0.5, side * (half / 2) + n.z * thick * 0.5, side * pitch, 0, 0, roof === "thatch" ? 0xf0e4cc : 0xffffff);
  }
  put(ctx, key, new THREE.CylinderGeometry(thick * 0.8, thick * 0.8, w + over * 2, 6), f, 0, ridge + thick * 0.45, 0, 0, 0, Math.PI / 2, roof === "thatch" ? 0xc8b48c : 0xbbbbbb);
  return { rise, ridge };
}

/** The triangle of wall under a roof's end, with a post up its middle. */
export function gable(ctx: Ctx, f: Frame, x: number, d: number, top: number, rise: number) {
  const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
  put(ctx, "plaster", tiles(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false }), PLASTER).translate(0, 0, -0.07).rotateY(Math.PI / 2), f, x, top, 0);
  put(ctx, "flat", boxUV(0.2, rise * 0.94, 0.16), f, x, top + rise * 0.47, 0, 0, 0, 0, WOOD, false);
  put(ctx, "flat", boxUV(0.2, 0.18, d), f, x, top, 0, 0, 0, 0, WOOD, false);
}

export function doorModule(ctx: Ctx, f: Frame, x: number, z: number, plinth: number) {
  put(ctx, "planksDark", bevelledBox(1.05, 1.95, 0.14, 0.06), f, x, plinth + 0.98, z);
  put(ctx, "flat", boxUV(1.34, 0.18, 0.2), f, x, plinth + 2.0, z + 0.03, 0, 0, 0, WOOD);
  for (const y of [0.45, 1.5]) put(ctx, "metal", boxUV(0.6, 0.07, 0.03), f, x - 0.2, plinth + y, z + 0.09, 0, 0, 0, 0x2e3034, false);
  put(ctx, "metal", new THREE.SphereGeometry(0.05, 6, 4), f, x + 0.35, plinth + 1, z + 0.1, 0, 0, 0, 0xb87333, false);
  put(ctx, "stone", boxUV(1.6, 0.18, 0.7), f, x, plinth - 0.05, z + 0.42);
  return f.at(x, 0, z + 1.2);
}

export function windowModule(ctx: Ctx, f: Frame, x: number, z: number, y: number, rot = 0, glass: THREE.ColorRepresentation = 0xffffff) {
  put(ctx, "window", new THREE.BoxGeometry(0.76, 0.64, 0.08), f, x, y, z, 0, rot, 0, glass, false);
  put(ctx, "flat", boxUV(0.94, 0.1, 0.18), f, x, y - 0.37, z, 0, rot, 0, WOOD);
  put(ctx, "flat", boxUV(0.08, 0.68, 0.12), f, x, y, z, 0, rot, 0, WOOD);
  for (const side of [-1, 1]) put(ctx, "flat", boxUV(0.08, 0.68, 0.12), f, x + (rot === 0 ? side * 0.44 : 0), y, z + (rot === 0 ? 0 : side * 0.44), 0, rot, 0, WOOD, false);
}

export function chimneyModule(ctx: Ctx, f: Frame, x: number, z: number, top: number, rise: number, seed?: number) {
  const h = rise + 1.6;
  put(ctx, "stone", bevelledBox(0.76, h, 0.76, 0.07), f, x, top + h / 2 - 0.4, z);
  put(ctx, "stone", boxUV(0.92, 0.15, 0.92), f, x, top + h - 0.35, z);
  const mouth = f.at(x, top + h - 0.2, z);
  if (seed !== undefined) homeChimney(mouth, seed);
  ctx.smoke.push(mouth);
}

/**
 * A lantern on a post at the noticeboard's side: the next thing to walk to once you have found home.
 * It joins the village's own batches and halos, so it adds no draw and no light.
 */
export function noticeLantern(ctx: Ctx) {
  const side = 1.45, x = BOARD.x + Math.cos(BOARD.rot) * side, z = BOARD.z - Math.sin(BOARD.rot) * side;
  const f = new Frame(x, ctx.h(x, z), z, BOARD.rot);
  put(ctx, "flat", boxUV(0.16, 2.3, 0.16), f, 0, 1.15, 0, 0, 0, 0, WOOD);
  put(ctx, "window", new THREE.BoxGeometry(0.34, 0.42, 0.34), f, 0, 2.53, 0, 0, 0, 0, noticePaneColor(), false);
  for (const dx of [-0.17, 0.17]) for (const dz of [-0.17, 0.17]) put(ctx, "metal", boxUV(0.04, 0.46, 0.04), f, dx, 2.53, dz, 0, 0, 0, 0x2e3034, false);
  put(ctx, "metal", boxUV(0.46, 0.06, 0.46), f, 0, 2.31, 0, 0, 0, 0, 0x2e3034, false);
  put(ctx, "metal", new THREE.ConeGeometry(0.34, 0.22, 4), f, 0, 2.87, 0, 0, Math.PI / 4, 0, 0x2e3034, false);
  const p = f.at(0, 2.53, 0);
  ctx.glows.push(turnGlow(p, 2.6, NOTICE_TURN));
  ctx.col.box(x, z, 0.24, 0.24, BOARD.rot);
}

/** Assemble one Hearthfen house from the K1 pieces. The same function is usable by future zones. */
export function buildVillageHouse(ctx: Ctx, x: number, z: number, w: number, d: number, rot: number, spec: VillageHouseSpec = {}): VillageHouse {
  const base = groundMin(ctx, x, z, w, d, rot), f = new Frame(x, base, z, rot);
  const plinth = 0.55, H = spec.h ?? 2.7, top = plinth + H, pitch = 0.92;
  wallPanel(ctx, f, w + 0.42, 0.9, d + 0.42, plinth - 0.45, true);
  wallPanel(ctx, f, w, H, d, plinth + H / 2, !!spec.stoneGround);
  for (const side of [-1, 1]) timberFrame(ctx, f, w, H, side * (d / 2 + 0.035), !spec.stoneGround);
  const roof = roofModule(ctx, f, w, d, top, pitch, spec.roof ?? "thatch");
  for (const side of [-1, 1]) gable(ctx, f, side * (w / 2 - 0.08), d, top, roof.rise);
  const dx = spec.doorX ?? 0;
  const door = doorModule(ctx, f, dx, d / 2 + 0.08, plinth);
  for (const [wx, wz, wr] of [[-w / 2 + 1.1, d / 2 + 0.06, 0], [w / 2 - 1.1, d / 2 + 0.06, 0], [0, -d / 2 - 0.06, Math.PI]]) {
    if (Math.abs(wx - dx) < 1.25 && wr === 0) continue;
    windowModule(ctx, f, wx, wz, plinth + 1.55, wr, homePaneColor(spec.seed ?? 0));
    const p = f.at(wx, plinth + 1.55, wz);
    ctx.glows.push(turnGlow(p, 2.2, homeTurn(spec.seed ?? 0)));
  }
  if (spec.chimney !== false) chimneyModule(ctx, f, w / 2 - 0.9, -d * 0.18, top, roof.rise, spec.seed ?? 0);
  ctx.col.box(x, z, w + 0.5, d + 0.5, rot);
  if (spec.seed === OWN_HOME) noticeLantern(ctx); // raised with your house, the pair you steer by at dusk
  return { frame: f, door, base };
}

