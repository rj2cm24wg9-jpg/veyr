/** Hearthfen's houses, forge, well, market and palisade, set down on flat ground and cut into squares. */
import * as THREE from "three";
import { makeMaterials } from "/src/game/engine/materials.ts";
import { Colliders } from "/src/game/world/collide.ts";
import { Batch } from "/src/game/engine/kit.ts";
import { DIGGING, LID } from "/src/game/data/second-bell.ts";
import { barrel, bellFrame, bench, cabbages, cart, crate, fence, Frame, hay, lamp, palisade, put, sack, skep, smithy, trough, woodpile, workbench, type Ctx } from "/src/game/world/props.ts";
import { SecondBell, secondBellSet } from "/src/game/world/second-bell.ts";
import { LOFT, YardProps } from "/src/game/world/yard-props.ts";
import { doves } from "/src/game/world/hearthfen-doves.ts";
import { DOVE_MESH, WING_MESH } from "/src/game/world/hearthfen-doves-meshes.ts";
import { buildVillageHouse } from "/src/game/world/village-kit.ts";
import { buildMarket, buildSigns, FEED, MARKET, unpackMarket } from "/src/game/world/hearthfen-market.ts";
import { inReach, walk } from "/src/game/world/hearthfen-lanterns.ts";
import { corrinStock } from "/src/game/world/hearthfen-stock.ts";
import { homeTurn } from "/src/game/engine/home-windows.ts";
import { buildWell } from "/src/game/world/hearthfen-well.ts";
import { BELL, VILLAGE } from "/src/game/world/layout.ts";
import { BOARD } from "/src/game/world/noticeboard-sight.ts";
import { loadModel } from "/src/game/engine/models.ts";
import { rng } from "/src/game/engine/noise.ts";
import "/node_modules/@fontsource/cinzel/latin-700.css";
import "/node_modules/@fontsource/alegreya-sans/latin-700.css";
import type { Shape } from "./page.ts";

/** What a thing is made of: up to bark the layers of art/look/fabric_* (tools/look/scans.py), then what needs no scan. */
const LAYER = { masonry: 0, ashlar: 1, thatch: 2, shingle: 3, boards: 4, timber: 5, plaster: 6, flags: 7, bark: 8, plain: 9, metal: 10, cloth: 11, glass: 12, lantern: 13, ember: 14 } as const;
/** metres each scan covers */
const SPAN = [2.4, 2.4, 1.6, 3.4, 1.7, 1, 2.6, 2.4, 1.2, 1, 1, 1, 1, 1, 1];
/** what the scan of the flags averages, as light (`mean` in scans.py) */
const FLAGS = [140, 130, 114].map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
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

const LAMPS = [[3.5, -18], [-1.8, -8], [3.4, 1.5], [-1.6, 13], [3.6, 22], [8, 3.5], [22, 3.2], [-6, -2]];

const fresh = (): Ctx => ({ batch: new Batch(), M: makeMaterials(), col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] });
const near = (v: number) => Math.round(v * 100) / 100;

/** The village as web/src/game/world/overworld.ts builds it, call by call, on level ground. */
export async function village() {
  const ctx = fresh();
  const hearth = new Map<object, number>(); // each chimney with its home's hour
  const homes = HOUSES.map(([x, z, w, d, turn, o]) => {
    const had = ctx.smoke.length, home = buildVillageHouse(ctx, x, z, w, d, turn, o);
    for (const p of ctx.smoke.slice(had)) hearth.set(p, homeTurn((o as { seed: number }).seed));
    return home;
  });
  const second = secondBellSet(ctx, homes[2], BELL.x - 6.5, BELL.z);
  smithy(ctx, 10.5, 7.5, -Math.PI / 2);
  workbench(ctx, 6.6, 15.5, Math.PI - 0.15);
  const bell = bellFrame(ctx, BELL.x - 6.5, BELL.z, 0.2);
  buildWell(ctx);
  buildMarket(ctx);
  palisade(ctx, VILLAGE.x, VILLAGE.z, VILLAGE.r, [Math.PI / 2, -Math.PI / 2, 0], 2.8);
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
  for (const [x, z] of LAMPS) lamp(ctx, x, z, Math.atan2(-x, -z));
  new YardProps(ctx);
  // the bedroll and the chest outside the player's own door
  const bed = new Frame(-7.6, 0, -12, 0.25), chest = new Frame(-8.3, 0, -16, 0.25 + Math.PI / 2);
  put(ctx, "flat", new THREE.BoxGeometry(0.9, 0.12, 2), bed, 0, 0.08, 0, 0, Math.PI / 2, 0, 0x7a6a52);
  put(ctx, "flat", new THREE.BoxGeometry(0.88, 0.1, 0.6), bed, -0.7, 0.16, 0, 0, Math.PI / 2, 0, 0xcdbba6);
  put(ctx, "planksDark", new THREE.BoxGeometry(1, 0.6, 0.6), chest, 0, 0.3, 0);
  put(ctx, "planksDark", new THREE.CylinderGeometry(0.3, 0.3, 1, 10, 1, false, 0, Math.PI), chest, 0, 0.6, 0, 0, 0, Math.PI / 2);
  put(ctx, "metal", new THREE.BoxGeometry(0.16, 0.16, 0.06), chest, 0, 0.55, 0.31, 0, 0, 0, 0xb87333);
  ctx.col.box(-8.3, -16, 1.1, 0.7, 0.25 + Math.PI / 2);
  await noticeboard(ctx);
  const boards = await signs(ctx), told = await story(ctx, bell, second), lamps = walk(ctx.lamps, MARKET.stall);
  const { shapes, kept, worn } = cut(ctx, "hearthfen", CELL, true, lamps.map((p) => (hangs(p) ? p : null)));
  const spot = (p: { x: number; y: number; z: number }) => [-p.x, p.y, -p.z].map(near);
  return {
    shapes: [...shapes, boards.shape, ...told.shapes, ...(await props())],
    notes: {
      smoke: ctx.smoke.map((p) => [...spot(p), hearth.get(p) ?? -1]), // when its fire is built up for the evening; -1 for the forge's
      fires: ctx.fires.map(spot),
      // in the order they are lit, and whether they hang within reach
      lamps: lamps.map((p) => [...spot(p), hangs(p) ? 1 : 0]),
      // everything with light round it: size, colour, when in the evening it is lit (below 0: no hour of its own) and which lamp it is
      glows: ctx.glows.map((g) => [...spot(g), g.size, g.color.toString(16).padStart(6, "0"), g.turn ?? -1, lamps.findIndex((p) => p.x === g.x && p.y === g.y && p.z === g.z)]),
      // the loft can be climbed there and has a height; everything else is as high as a person's chest
      solids: [...solids(ctx.col), [-(LOFT.x0 + LOFT.x1) / 2, -(LOFT.z0 + LOFT.z1) / 2, LOFT.x1 - LOFT.x0, LOFT.z1 - LOFT.z0, 0, LOFT.up].map(near)],
      story: told.places, triangles: kept,
    },
    pictures: { signs: boards.sheet },
    raw: { hearthfen_plan: plan(ctx.col, worn) },
    sizes: { hearthfen_plan: [SIZE, SIZE] },
  };
}

/** Whether a hand can reach up to a lamp. */
const hangs = (p: THREE.Vector3) => inReach(p, [p]) === 0;

/** Part of a shape: its corners `from` up to `to`. */
function only(g: THREE.BufferGeometry, from: number, to: number) {
  const out = new THREE.BufferGeometry(), idx: number[] = [];
  for (const k of ["position", "normal", "uv", "color"]) {
    const a = g.getAttribute(k) as THREE.BufferAttribute;
    out.setAttribute(k, new THREE.BufferAttribute(a.array.slice(from * a.itemSize, to * a.itemSize), a.itemSize));
  }
  for (let i = 0; i < g.index!.count; i += 3) if (g.index!.getX(i) >= from && g.index!.getX(i) < to) for (let k = 0; k < 3; k++) idx.push(g.index!.getX(i + k) - from);
  out.setIndex(idx);
  return out;
}

/** Where Corrin's want stands on the sheet, and the empty place beside the slate that takes the other day's. */
const WANT = [876, 512, 146, 128], OTHER = [148, 640];
/**
 * The painted boards, papers, slates and tags, and what hangs or stands about the stall by day: one mesh there and here, and
 * its sheet. The doves at its end fly, so they are not laid down with the rest. What Corrin wants changes by the day there,
 * and the sheet is painted anew: this one has both, hide in its own place and copper beside the slate.
 */
async function signs(ctx: Ctx) {
  for (const f of ['700 40px "Cinzel"', '700 40px "Alegreya Sans"']) if (!(await document.fonts.load(f)).length) throw new Error("no letters: " + f);
  corrinStock.day = 1;
  const odd = (buildSigns(fresh()) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>).material.map!.image as HTMLCanvasElement;
  corrinStock.day = 0;
  const mesh = buildSigns(ctx) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  // the first frame lays everything where the hour wants it: broad day, with somebody by the stall
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  sun.target.position.set(FEED[0][0], 0, FEED[0][1]);
  scene.add(sun);
  mesh.onBeforeRender(null as never, scene, null as never, null as never, null as never, null as never);
  const bird = [DOVE_MESH, WING_MESH, WING_MESH].reduce((n, m) => n + unpackMarket(m).getAttribute("position").count, 0);
  const geo = only(mesh.geometry, 0, mesh.geometry.getAttribute("position").count - doves() * bird), uv = geo.getAttribute("uv"), sheet = mesh.material.map!.image as HTMLCanvasElement;
  const pen = sheet.getContext("2d")!, [x, y, w, h] = WANT;
  pen.drawImage(odd, x, y, w, h, OTHER[0], OTHER[1], w, h);
  const shape: Shape = { name: "signs", geo: geo.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)), uv: (i) => [uv.getX(i), 1 - uv.getY(i)], uv2: () => [0, 0] };
  return { shape, sheet };
}

/** What the Second Bell moves about, each at its own origin, and where it belongs; and the bell itself with its cut rope. */
async function story(ctx: Ctx, bell: THREE.Object3D, at: ReturnType<typeof secondBellSet>) {
  const metal = bell.children[0] as THREE.Mesh, own = metal.geometry.getAttribute("position").count, root = new THREE.Group(), none = () => {};
  await loadModel("/models/over_prop_tinlid_a.glb"); // so that the lid is there as soon as it is asked for
  new SecondBell({
    root, bell, at, material: new THREE.MeshBasicMaterial(), ground: () => 0, solid: none, toll: none, knock: none, dust: none, ripple: none, shake: none, say: none, lift: none, lived: () => false, live: none,
  });
  await new Promise((r) => setTimeout(r, 200));
  bell.updateMatrixWorld(true);
  const all = metal.geometry.clone().applyMatrix4(metal.matrixWorld);
  ctx.batch.add("metal", ctx.M.metal, only(all, 0, own));
  ctx.batch.add("flat", ctx.M.flat, only(all, own, all.getAttribute("position").count));
  const shapes: Shape[] = [];
  for (const name of ["bowl", "hand", "digging", "lid"]) {
    const c = fresh(), from = root.getObjectByName("second-bell-" + name)!, home = new THREE.Matrix4();
    if (name === "lid") from.position.set(0, 0, 0), from.rotation.set(0, 0, 0), from.scale.setScalar(1), from.updateMatrixWorld(true);
    from.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) c.batch.add("flat", c.M.flat, plainly(m.geometry, name === "lid" ? m.matrixWorld : home));
    });
    const made = cut(c, "bell_" + name, Infinity, false).shapes.map((q) => ({ ...q, name: "bell_" + name }));
    if (made.length !== 1) throw new Error("the story's " + name + " is missing");
    shapes.push(...made);
  }
  const spot = (p: { x: number; y: number; z: number }, turn = 0) => [near(-p.x), near(p.y), near(-p.z), near(turn + Math.PI)];
  return { shapes, places: { bowl: spot(at.bowl), stool: spot(at.stool, at.face), hand: spot(at.print, at.face), digging: spot({ x: DIGGING.x, y: 0, z: DIGGING.z }, DIGGING.face), lid: spot({ x: LID.x, y: 0, z: LID.z }) } };
}

/** A model's corners as plain numbers (they are packed small in the file), moved by `m`. */
function plainly(from: THREE.BufferGeometry, m: THREE.Matrix4) {
  const n = from.getAttribute("position").count, geo = new THREE.BufferGeometry();
  for (const k of ["position", "normal", "color"]) {
    const a = from.getAttribute(k), to = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) to.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
    geo.setAttribute(k, new THREE.BufferAttribute(to, 3));
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  geo.setIndex(from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i));
  return geo.applyMatrix4(m);
}

/** The noticeboard is a model of the game's own (Docs/art/RIGHTS_NOTICEBOARD.md). */
async function noticeboard(ctx: Ctx) {
  const scene = (await loadModel("/models/over_prop_noticeboard_a.glb")).scene;
  scene.updateMatrixWorld(true);
  const home = scene.matrixWorld.clone().invert(), at = new THREE.Matrix4().makeRotationY(BOARD.rot).setPosition(BOARD.x, 0, BOARD.z);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) ctx.batch.add("flat", ctx.M.flat, plainly(m.geometry, new THREE.Matrix4().multiplyMatrices(at, home).multiply(m.matrixWorld)));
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

/** What stops a walker just now: [x, z, radius] or [x, z, width, depth, turn], on the native map. */
function solids(col: Colliders) {
  type On = { on?: () => boolean };
  const seen = new Set<object>(), out: number[][] = [], fresh = (o: object & On) => !seen.has(o) && !!seen.add(o) && (!o.on || o.on());
  for (const cell of (col as unknown as { grid: Map<number, { c: ({ x: number; z: number; r: number } & On)[]; b: ({ x: number; z: number; hx: number; hz: number; c: number; s: number } & On)[] }> }).grid.values()) {
    for (const c of cell.c) if (fresh(c)) out.push([-c.x, -c.z, c.r].map(near));
    for (const b of cell.b) if (fresh(b)) out.push([-b.x, -b.z, b.hx * 2, b.hz * 2, Math.atan2(b.s, b.c)].map(near));
  }
  return out;
}

const SIZE = 512, LAND = 64;
/**
 * The village floor seen from above, 64 m across, as the ground shader reads it: how far it is trodden to bare earth
 * (web/src/game/world/hearthfen-ground.ts lays patches there), and the shade at the foot of things.
 */
function plan(col: Colliders, worn: THREE.BufferGeometry[]) {
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = c.height = SIZE;
  g.fillStyle = "#000"; g.fillRect(0, 0, SIZE, SIZE);
  // web metres in, the native map out: it lies the other way round
  g.setTransform(-SIZE / LAND, 0, 0, -SIZE / LAND, SIZE / 2, SIZE / 2);
  const shade = (x: number, z: number, w: number, d: number, turn: number, a: number, soft: number, round = false) => {
    g.save();
    g.filter = `blur(${(soft * SIZE) / LAND}px)`;
    g.translate(x, z); g.rotate(-turn);
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath(); round ? g.ellipse(0, 0, w / 2, d / 2, 0, 0, 7) : g.rect(-w / 2, -d / 2, w, d); g.fill();
    g.restore();
  };
  for (const [x, z, w, d, turn] of HOUSES) {
    shade(x, z, w + 0.5, d + 0.5, turn, 0.95, 0.5);
    shade(x, z, w + 2.2, d + 2.4, turn, 0.4, 0.9);
  }
  for (const s of solids(col)) {
    const [x, z] = [-s[0], -s[1]];
    if (Math.hypot(x, z) > 31) continue;
    if (s.length === 3) shade(x, z, s[2] * 2.6, s[2] * 2.6, 0, 0.7, 0.18, true);
    else if (s[2] * s[3] < 14) shade(x, z, s[2] + 0.4, s[3] + 0.4, s[4], 0.75, 0.25);
  }
  const dark = g.getImageData(0, 0, SIZE, SIZE).data, out = new Uint8Array(SIZE * SIZE * 2), px = (v: number) => (0.5 - v / LAND) * SIZE;
  for (let i = 0; i < SIZE * SIZE; i++) out[i * 2 + 1] = dark[i * 4];
  // a patch is bare to its inner ring and thins out to nothing at its rim, where it lies lowest
  for (const p of worn.map((q) => q.getAttribute("position"))) for (let t = 0; t < p.count; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => ({ x: px(p.getX(t + k)), y: px(p.getZ(t + k)), v: p.getY(t + k) > 0.013 ? 1 : 0 }));
    const whole = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(whole) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))); y <= Math.min(SIZE - 1, Math.max(a.y, b.y, c.y)); y++) for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))); x <= Math.min(SIZE - 1, Math.max(a.x, b.x, c.x)); x++) {
      const v = ((x + 0.5 - a.x) * (c.y - a.y) - (c.x - a.x) * (y + 0.5 - a.y)) / whole, w = ((b.x - a.x) * (y + 0.5 - a.y) - (x + 0.5 - a.x) * (b.y - a.y)) / whole, u = 1 - v - w;
      if (Math.min(u, v, w) < -0.01) continue;
      const i = (y * SIZE + x) * 2;
      out[i] = Math.max(out[i], Math.round(255 * Math.min(1, a.v * u + b.v * v + c.v * w)));
    }
  }
  return out;
}

/**
 * One flag of the old market's paving (web/src/game/world/hearthfen-paving.ts), a flat patch of colour there: a worn stone
 * with rounded edges here, sunk where it was sunk. `at` is its middle and its corners in turn, with their colours.
 */
function flag(at: number[][], r: () => number) {
  const [mid, ...rim] = at, n = rim.length, pos = [mid[0], 0.034, mid[2]], nor = [0, 1, 0], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const lean = [(r() - 0.5) * 0.05, (r() - 0.5) * 0.05], turn = r() * 6.28, off = r() * 7;
  const paint = (c: number[], k: number) => col.push(...[0, 1, 2].map((i) => Math.min(1, (c[3 + i] * k) / FLAGS[i])));
  paint(mid, 1);
  for (const [inset, y, up, k] of [[0.88, 0.03, 0.96, 1], [0.97, 0.016, 0.55, 0.85], [1.02, -0.02, 0.1, 0.6]]) for (const c of rim) {
    const dx = c[0] - mid[0], dz = c[2] - mid[2], l = Math.hypot(dx, dz) || 1, side = Math.sqrt(1 - up * up);
    pos.push(mid[0] + dx * inset, y + (y > 0 ? dx * lean[0] + dz * lean[1] : 0), mid[2] + dz * inset);
    nor.push((dx / l) * side, up, (dz / l) * side);
    paint(c, k);
  }
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i] - mid[0], z = pos[i + 2] - mid[2]; uv.push((x * Math.cos(turn) - z * Math.sin(turn)) / SPAN[LAYER.flags] + off, (x * Math.sin(turn) + z * Math.cos(turn)) / SPAN[LAYER.flags] + off * 1.7); }
  const face = (a: number, b: number, c: number) => {
    // up is out: turn the ones that look down
    const x = (i: number) => pos[i * 3], z = (i: number) => pos[i * 3 + 2];
    (z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a)) >= 0 ? idx.push(a, b, c) : idx.push(a, c, b);
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    face(0, 1 + i, 1 + j);
    for (const o of [1, 1 + n]) { face(o + i, o + n + i, o + j); face(o + j, o + n + i, o + n + j); }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, a, size] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["uv", uv, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, size));
  g.setIndex(idx);
  return g;
}
/** The runs of flags, taken apart again: every triangle of one has its middle first. */
function flags(g: THREE.BufferGeometry, r: () => number) {
  const p = g.getAttribute("position"), c = g.getAttribute("color"), at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i), c.getX(i), c.getY(i), c.getZ(i)], out: THREE.BufferGeometry[] = [];
  for (let t = 0; t < p.count;) {
    const mid = at(t), rim: number[][] = [];
    for (; t < p.count && p.getX(t) === mid[0] && p.getZ(t) === mid[2]; t += 3) rim.push(at(t + 2));
    out.push(flag([mid, ...rim], r));
  }
  return out;
}

/**
 * Everything in a batch as shapes by square of the ground, `turned` half round onto the native map. What lies flat on the
 * ground there is not among them: the patches trodden bare are given back as `worn`, the flags are made into stones.
 * UV2 is what a corner is made of and, for glass, when it is lit: a home's hour from 0 to 1, 2 and up for one of `lamps`, or -1.
 */
function cut(ctx: Ctx, name: string, cell: number, turned = true, lamps: (THREE.Vector3 | null)[] = []) {
  const kept: Record<string, number> = {}, cells = new Map<string, { pos: number[]; nor: number[]; uv: number[]; uv2: number[]; col: number[]; idx: number[] }>();
  const c = new THREE.Vector3(), way = turned ? -1 : 1, worn: THREE.BufferGeometry[] = [], r = rng(5);
  const piece = (key: string, g: THREE.BufferGeometry) => {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), uv = g.getAttribute("uv"), col = g.getAttribute("color");
    kept[key] = (kept[key] ?? 0) + g.index!.count / 3;
    g.computeBoundingBox();
    if (key === "flat" && g.boundingBox!.max.y < 0.0285 && g.boundingBox!.min.y > 0.0035) {
      if (g.boundingBox!.min.y > 0.02) for (const f of flags(g, r)) piece("flagstone", f);
      else worn.push(g);
      return;
    }
    g.boundingBox!.getCenter(c);
    const k = `${Math.floor((way * c.x) / cell)}_${Math.floor((way * c.z) / cell)}`;
    let to = cells.get(k);
    if (!to) cells.set(k, (to = { pos: [], nor: [], uv: [], uv2: [], col: [], idx: [] }));
    const base = to.pos.length / 3, lamp = lamps.findIndex((q) => q && Math.hypot(c.x - q.x, c.z - q.z) < 0.15 && Math.abs(c.y - q.y) < 0.14);
    for (let i = 0; i < p.count; i++) {
      to.pos.push(way * p.getX(i), p.getY(i), way * p.getZ(i));
      to.nor.push(way * n.getX(i), n.getY(i), way * n.getZ(i));
      let u = uv.getX(i), v = uv.getY(i), layer: number, tone = 1, r = col.getX(i), gr = col.getY(i), b = col.getZ(i);
      if (key === "flat" || key === "timber") {
        layer = u > 150 ? LAYER.cloth : u > 50 ? LAYER.timber : LAYER.plain;
        u -= u > 150 ? 200 : u > 50 ? 100 : 0;
      } else if (key === "window") {
        if (u < 5) throw new Error("glass of no kind"); // engine/kit.ts lays every lamp's and window's
        layer = u > 15 ? LAYER.lantern : LAYER.glass;
        u -= u > 15 ? 20 : 10;
        tone = r > 0.99 && gr < 0.01 ? b : lamp < 0 ? -1 : 2 + lamp;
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
  return { shapes, kept, worn };
}
