import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PLOT, pointInPlot } from "../systems/homestead.ts";
import { BOSSES } from "../data/bosses.ts";
import { CAVES } from "../data/caves.ts";
import { PORTALS, SHRINES } from "../data/zones.ts";
import { QUEST_SITE_ANCHORS } from "./protectedAnchors.ts";
import { ENCOUNTERS } from "../data/encounters.ts";
import { FINDS } from "../data/explore.ts";
import { SEAMS } from "../data/mining.ts";
import { DIGGING } from "../data/second-bell.ts";
import { CACHE_DEFS } from "../data/world.ts";
import { NIGHT_SLOTS } from "../data/night.ts";
import { DEPTH, DigField } from "./digField.ts";
import { landRefusal, wallGround } from "./digProtection.ts";
import { wiredLandmarkPlacements } from "./landmark-placement.ts";
import { BELL, BOUNDS, CASTLE_DOOR, GATE, HILL, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, SPAWN, VILLAGE } from "./layout.ts";

let open = true;
const refuse = landRefusal({ height: () => 0, water: (x) => (x > 200 ? 1 : 0), plot: (x, z, p) => pointInPlot(x, z, p), gate: () => open });
const at = (x: number, z: number, j = -1) => refuse([Math.floor(x), j, Math.floor(z)]);

test("roads, the bell, the castle door, shrines, gates, boss grounds, water and the homestead are kept, down to their footing", () => {
  for (const path of [PATH_MAIN, PATH_EAST, PATH_CAMP, PATH_SHRINE]) for (const [x, z] of path) if (x < BOUNDS.maxX) for (const j of [-1, -5]) assert.ok(at(x, z, j), `road at ${x}, ${z}, ${j}`);
  const kept = [BELL, CASTLE_DOOR, SPAWN, ...SHRINES.filter((s) => s.zone === "over"), ...PORTALS.filter((p) => p.from === "over"), ...Object.values(BOSSES).filter((b) => b.zone === "over")];
  assert.ok(kept.length > 5);
  for (const s of kept) for (const j of [-1, -4]) assert.ok(at(s.x, s.z, j), JSON.stringify(s));
  assert.match(at(210, 0)!, /water/);
  assert.match(at(PLOT.x + 2, PLOT.z + 2)!, /homestead/);
});

test("the village and the castle are whole between their houses and walls, and no boss ground or quest site can be undermined", () => {
  const disc = (s: { x: number; z: number }, r: number, depths: number[]) => {
    for (let a = 0; a < 12; a++) for (const k of [0, 0.5, 0.9]) for (const j of depths) {
      const x = s.x + Math.cos(a * Math.PI / 6) * r * k, z = s.z + Math.sin(a * Math.PI / 6) * r * k;
      assert.ok(at(x, z, j), `${x.toFixed(0)}, ${z.toFixed(0)}, ${j}`);
    }
  };
  disc(VILLAGE, VILLAGE.r, [-1, -6]);
  disc(HILL, 26, [-1, -6, -14, -40]);
  for (const b of Object.values(BOSSES)) if (b.zone === "over") disc(b, b.r, [-1, -6, -14, -40]);
  for (const q of QUEST_SITE_ANCHORS) if (q.zone === "over") disc(q, q.radius, [-1, -14, -40]);
});

test("nothing can be piled up on a road, and a deep tunnel may pass under it", () => {
  const [x, z] = PATH_MAIN[2];
  assert.ok(at(x, z, 0));
  assert.ok(at(x, z, 3));
  assert.equal(at(x, z, -14), null);
});

test("the Green Gate cannot be passed from below while it is shut, and its wall keeps its footing once it is open", () => {
  const f = new DigField(() => 0, BOUNDS, refuse, 11);
  const between = (z: number) => [GATE.x - 1.6, GATE.x, GATE.x + 1.6].map((x) => [Math.floor(x), Math.floor(z)]);
  open = false;
  try {
    // from one edge of the country to the other, at every depth: no block gives way, and no old hollow leads through
    f.lie(11, wallGround);
    for (let z = BOUNDS.minZ; z < BOUNDS.maxZ; z += 1) for (const [i, l] of between(z)) for (let j = -1; j >= -DEPTH; j--) {
      assert.match(f.digIssue([i, j, l])!, /Green Gate/, `${i}, ${j}, ${l}`);
    }
    assert.equal(at(GATE.x - 8, 80), null, "the ground before it is free");
  } finally { open = true; }
  for (const j of [-1, -8]) assert.match(at(GATE.x, 60, j)!, /Walls stand/);
  assert.equal(at(GATE.x, 60, -14), null, "once it is open, a deep tunnel may pass beneath");
});

test("what people come to find keeps the ground it stands on, a few metres of it and no more", () => {
  const over = (s: { zone: string }) => s.zone === "over";
  const spots = [...FINDS.filter(over), ...CACHE_DEFS.filter(over), ...ENCOUNTERS.filter(over), { x: -11, z: 53 }, DIGGING, { x: 70, z: 20 }];
  assert.ok(spots.length > 8);
  for (const s of spots) {
    for (const [a, b] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) assert.ok(at(s.x + a, s.z + b), `${s.x}, ${s.z}`);
  }
  assert.equal(at(-58, 34, -7), null, "deep below the trapper's box is anybody's");
  assert.equal(at(-58 + 4, 34), null, "and so is the ground beside it");
});

test("stones, beasts, lairs and trees of the ready-made sets keep their ground on every preset, though Low draws few of them", () => {
  const spots: { x: number; z: number }[] = [...wiredLandmarkPlacements().filter((p) => p.region === "hearthfen"), { x: -21, z: 118.5 }, { x: 100, z: 60 }];
  for (const f of ["meshy20.ts", "meshy-env01.ts"]) {
    const placed = readFileSync(new URL(f, import.meta.url), "utf8").match(/\{ x: -?[\d.]+, z: -?[\d.]+/g)!;
    assert.ok(placed.length >= 6, f);
    for (const p of placed) spots.push({ x: +p.split(/x: |,/)[1], z: +p.split("z: ")[1] });
  }
  assert.ok(spots.length > 50 && NIGHT_SLOTS.some((s) => s.group === "ov_web"));
  for (const { x, z } of spots) for (const j of [-1, -3]) assert.ok(at(x, z, j), `${x}, ${z} would hang over a hole: give it a place in PROPS (digProtection.ts)`);
  for (const [x, z] of [[-34, 22], [28, -20], [-16, 32]]) for (let a = 0; a < 12; a++)
    assert.ok(at(x + Math.cos(a * Math.PI / 6) * 1.85, z + Math.sin(a * Math.PI / 6) * 1.85), `the mound of the apple tree at ${x}, ${z} would hang over a hole`);
  assert.equal(at(-34, 22, -6), null, "deep below its roots is anybody's");
  assert.equal(at(-34, 24.5), null, "and so is the ground beside it");
});

test("trees that Low leaves out keep their ground there too: the hole would still be there on High", () => {
  const birch = { x: -44.4, z: 24.7, scale: 1 }, told = landRefusal({ height: () => 0, water: () => 0, plot: () => false, gate: () => true, trees: () => [birch] });
  const cell = (dx: number, j = -1) => told([Math.floor(birch.x + dx), j, Math.floor(birch.z)]);
  assert.equal(at(birch.x, birch.z), null, "nothing else keeps it");
  assert.equal(cell(0), "Old roots hold this ground.", "words that make sense where no tree is to be seen");
  assert.ok(cell(0, -3) && !cell(0, -5) && !cell(2), "no more of it than the tree needs");
  // wherever in its block it stands, no part of the trunk is over ground that may go
  for (const scale of [0.85, 1.15]) for (const x of [0, 0.25, 0.5, 0.9]) for (const z of [0, 0.4, 0.75]) {
    const tree = { x: -44 + x, z: 24 + z, scale }, kept = landRefusal({ height: () => 0, water: () => 0, plot: () => false, gate: () => true, trees: () => [tree] });
    for (let a = 0; a < 24; a++) assert.ok(kept([Math.floor(tree.x + Math.cos(a * Math.PI / 12) * 0.4 * scale), -1, Math.floor(tree.z + Math.sin(a * Math.PI / 12) * 0.4 * scale)]), `${x}, ${z}, ${scale}, ${a}`);
  }
});

test("a tree planted after its ground was first asked about keeps it all the same", () => {
  const trees: { x: number; z: number; scale: number }[] = [], told = landRefusal({ height: () => 0, water: () => 0, plot: () => false, gate: () => true, trees: () => trees });
  assert.equal(told([-45, -1, 24]), null);
  trees.push({ x: -44.4, z: 24.7, scale: 1 });
  assert.equal(told([-45, -1, 24]), "Old roots hold this ground.");
});

test("an ore seam that has been mined out, and flax, keep the ground they grow back on", () => {
  const seams = SEAMS.filter((s) => s.zone === "over");
  assert.ok(seams.length >= 13);
  for (const s of seams) for (const [a, b] of [[0, 0], [0.9, 0], [-0.9, 0], [0, 0.9], [0, -0.9]]) assert.ok(at(s.x + a, s.z + b), `${s.id} would hang over a hole`);
  // the rock of a boulder reaches 1.25 m from its middle, all round
  for (const s of seams) for (let a = 0; a < 24; a++) { const r = s.face ? 1.05 : 1.25; assert.ok(at(s.x + Math.cos(a * Math.PI / 12) * r, s.z + Math.sin(a * Math.PI / 12) * r), `${s.id}: its rim would hang over a hole`); }
  assert.equal(at(-23, 22), "This seam grows back. Dig beside it.");
  assert.ok([[3, 0], [-3, 0], [0, 3], [0, -3]].some(([a, b]) => !at(-23 + a, 22 + b)), "and beside it one may dig");
  const flax = readFileSync(new URL("overworld.ts", import.meta.url), "utf8").match(/\(\[(.*)\] as \[number, number\]\[\]\)\.entries\(\)\) mkNode\("fibre_"/)![1].match(/-?[\d.]+, -?[\d.]+/g)!;
  assert.equal(flax.length, 6);
  // its stalk is solid 0.2 m round, which keeps the blocks whose middle is within 0.65 m of it
  for (const f of flax) for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) {
    const [x, z] = f.split(", ").map(Number), i = Math.floor(x + a), l = Math.floor(z + b);
    assert.ok(at(i, l) || Math.hypot(i + 0.5 - x, l + 0.5 - z) < 0.65, `the flax at ${f} would hang over a hole at ${i}, ${l}`);
  }
});

test("a cave's mouth keeps the ground under its boulders and before it, and the ground round about is free", () => {
  const mouths = CAVES.filter((c) => c.host === "over");
  assert.ok(mouths.length >= 3);
  for (const c of mouths) {
    const ahead = [Math.sin(c.yaw), Math.cos(c.yaw)], spot = (side: number, on: number) => at(c.x + ahead[0] * on + ahead[1] * side, c.z + ahead[1] * on - ahead[0] * side);
    // the shoulders, the hill behind, the cairn, and where one stands on coming out (data/zones.ts)
    for (const [side, on] of [[0, 0], [-4.4, 0], [4.4, 0], [0, 5.6], [2, 5.4], [0, -4.5]]) assert.ok(spot(side, on), `${c.id}: ${side}, ${on}`);
    assert.ok([[-10, 0], [10, 0], [0, 10], [0, -10]].some(([side, on]) => !spot(side, on)), `${c.id} takes no more than it needs`);
  }
});

test("most of the wild country can be dug", () => {
  let open = 0, all = 0;
  for (let x = BOUNDS.minX + 8; x < 90; x += 5) for (let z = BOUNDS.minZ + 8; z < BOUNDS.maxZ - 8; z += 5) { all++; if (!at(x, z)) open++; }
  assert.ok(open / all > 0.55, `${(open / all * 100).toFixed(0)}% open`);
});
