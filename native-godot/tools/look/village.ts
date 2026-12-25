/** Hearthfen's houses, forge, well, market and palisade, set down on flat ground and cut into squares. */
import * as THREE from "three";
import { Batch } from "/src/game/engine/kit.ts";
import { makeMaterials } from "/src/game/engine/materials.ts";
import { Colliders } from "/src/game/world/collide.ts";
import { barrel, bellFrame, bench, cabbages, cart, crate, fence, hay, lamp, palisade, sack, skep, smithy, trough, woodpile, workbench, type Ctx } from "/src/game/world/props.ts";
import { buildVillageHouse } from "/src/game/world/village-kit.ts";
import { buildMarket } from "/src/game/world/hearthfen-market.ts";
import { buildWell } from "/src/game/world/hearthfen-well.ts";
import { BELL, PATH_EAST, PATH_MAIN, VILLAGE } from "/src/game/world/layout.ts";
import { BOARD } from "/src/game/world/noticeboard-sight.ts";
import { loadModel } from "/src/game/engine/models.ts";
import { rng } from "/src/game/engine/noise.ts";
import type { Shape } from "./page.ts";

/** layers of art/look/fabric_*.webp, in order: tools/look/scans.mjs */
const LAYER = { masonry: 0, ashlar: 1, thatch: 2, shingle: 3, boards: 4, timber: 5, plaster: 6, flags: 7, plain: 8, metal: 9, cloth: 10, bark: 11, glass: 12, lantern: 13, ember: 14 } as const;
/** metres each scan covers */
const SPAN = [2.4, 2.4, 1.6, 3.4, 1.7, 1, 2.6, 2.4, 1, 1, 1, 1.2, 1, 1, 1];
/** batch key: layer, metres one unit of its uv covers, brightness */
const OF: Record<string, [number, number, number, number]> = {
  plaster: [LAYER.plaster, 4, 3, 1], stone: [LAYER.masonry, 2, 2, 1], stoneGrey: [LAYER.ashlar, 2, 2, 1], stoneDark: [LAYER.ashlar, 2, 2, 0.8], thatch: [LAYER.thatch, 2, 2, 1],
  shingle: [LAYER.shingle, 2, 2, 1], planks: [LAYER.boards, 2, 2, 1], planksDark: [LAYER.boards, 2, 2, 0.6], flagstone: [LAYER.flags, 3, 3, 1], metal: [LAYER.metal, 1, 1, 1],
  bark: [LAYER.bark, 1.2, 1.2, 1], ember: [LAYER.ember, 1, 1, 1],
};
const CELL = 20;
/** x, z, width, depth, turn, and the rest: as in web/src/game/world/overworld.ts */
const HOUSES: [number, number, number, number, number, object][] = [
  [-12, -13, 6.2, 4.6, Math.PI / 2 + 0.25, { roof: "thatch", doorX: 1.2, seed: 1 }],
  [-11.5, 10, 7, 5, Math.PI / 2 - 0.08, { roof: "shingle", stoneGround: true, seed: 2, doorX: 0 }],
  [-18.5, -1, 5.4, 4.4, Math.PI / 2 + 0.15, { roof: "thatch", seed: 3 }],
  [-19, 16.5, 6, 4.6, Math.PI / 2 + 0.55, { roof: "thatch", seed: 4 }],
  [14.5, -7, 6, 4.8, -Math.PI / 2 - 0.12, { roof: "shingle", seed: 5 }],
  [20.5, 7.5, 5.2, 4.4, -Math.PI / 2 + 0.3, { roof: "thatch", seed: 6 }],
  [12, 19.5, 5.6, 4.4, Math.PI + 0.2, { roof: "thatch", seed: 8 }],
  [-8.5, 23, 4.2, 3.8, Math.PI - 0.4, { roof: "shingle", seed: 9, chimney: false }],
];
const BEDS: [number, number, number, number][] = [[-21, 6, 4, 5], [17, 15.5, 4.5, 3.5], [-14.5, -21.5, 5, 3]];

const fresh = (): Ctx => ({ batch: new Batch(), M: makeMaterials(), col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] });

export async function village() {
  const ctx = fresh();
  for (const [x, z, w, d, turn, o] of HOUSES) buildVillageHouse(ctx, x, z, w, d, turn, o);
  smithy(ctx, 10.5, 7.5, -Math.PI / 2);
  workbench(ctx, 6.6, 15.5, Math.PI - 0.15);
  const bell = bellFrame(ctx, BELL.x - 6.5, BELL.z, 0.2);
  buildWell(ctx);
  buildMarket(ctx);
  palisade(ctx, VILLAGE.x, VILLAGE.z, VILLAGE.r, [Math.PI / 2, -Math.PI / 2, 0, Math.PI], 2.8); // the native village has a gate to the west too
  woodpile(ctx, -15.6, -10.2, 0.25);
  barrel(ctx, -8.9, -9.6); barrel(ctx, -8.1, -10.2, 0.9, true);
  crate(ctx, -9.0, -17.2, 0.7, 0.3); crate(ctx, -8.3, -17.9, 0.55, 0.9); crate(ctx, 6.17, -2.62, 0.6, -Math.PI / 2 + 0.2);
  sack(ctx, -8.0, -16.9); sack(ctx, 9.4, 2.7);
  hay(ctx, -20, -8, 0.3); hay(ctx, -21, -6.8, 1.2);
  cart(ctx, 24, -3.5, 1.4);
  trough(ctx, 4.2, 9.5, Math.PI / 2);
  bench(ctx, -6.2, 5.8, 0.2); bench(ctx, 3.8, -9.5, -0.4);
  for (const [x, z] of [[19, -12.5], [21, -14], [22.6, -11.6], [20.2, -15.8]]) skep(ctx, x, z);
  for (const [x, z, w, d] of BEDS) cabbages(ctx, x, z, w, d);
  fence(ctx, [[-23.5, 3], [-23.5, 9], [-18.5, 9], [-18.5, 3]]);
  fence(ctx, [[14.5, 13.4], [19.6, 13.4], [19.6, 17.8]]);
  fence(ctx, [[-17.5, -19.5], [-11.5, -19.5], [-11.5, -23.5], [-17.5, -23.5], [-17.5, -19.5]]);
  fence(ctx, [[17.5, -9.5], [24, -9.5], [24, -17.5], [17.5, -17.5]]);
  await noticeboard(ctx);
  bell.updateMatrixWorld(true);
  bell.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld), n = g.getAttribute("position").count, tone = (m.material as THREE.MeshStandardMaterial).color;
    g.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [tone.r, tone.g, tone.b]).flat(), 3));
    ctx.batch.add("metal", ctx.M.metal, g);
  });
  const { shapes, kept } = cut(ctx, "hearthfen", CELL);
  const spot = (p: { x: number; y: number; z: number }) => [-p.x, p.y, -p.z].map((v) => Math.round(v * 100) / 100);
  return {
    shapes: [...shapes, ...(await props())],
    notes: { smoke: ctx.smoke.map(spot), fires: ctx.fires.map(spot), lamps: ctx.lamps.map(spot), solids: solids(ctx.col), triangles: kept },
    raw: { hearthfen_plan: plan(ctx.col) },
  };
}

/** The noticeboard is a model of the game's own (Docs/art/RIGHTS_NOTICEBOARD.md). */
async function noticeboard(ctx: Ctx) {
  const scene = (await loadModel("/models/over_prop_noticeboard_a.glb")).scene;
  scene.updateMatrixWorld(true);
  const home = scene.matrixWorld.clone().invert(), at = new THREE.Matrix4().makeRotationY(BOARD.rot).setPosition(BOARD.x, 0, BOARD.z);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const from = m.geometry, n = from.getAttribute("position").count, geo = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "color"]) {
      const a = from.getAttribute(k), to = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) to.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      geo.setAttribute(k, new THREE.BufferAttribute(to, 3));
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    geo.setIndex(from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i));
    ctx.batch.add("flat", ctx.M.flat, geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(at, home).multiply(m.matrixWorld)));
  });
}

/** Single things, each at its own origin and facing +z. */
async function props() {
  const out: Shape[] = [];
  const one = (name: string, make: (c: Ctx) => void) => {
    const c = fresh();
    make(c);
    out.push(...cut(c, name, Infinity, false).shapes.map((s) => ({ ...s, name })));
  };
  one("lamp", (c) => lamp(c, 0, 0));
  one("barrel", (c) => barrel(c, 0, 0));
  one("crate", (c) => crate(c, 0, 0, 0.7, 0));
  one("sack", (c) => sack(c, 0, 0));
  one("bench", (c) => bench(c, 0, 0, 0));
  one("woodpile", (c) => woodpile(c, 0, 0, 0));
  return out;
}

/** What stops a walker: [x, z, radius] or [x, z, width, depth, turn], on the native map. */
function solids(col: Colliders) {
  const seen = new Set<object>(), out: number[][] = [], r = (v: number) => Math.round(v * 100) / 100;
  for (const cell of (col as unknown as { grid: Map<number, { c: { x: number; z: number; r: number }[]; b: { x: number; z: number; hx: number; hz: number; c: number; s: number }[] }> }).grid.values()) {
    for (const c of cell.c) if (!seen.has(c)) { seen.add(c); out.push([-c.x, -c.z, c.r].map(r)); }
    for (const b of cell.b) if (!seen.has(b)) { seen.add(b); out.push([-b.x, -b.z, b.hx * 2, b.hz * 2, Math.atan2(b.s, b.c)].map(r)); }
  }
  return out;
}

const SIZE = 1024, LAND = 180;
/**
 * The village floor seen from above, 180 m across, as the ground shader reads it. Red: how far the way is worn. Green:
 * cobbles. Blue: bare soil. Alpha: shade at the foot of things.
 */
function plan(col: Colliders) {
  const r = rng(5), layer = () => {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
    c.width = c.height = SIZE;
    g.fillStyle = "#000"; g.fillRect(0, 0, SIZE, SIZE);
    // web metres in, the native map out: it lies the other way round
    g.setTransform(-SIZE / LAND, 0, 0, -SIZE / LAND, SIZE / 2, SIZE / 2);
    g.lineCap = g.lineJoin = "round";
    return g;
  };
  const line = (g: CanvasRenderingContext2D, pts: readonly (readonly [number, number])[], wide: number, a: number, soft: number) => {
    g.save();
    g.filter = `blur(${(soft * SIZE) / LAND}px)`;
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = wide;
    g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    g.restore();
  };
  const blob = (g: CanvasRenderingContext2D, x: number, z: number, w: number, d: number, turn: number, a: number, soft: number, round = false) => {
    g.save();
    g.filter = `blur(${(soft * SIZE) / LAND}px)`;
    g.translate(x, z); g.rotate(-turn);
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); round ? g.ellipse(0, 0, w / 2, d / 2, 0, 0, 7) : g.rect(-w / 2, -d / 2, w, d); g.fill();
    g.restore();
  };
  const way = layer(), stone = layer(), soil = layer(), shade = layer();
  const main = PATH_MAIN.filter(([, z]) => z < 52), east = PATH_EAST.filter(([x]) => x < 32);
  line(way, main, 2.6, 1, 0.35); line(way, east, 2.4, 1, 0.35); line(way, [[1, 1], [5, 2], [8, 2]], 2.4, 1, 0.35);
  // trodden from the road to every door, to the well, the forge, the workshop and the gates
  const step = (from: [number, number], to: [number, number], a = 0.8) => {
    const mid: [number, number] = [(from[0] + to[0]) / 2 + (r() - 0.5) * 1.6, (from[1] + to[1]) / 2 + (r() - 0.5) * 1.6];
    line(way, [from, mid, to], 0.9, a, 0.3);
  };
  for (const [x, z, w, d, turn] of HOUSES) {
    // a house's front is +z of its own; its door opens on the lane
    const out: [number, number] = [x + Math.sin(turn) * (d / 2 + 0.9), z + Math.cos(turn) * (d / 2 + 0.9)];
    const near = [...main, ...east].reduce((a, b) => (Math.hypot(a[0] - out[0], a[1] - out[1]) < Math.hypot(b[0] - out[0], b[1] - out[1]) ? a : b));
    step([near[0], near[1]], out);
    blob(soil, x, z, w + 1.7, d + 1.7, turn, 0.85, 0.35);
    blob(way, out[0], out[1], 2.4, 1.6, turn, 0.8, 0.4, true);
    blob(shade, x, z, w + 0.5, d + 0.5, turn, 0.95, 0.5);
    blob(shade, x, z, w + 2.2, d + 2.4, turn, 0.4, 0.9);
  }
  step([1, -5], [-3.6, -6], 0.9); step([1, 7], [8, 7.5], 1); step([1, 12], [6.6, 14.6], 0.8); for (const [a, b] of [[[1, -1], [-8, -3]], [[-8, -3], [-14, -4.9]], [[-14, -4.9], [-22, -4.7]], [[-22, -4.7], [-28, 0]], [[-28, 0], [-34, 0]]] as [number, number][][]) step(a, b, 0.6); step([-5, 5], [-4.5, 3], 0.6);
  // the heart of the village is cobbled, the forge yard and the well's ring too; earth has crept over the edges
  blob(stone, 0.8, -4, 9.5, 14, 0.1, 1, 0.9, true); blob(stone, -3.6, -6, 6, 6, 0, 1, 0.5, true); blob(stone, 6.6, 7.5, 5.5, 7, 0, 0.95, 0.7, true);
  blob(stone, 5.6, -4.4, 6, 5.5, 0.2, 1, 0.6, true); line(stone, [[1, 2], [6, 2.2], [11, 1.8]], 2.6, 0.9, 0.5);
  for (const [x, z, w, d] of BEDS) blob(soil, x, z, w + 0.8, d + 0.8, 0, 1, 0.2);
  blob(soil, 20.7, -13.5, 6, 7.4, 0, 0.45, 0.8, true); blob(soil, -20.5, -7.4, 4.6, 4, 0, 0.8, 0.5, true); blob(soil, 10.5, 7.5, 9, 9, 0, 0.7, 0.8);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 86;
    blob(soil, Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 5, 1.5 + r() * 3, r() * 3, 0.35 + r() * 0.4, 0.8, true);
  }
  const ring = Array.from({ length: 97 }, (_, i) => [Math.cos((i / 96) * Math.PI * 2) * 30, Math.sin((i / 96) * Math.PI * 2) * 30] as const);
  for (let i = 0; i < 96; i++) {
    const [x, z] = ring[i];
    if (Math.abs(x) < 3 || Math.abs(z) < 3) continue; // the gates
    line(soil, [ring[i], ring[i + 1]], 1.4, 0.6, 0.35); line(shade, [ring[i], ring[i + 1]], 1.1, 0.7, 0.35);
  }
  for (const s of solids(col)) {
    const [x, z] = [-s[0], -s[1]];
    if (Math.hypot(x, z) > 29) continue;
    if (s.length === 3) blob(shade, x, z, s[2] * 2.6, s[2] * 2.6, 0, 0.7, 0.18, true);
    else if (s[2] * s[3] < 14) blob(shade, x, z, s[2] + 0.4, s[3] + 0.4, s[4], 0.75, 0.25);
  }
  const px = [way, stone, soil, shade].map((g) => g.getImageData(0, 0, SIZE, SIZE).data), out = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = px[k][i * 4];
  return out;
}

/** Everything in a batch as shapes by square of the ground, `turned` half round onto the native map. */
function cut(ctx: Ctx, name: string, cell: number, turned = true) {
  const kept: Record<string, number> = {}, cells = new Map<string, { pos: number[]; nor: number[]; uv: number[]; uv2: number[]; col: number[]; idx: number[] }>();
  const c = new THREE.Vector3(), way = turned ? -1 : 1;
  const piece = (key: string, g: THREE.BufferGeometry) => {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), uv = g.getAttribute("uv"), col = g.getAttribute("color");
    kept[key] = (kept[key] ?? 0) + g.index!.count / 3;
    g.computeBoundingBox();
    g.boundingBox!.getCenter(c);
    const k = `${Math.floor((way * c.x) / cell)}_${Math.floor((way * c.z) / cell)}`;
    let to = cells.get(k);
    if (!to) cells.set(k, (to = { pos: [], nor: [], uv: [], uv2: [], col: [], idx: [] }));
    const base = to.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      to.pos.push(way * p.getX(i), p.getY(i), way * p.getZ(i));
      to.nor.push(way * n.getX(i), n.getY(i), way * n.getZ(i));
      let u = uv.getX(i), v = uv.getY(i), layer: number, tone = 1, r = col.getX(i), gr = col.getY(i), b = col.getZ(i);
      if (key === "flat" || key === "timber") {
        layer = u > 150 ? LAYER.cloth : u > 50 ? LAYER.timber : LAYER.plain;
        u -= u > 150 ? 200 : u > 50 ? 100 : 0;
      } else if (key === "window") {
        layer = u > 15 ? LAYER.lantern : u > 5 ? LAYER.glass : LAYER.lantern;
        u -= u > 15 ? 20 : u > 5 ? 10 : 0;
        tone = b; // when its lamp is lit, of all the village's
        r = gr = b = 1;
      } else {
        const [l, tu, tv, t] = OF[key] ?? [LAYER.plain, 1, 1, 1];
        layer = l; tone = t;
        u *= tu / SPAN[l]; v *= tv / SPAN[l];
      }
      to.uv.push(u, -v);
      to.uv2.push(layer, tone);
      to.col.push(r, gr, b);
    }
    for (let i = 0; i < g.index!.count; i++) to.idx.push(base + g.index!.getX(i));
  };
  for (const [key, g] of (ctx.batch as unknown as { groups: Map<string, { geos: THREE.BufferGeometry[] }> }).groups) for (const geo of g.geos) piece(key, geo);
  const shapes: Shape[] = [...cells].map(([k, s]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(s.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(s.nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(s.col, 3));
    geo.setIndex(s.idx);
    return { name: `${name}_${k}`, geo, uv: (i) => [s.uv[i * 2], s.uv[i * 2 + 1]], uv2: (i) => [s.uv2[i * 2], s.uv2[i * 2 + 1]] };
  });
  return { shapes, kept };
}
