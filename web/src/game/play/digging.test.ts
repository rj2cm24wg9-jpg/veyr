import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import * as THREE from "three";
import { ChunkBatch, fernGeo, flowerGeo, grassGeo, onLeafAtlas, Scatter, treeGeo } from "../engine/kit.ts";
import { setLowTierModels } from "../engine/lowTier.ts";
import { bushesOf, stand } from "../look/grove.ts";
import { CoverWindow, type Land, type Lawn } from "../look/ground-cover.ts";
import { Woodland } from "../look/woodland.ts";
import { Digging, type Body, type DigHost } from "./digging.ts";
import type { GroundChange, GroundResult } from "../../net/dig-save.ts";

afterEach(() => setLowTierModels(() => false));
const TALL = 1.85, EYE = 1.72, FRAME = 1 / 60;
type Height = (x: number, z: number) => number;
/** Open country well away from anything protected, dug by the real code; only the drawing, the sounds and the save are stood in for. */
async function miner(height: Height, { pick = 4, bag = 40, root = new THREE.Group(), standing = () => false, clear = (x, z) => ({ x, z }), night = () => 0, others = () => [], turf = () => {}, change }:
  { turf?: DigHost["turf"]; night?: () => number; others?: DigHost["others"]; pick?: number; bag?: number | ((id: string) => number); root?: THREE.Group; standing?: DigHost["standing"]; clear?: DigHost["clear"]; change?: (c: GroundChange) => Promise<GroundResult> } = {}) {
  const said: string[] = [], sounds: string[] = [], quiet = { burst() {} } as unknown as DigHost["dust"];
  const heard = new Proxy({}, { get: (_, name: string) => () => void sounds.push(name) }) as DigHost["audio"];
  const host = {
    root, ground: { bounds: { minX: -112, maxX: 236, minZ: -72, maxZ: 212 }, waterAt: () => 0, lawnAt: () => ({ color: [0.3, 0.4, 0.2], splat: [1, 0, 0], normal: [0, 1, 0] }), hide() {} },
    heightAt: height, lawnMaterial: new THREE.MeshBasicMaterial(), low: true, groundAt: height, gate: () => false, nodes: [], standing, clear,
    count: (id: string) => (typeof bag === "number" ? bag : bag(id)), tool: () => "the-pick", tall: () => TALL, others, dust: quiet, sparks: quiet, audio: heard, turf, floater() {}, say: (t: string) => void said.push(t), tip() {}, struck() {}, result() {}, failed() {}, shake() {}, lens() {}, night,
  } as unknown as DigHost;
  const dig = new Digging(host);
  await dig.open({ load: async () => ({ parts: [], starter: undefined }), change: change ?? (async (c) => ({ items: [], got: c.give?.n ?? 0, dropped: 0 })) }, "test");
  const look = (p: Body, yaw: number, pitch: number) => dig.look(p, p.y + EYE, [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], pitch, pick);
  /** Lets a moment pass, walking (vx, vz) metres a second. */
  const go = (p: Body, seconds: number, vx = 0, vz = 0) => {
    for (let t = 0; t < seconds; t += FRAME) {
      const x = p.x, z = p.z;
      p.x += vx * FRAME; p.z += vz * FRAME;
      if (dig.near({ ...p }) || dig.field.near(x, z)) { dig.walk(x, z, p); p.y = dig.stand(p, FRAME); } else p.y = height(p.x, p.z);
    }
  };
  return { dig, said, sounds, look, go, pick };
}

test("a block put down at your own feet lifts you onto it, wherever in a block the grass happens to lie", async () => {
  const wrong: string[] = [];
  for (const slope of [0, 0.35]) for (let part = 0; part < 20; part += 2) for (const [ox, oz] of [[0.5, 0.5], [0.2, 0.5], [0.85, 0.15]]) {
    const height: Height = (x) => 10 + part / 20 + (x + 60) * slope, { dig, look, go } = await miner(height);
    const p = { x: -60 + ox, y: 0, z: 20 + oz };
    p.y = height(p.x, p.z);
    look(p, 0, 1.5);
    const cell = dig.target?.before;
    if (!cell || !dig.place(p)) { wrong.push(`${part / 20} slope ${slope}: refused`); continue; }
    go(p, 3);
    if (Math.abs(p.y - (cell[1] + 1)) > 0.02) wrong.push(`${(part / 20).toFixed(2)} slope ${slope} at ${ox},${oz}: feet at ${p.y.toFixed(2)}, block top at ${cell[1] + 1}`);
  }
  assert.deepEqual(wrong, []);
});

test("nobody falls through solid ground, even when a block comes back around them", async () => {
  const { dig, go } = await miner(() => 10.7);
  const p = { x: -59.5, y: 10.7, z: 20.5 };
  for (let j = 10; j > 3; j--) assert.ok(dig.field.dig([-60, j, 20]), `block ${j}`);
  go(p, 3);
  const floor = p.y;
  assert.ok(floor < 6, `stands at the bottom of the shaft, ${floor}`);
  // the save refused all of it: the rock is there again
  for (let j = 10; j > 3; j--) dig.field.revert([-60, j, 20], undefined);
  go(p, 1);
  assert.ok(Math.abs(p.y - 10.7) < 0.01, `out on the grass again: ${p.y}`);
});

test("rock that comes back over a miner in a passage puts them where there is room, not up through the hill", async () => {
  const { dig, go } = await miner(() => 20.4);
  // a passage 1 x 2 and six long, eight metres down, in rock with no hollow of its own
  let l = 20;
  const whole = () => { for (let i = -63; i <= -56; i++) for (let j = 10; j <= 13; j++) for (const c of [l - 1, l, l + 1]) if (!dig.field.solid(i, j, c)) return false; return true; };
  while (!whole()) l += 3;
  for (let i = -62; i <= -57; i++) for (const j of [11, 12]) assert.ok(dig.field.dig([i, j, l]));
  for (const back of [[12], [11], [11, 12]]) {
    const p = { x: -59.5, y: 11, z: l + 0.5 };
    go(p, 0.1);
    assert.equal(p.y, 11);
    for (const j of back) dig.field.revert([-60, j, l], undefined);
    go(p, 1);
    assert.ok(p.y < 13 && dig.field.fits(p.x, p.y, p.z, TALL), `block ${back}: at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`);
    for (const j of back) dig.field.dig([-60, j, l]);
  }
});

for (const low of [true, false]) test(`${low ? "Low" : "High"}: what grew on a dug block is gone for good, and comes back with untouched ground`, async () => {
  setLowTierModels(() => low);
  const root = new THREE.Group(), mat = new THREE.MeshBasicMaterial(), wood = new ChunkBatch(64, 180), ferns = new Scatter([{ geo: fernGeo(), mat }], 64, 70);
  const flower = onLeafAtlas(flowerGeo(11)), oak = treeGeo("oak", 1), at = [-59.5, 20.5] as const, tree = [-50.5, 20.5] as const;
  wood.add("leaf", mat, flower, at[0], 10.7, at[1], 0, 1, 1, false, { from: 0, scale: Infinity }, null, 28);
  wood.add("leaf", mat, oak.whole, tree[0], 10.7, tree[1], 0, 1, 1, true, { from: 5, scale: 10 }, oak.far);
  ferns.add(at[0], 10.65, at[1]);
  ferns.add(-40.5, 10.65, 20.5);
  wood.build(root);
  ferns.build(root);
  const see = (x: number) => { wood.cull(x, 20.5, 180); ferns.cull(x, 20.5, 58); };
  /** triangles drawn whose middle is over this block, and the ferns that stand on it */
  const over = ([x, z]: readonly [number, number]) => {
    let n = 0;
    root.traverse((o) => {
      const m = o as THREE.InstancedMesh, p = m.isMesh && m.visible ? m.geometry.getAttribute("position") : null;
      if (!p) return;
      if (m.isInstancedMesh) { for (let k = 0; k < m.count; k++) { const e = m.instanceMatrix.array, q = k * 16; if (e[q + 5] && Math.hypot(e[q + 12] - x, e[q + 14] - z) < 0.6) n++; } return; }
      const ix = m.geometry.index!, end = Math.min(ix.count, m.geometry.drawRange.count);
      for (let k = 0; k < end; k += 3) {
        const [a, b, c] = [ix.getX(k), ix.getX(k + 1), ix.getX(k + 2)];
        if (a !== b && b !== c && Math.hypot((p.getX(a) + p.getX(b) + p.getX(c)) / 3 - x, (p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3 - z) < 0.6) n++;
      }
    });
    return n;
  };
  const { dig, look } = await miner(() => 10.7, { root, standing: (x, z) => Math.hypot(x - tree[0], z - tree[1]) < 1.2 });
  see(at[0]);
  const grown = over(at), wooded = over(tree);
  assert.ok(grown > 10 && wooded > 10, `${grown} and ${wooded} to begin with`);
  const p = { x: at[0], y: 10.7, z: 18.9 };
  for (let n = 0; n < 9 && dig.field.change(-60, 10, 20) !== 0; n++) { look(p, 0, 0.85); dig.strike(p, 4, 1); }
  assert.equal(dig.field.change(-60, 10, 20), 0, "the block came out");
  assert.equal(over(at), 0, "at once");
  for (const x of [at[0] + 3, at[0] + 50, at[0] + 120, at[0]]) see(x);
  assert.equal(over(at), 0, "after a walk away and back");
  assert.equal(over(tree), wooded, "the tree beside it stands");
  dig.close();
  see(at[0]);
  assert.equal(over(at), grown, "another world has its flowers");
});

test("no blade of grass hangs over a hole, whether it is dug now or was there when the world opened", async () => {
  const meadow = () => {
    const root = new THREE.Group(), tufts = new Scatter([{ geo: grassGeo(29, 16, 0.2, 1.15), mat: new THREE.MeshBasicMaterial() }], 48, 45);
    for (let n = 0; n < 900; n++) tufts.add(-66 + (n % 30) * 0.41, 10.68, 14 + Math.floor(n / 30) * 0.41, n, 0.8 + (n % 7) * 0.1);
    tufts.build(root);
    return { root, blocks: [...root.children] as THREE.InstancedMesh[] };
  };
  /** How far each blade's foot is from the hole, tuft by tuft; nothing for a tuft that is gone. */
  const feet = (blocks: THREE.InstancedMesh[], [i, , l]: readonly [number, number, number]) => blocks.flatMap((m) => {
    const p = m.geometry.getAttribute("position"), at = new THREE.Matrix4(), v = new THREE.Vector3();
    return Array.from({ length: m.count }, (_, k) => {
      m.getMatrixAt(k, at);
      const from: number[] = [];
      for (let q = 0; at.elements[5] && q < p.count; q++) if (!p.getY(q)) { v.fromBufferAttribute(p, q).applyMatrix4(at); from.push(Math.hypot(Math.max(i - v.x, 0, v.x - i - 1), Math.max(l - v.z, 0, v.z - l - 1))); }
      return from;
    });
  });
  const cell = [-60, 10, 20] as const, now = meadow(), before = feet(now.blocks, cell);
  assert.ok(before.flat().some((d) => d === 0), "grass over the block to begin with");
  const { dig } = await miner(() => 10.7, { root: now.root });
  breakIt(dig, cell);
  const after = feet(now.blocks, cell), nearest = Math.min(...after.flat());
  assert.ok(nearest > 0.45, `the nearest blade stands ${nearest.toFixed(2)} m from the hole`);
  assert.ok(after.filter((t, k) => t.length && Math.min(...before[k]) < 0.3).length > 5, "tufts beside it draw in and are not all lost");
  before.forEach((t, k) => { if (Math.min(...t) > 1.2) assert.deepEqual(after[k], t, "grass further off is left alone"); });
  const loaded = meadow(), other = await miner(() => 10.7, { root: loaded.root });
  assert.ok(other.dig.field.dig([...cell]));
  (other.dig as unknown as { clearPlants(): void }).clearPlants();
  // (told as yes or no: to spell out how two meadows differ takes gigabytes)
  assert.ok(isDeepStrictEqual(feet(loaded.blocks, cell), after), "a hole that was there already looks the same");
  dig.close();
  assert.ok(isDeepStrictEqual(feet(now.blocks, cell), before), "another world has its grass");
  // of two holes the second could not be saved: that ground has its grass again, and the first is as bare as it was
  let full = false;
  const third = meadow(), { dig: two } = await miner(() => 10.7, { root: third.root, change: async (c) => { if (full) throw new Error("no room"); return { items: [], got: c.give?.n ?? 0, dropped: 0 }; } });
  const saved = () => (two as unknown as { saving: Promise<void> }).saving;
  breakIt(two, cell);
  await saved();
  full = true;
  breakIt(two, [-59, 10, 20]);
  assert.ok(!isDeepStrictEqual(feet(third.blocks, cell), after), "the second hole clears its own grass");
  await saved();
  assert.equal(two.field.change(-59, 10, 20), undefined);
  assert.ok(isDeepStrictEqual(feet(third.blocks, cell), after), "grass comes back with the turf that could not be dug");
});

/** Level turf, green all over, as the new grass reads it off the terrain. */
function meadowLawn(x0: number, z0: number, squares: number, y: number): Lawn {
  const nx = squares + 1, three = (at: (i: number, j: number) => number[]) => Float32Array.from(Array.from({ length: nx * nx }, (_, k) => at(k % nx, Math.floor(k / nx))).flat());
  return { x0, z0, step: 2, nx, nz: nx, pos: three((i, j) => [x0 + i * 2, y, z0 + j * 2]), nor: three(() => [0, 1, 0]), col: three(() => [0.2, 0.3, 0.1]), splat: three(() => [1, 0, 0]) };
}
test("the new blades keep off a hole as the old tufts do, and are told of every change to the turf", async () => {
  const land: Land = { id: "over", lawn: meadowLawn(-80, 0, 40, 10.7), blocks: { hit: () => false }, lore: {}, floors: null }, asked: (string | undefined)[] = [];
  let full = false;
  const window = new CoverWindow(256), turf = (at?: readonly number[]) => { asked.push(at?.join()); if (at) window.forget(at[0], at[2], at[0] + 1, at[2] + 1); else window.enter(land); };
  const { dig } = await miner(() => 10.7, { turf, change: async (c) => { if (full) throw new Error("no room"); return { items: [], got: c.give?.n ?? 0, dropped: 0 }; } });
  land.lore = { bare: (x, z) => dig.bare(x, z) };
  window.enter(land);
  /** How far the nearest half-metre square with grass on it is from this block, and how many there are within three metres. */
  const grown = ([i, , l]: readonly [number, number, number]) => {
    let near = Infinity, n = 0;
    for (let k = 0; k < 400 && window.step(i, l, 26, 9); k++);
    for (let sx = (i - 3) * 2; sx < (i + 4) * 2; sx++) for (let sz = (l - 3) * 2; sz < (l + 4) * 2; sz++) {
      if (!window.bytes[(((sz & 255) << 8) + (sx & 255)) * 4]) continue;
      const x = sx / 2, z = sz / 2;
      near = Math.min(near, Math.hypot(Math.max(i - x - 0.5, 0, x - i - 1), Math.max(l - z - 0.5, 0, z - l - 1)));
      n++;
    }
    return { near, n };
  };
  const cell = [-60, 10, 20] as const, saved = () => (dig as unknown as { saving: Promise<void> }).saving, whole = grown(cell);
  assert.equal(whole.near, 0, "grass on the block to begin with");
  breakIt(dig, cell);
  assert.equal(asked.pop(), cell.join());
  const cut = grown(cell);
  assert.equal(cut.near, 0.5, "half a metre round a hole is bare, as the tufts leave it");
  assert.equal(whole.n - cut.n, 16, "and no more than that");
  await saved();
  breakIt(dig, [-60, 9, 20]);
  await saved();
  assert.deepEqual(grown(cell), cut, "deeper down there is no turf to lose");
  full = true;
  asked.length = 0;
  breakIt(dig, [-59, 10, 20]);
  assert.ok(grown(cell).n < cut.n);
  await saved();
  assert.deepEqual(grown(cell), cut, "a hole that could not be saved has its grass again");
  assert.deepEqual([...new Set(asked)], ["-59,10,20"], "and only there is it grown again, not over the whole land");
  asked.length = 0;
  breakIt(dig, [-60, 8, 20]);
  await saved();
  assert.equal(asked.length, 0, "far below, none of it is touched");
  dig.field.place([-60, 9, 20], "soil");
  dig.field.place([-60, 10, 20], "soil");
  dig.redraw([-60, 10, 20]);
  assert.deepEqual(grown(cell), cut, "nor does grass grow at once on earth that was put back");
  asked.length = 0;
  dig.close();
  assert.ok(asked.includes(undefined));
  assert.deepEqual(grown(cell), whole, "another world has its grass");
});

test("a bush of the new woods goes with the ground it stood on, near or far, and comes back when that could not be dug", async () => {
  const root = new THREE.Group(), woods = new Woodland(64, 340), bush = stand(bushesOf()), mat = new THREE.MeshBasicMaterial();
  for (let i = 0; i < 6; i++) woods.add("leaf", mat, bush, -59.5 + i * 2, 10.7, 20.5);
  woods.build(root);
  woods.cull(-60, 20, 100);
  const shown = () => Array.from({ length: 6 }, (_, i) => +woods.mesh!.getVisibleAt(i)).join("");
  let full = false;
  const { dig } = await miner(() => 10.7, { root, change: async (c) => { if (full) throw new Error("no room"); return { items: [], got: c.give?.n ?? 0, dropped: 0 }; } });
  const saved = () => (dig as unknown as { saving: Promise<void> }).saving;
  assert.equal(shown(), "111111");
  breakIt(dig, [-60, 10, 20]);
  assert.equal(shown(), "011111", "gone at once, not at the next step");
  await saved();
  woods.cull(-40, 20, 100);
  woods.cull(-60, 20, 100);
  assert.equal(shown(), "011111", "and it does not come back when somebody walks by");
  breakIt(dig, [-59, 10, 20]);
  assert.equal(shown(), "011111", "a bush beside a hole keeps its place");
  await saved();
  full = true;
  breakIt(dig, [-58, 10, 20]);
  assert.equal(shown(), "001111");
  await saved();
  assert.equal(shown(), "011111", "the ground is whole again, and so is what grew on it");
  dig.close();
  assert.equal(shown(), "111111", "another world has all of them");
});

/** Aims at the block straight ahead at the given height, whatever else the eye would see on the way. */
const at = (dig: Digging, cell: readonly [number, number, number], before: readonly [number, number, number] = [cell[0], cell[1] + 1, cell[2]]) => { (dig as unknown as { aimed: unknown }).aimed = { cell, before }; };
const breakIt = (dig: Digging, cell: readonly [number, number, number]) => { for (let n = 0; n < 12 && dig.field.solid(...cell); n++) { at(dig, cell); dig.strike({ x: cell[0] + 0.5, y: cell[1] + 1, z: cell[2] + 0.5 }, 9, 1); } assert.equal(dig.field.solid(...cell), false); };

test("loose ore is never strewn under a floor, whenever that was laid, and lies there again once it is taken up", async () => {
  let floor: readonly [number, number] | null = null;
  const { dig } = await miner(() => 10.7, { standing: (x, z) => !!floor && Math.hypot(x - floor[0], z - floor[1]) < 1.5 });
  const land = dig as unknown as Record<"loose" | "signs", { at: readonly [number, number, number] }[]>, [i, , l] = land.loose[0].at, p = { x: i + 0.5, y: 10.7, z: l + 4 };
  const lies = () => { dig.update(p, true, true, false, 0, FRAME); return land.signs.some(({ at }) => at[0] === i && at[2] === l); };
  assert.ok(lies());
  // the homestead is read in after the ground is
  floor = [i + 0.5, l + 0.5];
  dig.built();
  assert.ok(!lies());
  floor = null;
  dig.built();
  assert.ok(lies());
});

test("rubble is thrown on a heap beside it on the same level, never on one through the rock", async () => {
  const asked: { cell: string; heaps: number; pick?: string }[] = [];
  let n = 0;
  const { dig } = await miner(() => 10.7, { change: async (c) => {
    asked.push({ cell: `${c.x},${c.z}`, heaps: c.heaps!.length, pick: c.pick });
    return { items: [], got: 0, dropped: 1, heap: c.heaps![0] ?? `heap-${++n}` };
  } });
  for (const cell of [[-60, 10, 20], [-59, 10, 20], [-60, 9, 20], [-60, 8, 20], [-60, 7, 20], [-60, 6, 20], [-60, 5, 20], [-40, 10, 20]] as const) breakIt(dig, cell);
  await (dig as unknown as { saving: Promise<void> }).saving;
  assert.deepEqual(asked.map((a) => a.heaps), [0, 1, 1, 1, 0, 1, 1, 0], "a new heap three metres further down, and far away");
  assert.equal(asked[0].pick, "the-pick");
});

test("nothing is put into a hole that is not saved yet, so a refused blow gives everything back", async () => {
  const waits: { go: () => void; fail: () => void }[] = [];
  const { dig } = await miner(() => 10.7, { change: (c) => new Promise((go, fail) => waits.push({ go: () => go({ items: [], got: c.give?.n ?? 0, dropped: 0 }), fail: () => fail(new Error("Equip a stronger pick.")) })) });
  const cell = [-60, 10, 20] as const, p = { x: -58.5, y: 10.7, z: 20.5 };
  breakIt(dig, cell);
  await Promise.resolve();
  at(dig, [-60, 9, 20], cell);
  assert.equal(dig.place(p), false, "not while the blow is on its way");
  assert.equal(dig.field.solid(...cell), false);
  waits[0].fail();
  await (dig as unknown as { saving: Promise<void> }).saving;
  assert.equal(dig.field.change(...cell), undefined, "the turf is whole again");
  breakIt(dig, cell);
  await Promise.resolve();
  waits[1].go();
  await (dig as unknown as { saving: Promise<void> }).saving;
  at(dig, [-60, 9, 20], cell);
  assert.equal(dig.place(p), true, "and once it is saved the hole can be filled");
});

test("a pit stops whatever walks on the grass; a step down does not, nor does a passage far below", async () => {
  const { dig } = await miner(() => 10.7), walker = 10.7;
  assert.equal(dig.top(-59.5, 20.5), undefined, "untouched ground is the land's own");
  dig.field.dig([-60, 10, 20]);
  assert.equal(dig.top(-59.5, 20.5), 10);
  assert.equal(dig.wall(-59.5, 20.5, walker), false, "one block down is a stride");
  dig.field.dig([-60, 9, 20]); dig.field.dig([-60, 8, 20]);
  assert.equal(dig.top(-59.5, 20.5), 8);
  assert.equal(dig.wall(-59.5, 20.5, walker), true, "nobody strolls into a shaft");
  assert.equal(dig.wall(-58.5, 20.5, 8), true, "or out of one");
  assert.equal(dig.wall(-58.5, 20.5, walker), false, "its rim is still good ground");
  dig.field.dig([-50, 3, 20]);
  assert.equal(dig.top(-49.5, 20.5), 10.7, "over a passage the grass is where it was");
  assert.equal(dig.wall(-49.5, 20.5, walker), false);
  for (const j of [11, 12]) dig.field.place([-60, j, 30], "stone");
  assert.equal(dig.wall(-59.5, 30.5, walker), true, "and a wall somebody built is a wall");
  dig.close();
  assert.equal(dig.top(-59.5, 20.5), undefined);
});

test("somebody who left the game under the river comes back on its bank, and the way up never leads into the water", async () => {
  const river = (x: number) => x > -70 && x < -50, { dig } = await miner(() => 10.7, { clear: (x, z) => (river(x) ? null : { x, z }) });
  const under = { x: -60, y: 10.7, z: 20 };
  assert.equal(dig.ashore(under), true);
  assert.ok(!river(under.x) && under.y === 10.7, `at ${under.x}`);
  const dry = { x: -45, y: 10.7, z: 20 };
  assert.equal(dig.ashore(dry), false, "on dry land nobody is moved");
  assert.deepEqual(dry, { x: -45, y: 10.7, z: 20 });
  const below = { x: -59.5, y: 2, z: 20.5 };
  for (const j of [2, 3]) dig.field.dig([-60, j, 20]);
  assert.equal(dig.climb(below), true);
  assert.ok(!river(below.x), `climbed out at ${below.x}`);
});

test("on ground that may not be dug, the panel leaves its place to the build button", async () => {
  const { dig, look } = await miner(() => 10.7, { standing: () => true }), p = { x: -59.5, y: 10.7, z: 20.5 };
  assert.deepEqual(look(p, 0, 1.2), { text: "Something stands on this ground.", can: false, barred: true }, "whoever holds a pick is told why");
  assert.equal(dig.hud(p, true), null);
  assert.equal(dig.look(p, p.y + EYE, [0, -1, 0], 1.5, 0), null, "empty hands have not asked");
  const open = await miner(() => 10.7);
  assert.equal(open.look(p, 0, 1.2)?.can, true);
  assert.ok(open.dig.hud(p, true));
});

/** Frames of the game with somebody standing still, looking at whatever `see` finds. */
const frames = (dig: Digging, p: Body, seconds: number, see: () => unknown, playing = true, here = true) => { for (let t = 0; t < seconds; t += FRAME) { see(); dig.update(p, here, playing, true, t, FRAME); } };

test("the panel does not come and go under the thumb that holds its button", async () => {
  const { dig, look } = await miner(() => 10.7), p = { x: -59.5, y: 10.7, z: 20.5 }, sky = () => look(p, 0, -0.9);
  frames(dig, p, 0.2, () => look(p, 0, 0.9));
  frames(dig, p, 0.5, sky);
  assert.ok(dig.hud(p, true), "a glance away does not take it");
  frames(dig, p, 0.6, sky);
  assert.equal(dig.hud(p, true), null, "nothing here to work: the build button has its place back");
  look(p, 0, 0.9);
  dig.lay(true, p);
  frames(dig, p, 3, sky);
  assert.ok(dig.hud(p, true), "held, it stays wherever the miner looks");
  dig.lay(false);
  frames(dig, p, 1, sky);
  assert.equal(dig.hud(p, true), null);
});

test("the button held down goes on putting ground back, and stops with the last block, a menu, or the finger", async () => {
  let left = 6;
  const { dig, look, said } = await miner(() => 10.7, { bag: () => left, change: async (c) => { if (c.take) left--; return { items: [], got: 0, dropped: 0 }; } });
  let yaw = 0;
  const p = { x: -59.5, y: 10.7, z: 20.5 }, see = () => look(p, yaw += 0.03, 0.75), built = () => dig.field.size; // turning about, or there is soon no room
  see();
  dig.lay(true, p);
  assert.equal(built(), 1, "the first at once");
  frames(dig, p, 0.3, see); await new Promise((go) => setTimeout(go));
  assert.equal(built(), 1, "a tap is one block");
  for (let n = 0; n < 40; n++) { frames(dig, p, 0.05, see); await new Promise((go) => setTimeout(go)); }
  assert.ok(built() >= 4 && built() <= 6, `${built()} blocks`);
  const n = built();
  dig.lay(false);
  frames(dig, p, 1, see);
  assert.equal(built(), n, "let go");
  see(); dig.lay(true, p); frames(dig, p, 0.1, see, false); await new Promise((go) => setTimeout(go));
  const m = built();
  frames(dig, p, 1, see);
  assert.equal(built(), m, "a menu lets go of it too");
  left = 0;
  see(); dig.lay(true, p);
  frames(dig, p, 1, see);
  assert.equal(built(), m);
  assert.equal(said.filter((s) => s === "You carry nothing to put back.").length, 1, "told once, not four times a second");
});

test("a slow save lets nobody build with ground they do not have", async () => {
  const waits: (() => void)[] = [];
  let soil = 2;
  const { dig, look, said } = await miner(() => 10.7, { bag: (id) => (id === "mat_soil" ? soil : 0),
    change: (c) => new Promise((go) => waits.push(() => { soil -= c.take!.length; go({ items: [], got: 0, dropped: 0 }); })) });
  let yaw = 0;
  const p = { x: -59.5, y: 10.7, z: 20.5 }, see = () => look(p, yaw += 0.03, 0.75);
  see();
  assert.equal(dig.hud(p, true)!.choice!.n, 2);
  dig.lay(true, p);
  assert.equal(dig.hud(p, true)!.choice!.n, 1, "spent as it is laid, though the save has not answered");
  frames(dig, p, 3, see);
  assert.equal(dig.field.size, 2, "two were carried, and two are laid");
  assert.equal(dig.hud(p, true)?.choice ?? null, null);
  for (let n = 0; n < 3; n++) { await new Promise((go) => setTimeout(go)); waits.shift()?.(); }
  assert.equal(soil, 0);
  assert.equal(dig.field.size, 2);
  assert.deepEqual(said, []);
});

test("holding the button never hangs a row of lamps, not even when the last of the ground has gone", async () => {
  const has: Record<string, number> = { mat_soil: 1, mat_wood: 9, mat_fibre: 9 };
  const { dig, look } = await miner(() => 10.7, { bag: (id) => has[id] ?? 0, change: async (c) => { for (const [id, n] of c.take ?? []) has[id] -= n; return { items: [], got: 0, dropped: 0 }; } });
  let yaw = 0;
  const p = { x: -59.5, y: 10.7, z: 20.5 }, see = () => look(p, yaw += 0.03, 0.75);
  see(); dig.lay(true, p);
  for (let n = 0; n < 40; n++) { frames(dig, p, 0.05, see); await new Promise((go) => setTimeout(go)); }
  assert.deepEqual([has.mat_soil, dig.field.lamps().length], [0, 0]);
  see(); dig.lay(true, p);
  for (let n = 0; n < 40; n++) { frames(dig, p, 0.05, see); await new Promise((go) => setTimeout(go)); }
  assert.equal(dig.field.lamps().length, 1, "one press, one lamp");
});

test("levelling fills what can be filled from here, and passes over a gap at one's own feet, a lamp or an animal", async () => {
  const cat: Body[] = [], { dig, look, said } = await miner(() => 10, { others: () => cat });
  for (let i = -62; i < -57; i++) for (let l = 18; l < 23; l++) assert.ok(dig.field.dig([i, 9, l]));
  // in the pit, a hand's breadth from the next block
  const p = { x: -59.5, y: 9, z: 20.8 }, back = () => { let n = 0; for (let i = -62; i < -57; i++) for (let l = 18; l < 23; l++) if (dig.field.solid(i, 9, l)) n++; return n; };
  dig.flatten({ ...p, y: 10 });
  for (let n = 1; n < 5; n++) {
    look(p, 0, 0.8);
    dig.lay(true, p); dig.lay(false);
    assert.deepEqual([back(), said], [n, []]);
  }
  assert.ok(!dig.field.solid(-60, 9, 21), "but not the one the miner is touching");
  // a lamp in the nearest hole, and a cat in the next: the one after that is filled, and neither is buried
  const { dig: two, look: see2, said: told } = await miner(() => 10, { others: () => cat }), q = { x: -59.5, y: 10, z: 20.5 };
  for (const l of [21, 22, 23]) for (const j of [9, 8]) two.field.dig([-60, j, l]);
  two.field.hang([-60, 8, 21]);
  cat.push({ x: -59.5, y: 8, z: 22.5 });
  two.flatten(q);
  for (let n = 0; n < 6; n++) { see2(q, 0, 0.8); two.lay(true, q); two.lay(false); }
  assert.equal(two.field.solid(-60, 9, 21) || two.field.solid(-60, 9, 22), false, "neither is roofed over");
  assert.ok(two.field.solid(-60, 8, 23) || told.length, `${told}`);
  assert.match(see2(q, 0, 0.8)!.text, /lamp|way|filled/);
  // only what stands in the way is a refusal: level ground, or a hollow to fill, is not
  const three = await miner(() => 10);
  three.dig.flatten(q);
  for (let n = 0; n < 40 && three.look(q, 0, 0.8)?.can; n++) three.dig.strike(q, 4, 1);
  assert.deepEqual(three.look(q, 0, 0.8), { text: "Level here", can: false, barred: false });
  three.dig.field.dig([-60, 9, 22]);
  assert.deepEqual(three.look(q, 0, 0.8), { text: "Low ground ahead can be filled", can: false, barred: false });
  three.dig.field.hang([-60, 9, 22]);
  assert.deepEqual(three.look(q, 0, 0.8), { text: "A lamp hangs there. Take it down first.", can: false, barred: true });
});

test("while levelling, a lamp still goes where the miner looks", async () => {
  const { dig, look, said } = await miner(() => 10, { bag: (id) => (/wood|fibre/.test(id) ? 3 : 0) }), p = { x: -59.5, y: 10, z: 20.5 };
  dig.flatten(p);
  look(p, 0, 0.75);
  const spot = dig.field.aim([p.x, p.y + EYE, p.z], [0, -Math.sin(0.75), Math.cos(0.75)], 3.4)!.before!;
  assert.equal(dig.place(p), true, said.join());
  assert.deepEqual(dig.field.lamps(), [spot]);
});

test("levelling flattens uneven ground by holding two buttons, and what is beaten flat costs and gives nothing", async () => {
  const paid: GroundChange[] = [], height: Height = (x, z) => 10.6 + (x + 59.5) * 0.35 + Math.sin(z * 1.3) * 0.2;
  const { dig, look } = await miner(height, { change: async (c) => { paid.push(c); return { items: [], got: c.give?.n ?? 0, dropped: 0 }; } });
  const p = { x: -59.5, y: height(-59.5, 20.5), z: 20.5 };
  look(p, 0, 0.9);
  dig.flatten(p);
  assert.equal(dig.hud(p, true)?.level, true);
  for (let turn = 0; turn < 24; turn++) for (let n = 0; n < 40; n++) {
    const offer = look(p, turn * Math.PI / 6, 0.9);
    if (offer?.can) { for (let k = 0; k < 4 && dig.target; k++) dig.strike(p, 4, 1); }
    dig.lay(true, p); dig.lay(false);
    await (dig as unknown as { saving: Promise<void> }).saving;
  }
  const off: string[] = [];
  for (let i = -62; i < -57; i++) for (let l = 18; l < 23; l++) {
    const d = dig.field.floor(i + 0.5, 11.5, l + 0.5) - 11;
    if (Math.hypot(i + 60, l - 20) < 2.3 && Math.abs(d) > 0.1) off.push(`${i},${l}: ${d.toFixed(2)}`);
  }
  assert.deepEqual(off, []);
  const beaten = paid.filter((c) => !c.give && !c.take).length;
  assert.ok(beaten > 3 && paid.some((c) => c.give) && paid.some((c) => c.take), `${beaten} beaten of ${paid.length}`);
  // whoever leaves the level behind has let it go
  p.y = 20;
  frames(dig, p, 0.1, () => {});
  assert.equal((dig as unknown as { level: number | null }).level, null);
});

test("the miner's lamp is lit where the sky does not reach, and at night in anything deeper than a step", async () => {
  let dark = 0;
  const { dig } = await miner(() => 10, { night: () => dark });
  const glow = (y: number, here = true) => { frames(dig, { x: -59.5, y, z: 20.5 }, 3, () => {}, true, here); return Math.round(dig.glow * 100) / 100; };
  for (let j = 9; j > 0; j--) dig.field.dig([-60, j, 20]);
  assert.equal(glow(10), 0);
  assert.equal(glow(8), 0, "two metres down by day the sun does it");
  assert.ok(glow(1) > 0.7, "far down an open shaft"); // one block wide
  dark = 1;
  assert.equal(glow(10), 0, "not on the grass, even at night");
  assert.equal(glow(8), 1);
  dark = 0;
  dig.field.place([-60, 6, 20], "stone");
  assert.equal(glow(1), 1, "under a roof");
  assert.equal(glow(1, false), 0, "and out in any other land");
  glow(1);
  dig.close();
  assert.equal(dig.glow, 0);
});

test("the light on the block in hand lies on the ground as it is drawn, and goes on to the next block with it", async () => {
  const root = new THREE.Group(), land: Height = (x) => 10.3 + (x + 60) * 0.2, { dig, look } = await miner(land, { root }), p = { x: -59.5, y: land(-59.5, 0), z: 20.5 };
  const light = root.getObjectByName("dig-aim") as THREE.Mesh, at = light.geometry.getAttribute("position"), see = () => { look(p, 0, 1.0); frames(dig, p, FRAME, () => {}); };
  const lies = () => Array.from({ length: light.geometry.drawRange.count }, (_, k) => light.geometry.index!.getX(k)).map((v) => [at.getX(v), at.getY(v), at.getZ(v)]);
  see();
  const c = dig.target!.cell, top = lies();
  assert.ok(light.visible && top.length > 0 && (light.material as THREE.Material).depthTest, "seen, and hidden by whoever stands before it");
  for (const [x, y, z] of top) assert.ok(Math.abs(y - land(x, z)) < 1e-5 && x > c[0] - 1e-5 && x < c[0] + 1 + 1e-5 && z > c[2] - 1e-5 && z < c[2] + 1 + 1e-5, `on the turf at ${[x, y, z]}`);
  for (let n = 0; n < 9 && dig.field.solid(...c); n++) { look(p, 0, 1.0); dig.strike(p, 4, 1); }
  assert.ok(!dig.field.solid(...c), "the block came out");
  see();
  const next = dig.target!.cell, moved = lies();
  assert.notDeepEqual(next, c);
  const off = [0, 1, 2].map((k) => Math.max(...moved.map((q) => Math.abs(q[k] - next[k] - 0.5))));
  assert.ok(off[0] < 0.85 && off[1] < 1.05 && off[2] < 0.85, `round the next block now, ${off}`);
});
