// Hearthfen's land as the shipping game builds it. The overworld builder (web/src/game/world/overworld.ts) is run with an
// ear on everything it sets down: the ground's own 2 m grid, each tree, each wall. Used by export_data.mjs, which writes
// data/over_land.json, and by models/over_land.mjs, which writes the bridge, the gate and the castle front as a model.

const round = (v, n = 1000) => Math.round(v * n) / n;
/** What Lane 4's scripts/story/quest_places.gd builds itself: x, z, how far. */
const THEIRS = [[-42, 96, 14], [40.77, 115.4, 11]];
/** The village is laid out by scripts/world/hearthfen.gd. */
export const VILLAGE = 34;
export const outside = (x, z) => Math.hypot(x, z) > VILLAGE && !THEIRS.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);

function kindOf(geo, sway) {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  if (sway && sway.from < 2) return "bush";
  if (!sway) return max.x - min.x > 4 ? "log" : max.x - min.x > 2 ? "stump" : "rock";
  if (geo.userData.conifer) return "pine";
  return max.y > 25 ? "giant" : max.y > 14 ? "oak" : max.y > 10 ? "beech" : "young";
}

/** Runs the builder. `web` imports a file of web/src, `THREE` is the web's own three. */
export async function buildLand(web, THREE) {
  const { Woodland } = await web("game/look/woodland.ts");
  const { Colliders } = await web("game/world/collide.ts");
  const { Batch } = await web("game/engine/kit.ts");
  const plants = [], circles = [], boxes = [], pieces = [];
  const was = [Woodland.prototype.add, Colliders.prototype.circle, Colliders.prototype.box, Batch.prototype.add];
  const kinds = new Map();
  Woodland.prototype.add = function (...a) {
    const [, , geo, x, y, z, turn = 0, size = 1, , , sway] = a;
    if (!kinds.has(geo)) kinds.set(geo, kindOf(geo, sway));
    was[0].apply(this, a);
    // as tall as it was really planted: the wind's own share is in the matrix
    plants.push({ kind: kinds.get(geo), x, y, z, turn, size, tall: this.plants.at(-1).matrix.elements[5] });
  };
  Colliders.prototype.circle = function (x, z, r, on) { circles.push({ x, z, r, on }); return was[1].call(this, x, z, r, on); };
  Colliders.prototype.box = function (x, z, w, d, rot = 0, on, tag, top) { boxes.push({ x, z, w, d, rot, on, top }); return was[2].call(this, x, z, w, d, rot, on, tag, top); };
  Batch.prototype.add = function (key, mat, geo, shadow) { pieces.push([key, geo]); return was[3].call(this, key, mat, geo, shadow); };
  const mats = new Map();
  const M = new Proxy({}, { get: (_, k) => mats.get(k) ?? mats.set(k, new THREE.MeshStandardMaterial()).get(k) });
  let built;
  try {
    built = (await web("game/world/overworld.ts")).buildOverworld(M, { gate: () => false });
  } finally {
    [Woodland.prototype.add, Colliders.prototype.circle, Colliders.prototype.box, Batch.prototype.add] = was;
  }
  return { built, plants, circles, boxes, pieces };
}

const KINDS = ["oak", "beech", "pine", "young", "giant"];

/** data/over_land.json: x and z are the web's own, heights in steps of 2 mm, colours as they look on a screen. */
export function landTable({ built, plants, circles, boxes }, bounds) {
  const { nx, nz, step } = { nx: (bounds.maxX - bounds.minX) / 2 + 1, nz: (bounds.maxZ - bounds.minZ) / 2 + 1, step: 2 };
  const pos = built.terrain.mesh.geometry.getAttribute("position"), col = built.terrain.mesh.geometry.getAttribute("color");
  if (pos.count !== nx * nz) throw new Error("the land's grid is no longer 2 m");
  const heights = new Int16Array(nx * nz), colors = new Uint8Array(nx * nz * 3), wear = new Uint8Array(nx * nz), wet = new Uint8Array(nx * nz);
  const srgb = (c) => Math.round(255 * Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055));
  for (let k = 0; k < nx * nz; k++) {
    const x = pos.getX(k), z = pos.getZ(k);
    heights[k] = Math.round(pos.getY(k) * 500);
    colors.set([srgb(col.getX(k)), srgb(col.getY(k)), srgb(col.getZ(k))], k * 3);
    wear[k] = Math.round(255 * built.terrain.pathAt(x, z));
    wet[k] = Math.round(255 * built.terrain.waterAt(x, z));
  }
  const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
  const trees = plants.filter((p) => KINDS.includes(p.kind));
  // a trunk's circle goes with its tree; a node's goes with the node
  const own = new Set([...trees, ...built.nodes].map((p) => `${round(p.x)},${round(p.z)}`));
  const walls = boxes.filter((b) => outside(b.x, b.z));
  return {
    min_x: bounds.minX, min_z: bounds.minZ, step, w: nx, h: nz,
    heights: b64(heights), colors: b64(colors), path: b64(wear), water: b64(wet),
    kinds: KINDS,
    // which of `kinds`, x, z, foot, turn, girth, tallness
    trees: trees.map((t) => [KINDS.indexOf(t.kind), round(t.x), round(t.z), round(t.y), round(t.turn), round(t.size), round(t.tall)]),
    // x, z, radius
    posts: circles.filter((c) => outside(c.x, c.z) && !own.has(`${round(c.x)},${round(c.z)}`)).map((c) => [round(c.x), round(c.z), round(c.r)]),
    // x, z, width, depth, turn, and the top where it can be stood on
    walls: walls.filter((b) => !b.on).map((b) => [b.x, b.z, b.w, b.d, b.rot, b.top ?? null].map((v) => v === null ? v : round(v))),
    // the same, but only while the Green Gate is shut
    shut: walls.filter((b) => b.on).map((b) => [b.x, b.z, b.w, b.d, b.rot].map((v) => round(v))),
    decks: built.decks.map((d) => [d.minX, d.maxX, d.minZ, d.maxZ, d.y].map((v) => round(v))),
    // stepping stones: x, z, radius, top
    ford: built.ford.stones.map((s) => [s.x, s.z, s.r, built.ford.face + s.top].map((v) => round(v))),
  };
}
