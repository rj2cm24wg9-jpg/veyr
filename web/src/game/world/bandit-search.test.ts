import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import type { PlayerState } from "../play/env.ts";
import { banditCrate } from "./bandit-crate.ts";
import { banditSack } from "./bandit-fire.ts";
import { buildCampSearch, SEARCH } from "./bandit-search.ts";
import { bed } from "./bandit-tent.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const frame = (x: number, z: number): Frame => ({ m: new Matrix4().setPosition(x, 0, z), at: (a: number, b: number, c: number) => new Vector3(x + a, b, z + c) }) as Frame;
const bounds = (gs: BufferGeometry[]) => gs.reduce((b, g) => b.union(new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute)), new Box3());

function camp() {
  const parts: { key: string; g: BufferGeometry }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [], h: () => 0 } as unknown as Ctx;
  const put = ((_c, key, g, f, x, y, z, rx = 0, ry = 0, rz = 0) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z)).applyMatrix4(f.m);
    parts.push({ key, g });
  }) as typeof Put;
  const F = [frame(-8, 0), frame(8, 0), frame(0, 8), frame(0, -8)], hero = { x: 0, y: 0, z: 0, yaw: 0, dead: false, regenT: 0 } as unknown as PlayerState & { regenT: number };
  const beds = [0, 1].map((i) => ({ f: F[i], parts: bed(put, ctx, F[i], 0, 0, 0, 0x6a5a48) }));
  const sack = { f: F[2], parts: banditSack(put, ctx, F[2], -0.24) }, crate = { f: F[3], parts: banditCrate(put, ctx, F[3], "ajar") };
  const own = parts.length, said: string[] = [], bandits = { up: false, known: true }, heard: string[] = [];
  const made = buildCampSearch(put, ctx, new Vector3(), { beds, sack, crate }, frame(4, 4), { x: -1.16, z: 0.12 }, { players: () => [hero], say: (s) => said.push(s), audio: { clack() {}, pickup() { heard.push("pickup"); }, step() {} } }, () => bandits.up || !bandits.known, () => bandits.up);
  const root = new Object3D();
  for (const { key, g } of parts) { const m = new Mesh(g); m.name = key; root.add(m); }
  const run = (s: number) => { for (let i = 0; i < s * 30; i++) made.tend(root, 1 / 30); };
  run(0.1);
  return { parts, own, ctx, made, hero, said, heard, bandits, run, beds, sack, crate, all: () => parts.flatMap(({ g }) => Array.from(g.getAttribute("position").array)) };
}
const [BED, BED2, SACK, CRATE, NAIL] = [0, 1, 2, 3, 4];

test("what is hidden joins meshes the camp already draws, lights nothing, and is cheap", () => {
  const c = camp(), mine = c.parts.slice(c.own);
  assert.deepEqual([...new Set(mine.map((p) => p.key))].sort(), ["flat", "planksDark"]);
  assert.equal(c.ctx.glows.length + c.ctx.fires.length, 0);
  const tris = mine.reduce((s, { g }) => s + (g.index?.count ?? g.getAttribute("position").count) / 3, 0);
  assert.ok(tris < 750, `${tris}`);
});

test("each place comes apart its own way, once, and says whether there was anything", () => {
  const c = camp(), was = { bed: bounds([c.beds[0].parts[0]]), sack: bounds(c.sack.parts), lid: bounds(c.crate.parts) };
  assert.deepEqual(c.made.interacts.map((i) => i.label()), ["Search the bed", "Search the bed", "Search the sack", "Search the crate", null]);
  for (const i of [BED, BED2, SACK, CRATE]) {
    c.made.interacts[i].act();
    assert.equal(c.made.interacts[i].label(), null);
    c.made.interacts[i].act();
  }
  c.run(3);
  assert.equal(c.said.length, 4);
  assert.match(c.said[0], /A toll receipt.*may be more/);
  assert.match(c.said[1], /Nothing hidden/);
  assert.match(c.said[2], /Nothing hidden/);
  assert.match(c.said[3], /second receipt.*tally/);
  assert.equal(c.heard.length, 2);
  const bed = bounds([c.beds[0].parts[0]]);
  assert.ok(bed.max.z < was.bed.max.z - 0.6 && bed.max.y > was.bed.max.y + 0.05 && bed.min.y > -0.01, "thrown back on itself");
  const sack = bounds(c.sack.parts);
  assert.ok(sack.max.x > was.sack.max.x + 0.4 && sack.max.y < was.sack.max.y + 0.05 && sack.min.y > -0.05, `${sack.min.y} to ${sack.max.y}`);
  const lid = bounds(c.crate.parts);
  assert.ok(lid.min.y > -0.03 && lid.min.y < 0.1 && lid.max.y < 0.8 && lid.min.z > was.lid.min.z + 0.3, `${lid.min.y} to ${lid.max.y}`);
});

test("a receipt is there to be seen, then pocketed; where there is none, none is seen", () => {
  const c = camp(), slips = c.parts.slice(c.own).map((p) => p.g).filter((p) => p.getAttribute("position").count === 50).slice(0, 4), size = (i: number) => bounds([slips[i]]).getSize(new Vector3()).length();
  c.hero.x = -8;
  c.hero.z = 1.5;
  c.made.interacts[BED].act();
  c.made.interacts[BED2].act();
  c.run(1.4);
  assert.ok(size(BED) > 0.4 && size(BED2) < 0.01);
  const b = bounds([slips[BED]]);
  assert.ok(b.min.y > 1 && b.max.x < -8.2, "in his left hand: he faces -z");
  const n = slips[BED].getAttribute("normal");
  assert.ok(n.getZ(12) > 0.8, "towards whoever is behind him");
  c.run(3);
  assert.ok(size(BED) < 0.01);
});

test("both receipts go up over the tally, once, and only both", () => {
  const c = camp(), nail = c.made.interacts[NAIL];
  c.made.interacts[BED].act();
  assert.ok(!c.made.ready && nail.label() === null);
  nail.act();
  c.made.interacts[CRATE].act();
  assert.ok(c.made.ready);
  assert.equal(nail.label(), "Nail up both receipts");
  nail.act();
  c.run(1);
  assert.match(c.said.at(-1)!, /Two paid, and they tallied one cart/);
  assert.ok(!c.made.ready && nail.label() === null);
  const up = c.parts.slice(-8).map((p) => p.g), a = bounds(up.slice(0, 4)), b = bounds(up.slice(4));
  assert.ok(!a.intersectsBox(b), "side by side");
  for (const x of [a, b]) assert.ok(x.min.y > 1.36 && x.max.y < 1.75);
});

test("not with a bandit up, one not yet known, just after a blow, or dead", () => {
  const c = camp();
  for (const [set, clear] of [[() => (c.bandits.up = true), () => (c.bandits.up = false)], [() => (c.bandits.known = false), () => (c.bandits.known = true)], [() => (c.hero.regenT = 3), () => (c.hero.regenT = 0)], [() => (c.hero.dead = true), () => (c.hero.dead = false)]]) {
    set();
    for (const i of c.made.interacts) { assert.equal(i.label(), null); i.act(); }
    clear();
  }
  assert.equal(c.said.length, 0);
});

test("put back only behind your back, exactly as it was, with the receipts somewhere else; and every place has its turn", () => {
  const c = camp(), first = c.all(), hid: number[][] = [];
  for (let round = 0; round <= SEARCH.hides.length; round++) {
    c.said.length = 0;
    for (const i of [BED, BED2, SACK, CRATE]) c.made.interacts[i].act();
    hid.push([0, 1, 2, 3].filter((i) => /receipt/.test(c.said[i])));
    c.made.interacts[NAIL].act();
    c.run(3);
    assert.notDeepEqual(c.all(), first);
    c.bandits.up = true;
    c.run(0.5);
    assert.notDeepEqual(c.all(), first, "you are still here");
    c.hero.x = SEARCH.gone + 1;
    c.run(0.1);
    assert.deepEqual(c.all(), first);
    c.hero.x = 0;
    c.bandits.up = false;
  }
  for (const h of hid) assert.equal(h.length, 2);
  for (let k = 1; k < hid.length; k++) assert.notDeepEqual(hid[k], hid[k - 1]);
  assert.equal(new Set(hid.flat()).size, 4);
  assert.deepEqual(hid.at(-1), hid[0]);
});
