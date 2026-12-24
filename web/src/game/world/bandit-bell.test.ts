import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { QUEST_BY_ID } from "../data/quests.ts";
import type { PlayerState } from "../play/env.ts";
import { isActive, type QuestBook } from "../systems/quests.ts";
import { BELL, buildTollBell, type Heard } from "./bandit-bell.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const ACROSS = -8.8, RISE = 0.3; // the post over the road, and how much higher it stands
const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);
const indexed = (g: BufferGeometry) => (g.index ? g : g.clone().setIndex([...Array(g.getAttribute("position").count).keys()]));

function station(heard: Heard = "camp", questActive?: (id: string) => boolean) {
  const parts: { key: string; g: BufferGeometry; color: unknown }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const frame = (dy: number, dz: number) => ({ m: new Matrix4().setPosition(0, dy, dz), at: (x: number, y: number, z: number) => new Vector3(x, y + dy, z + dz) }) as Frame;
  const put = ((_c, key, g, f, x, y, z, rx = 0, ry = 0, rz = 0, color) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(f.at(x, y, z)));
    parts.push({ key, g, color });
  }) as typeof Put;
  const hero = { x: -1, y: 0, z: 0, yaw: 0, dead: false } as unknown as PlayerState, said: string[] = [], tolls: number[] = [], rung: Vector3[] = [], camp = { done: false, faced: [] as Vector3[], settled: 0 };
  const bell = buildTollBell(put, ctx, frame(0, 0), frame(RISE, ACROSS), { players: () => [hero], say: (s) => said.push(s), audio: { bell: (v = 0) => void tolls.push(v), clack() {} }, questActive }, {
    ring: (at) => (rung.push(at), heard), face: (at) => void camp.faced.push(at), settle: () => void camp.settled++, done: () => camp.done,
  });
  const root = new Object3D();
  for (const key of ["metal", "flat"]) {
    const g = mergeGeometries(parts.filter((p) => p.key === key).map((p) => {
      const c = indexed(p.g).clone();
      for (const a of Object.keys(c.attributes)) if (a !== "position" && a !== "normal") c.deleteAttribute(a);
      return c;
    }), false)!;
    const m = new Mesh(g);
    m.name = key;
    root.add(m);
  }
  const all = () => (root.children as Mesh[]).flatMap((m) => Array.from(m.geometry.getAttribute("position").array));
  return { camp, bell, parts, ctx, hero, said, tolls, rung, all, run(s: number, each?: () => void) { for (let i = 0; i < s * 30; i++) { bell.tend(root, 1 / 30); each?.(); } } };
}

test("the station uses only meshes the camp already draws, lights no fire, and is cheap", () => {
  const { parts, ctx } = station();
  assert.deepEqual([...new Set(parts.map((p) => p.key))].sort(), ["bark", "ember", "flat", "metal", "planksDark"]);
  assert.equal(ctx.fires.length + ctx.lamps.length + ctx.smoke.length, 0);
  assert.equal(ctx.glows.length, 1);
  const tris = parts.reduce((s, { g }) => s + (g.index?.count ?? g.getAttribute("position").count) / 3, 0);
  assert.ok(tris < 2000, `${tris} triangles`);
});

test("nothing is in the way on the road, for a man or a rider", () => {
  for (const { g } of station().parts) {
    const b = bounds(g);
    if (b.min.z < -1 && b.max.z > ACROSS + 1) assert.ok(b.min.y > 2.4, `${b.min.y}`);
  }
});

test("TOLL reads from left to right for whoever comes, on the side he comes from", () => {
  const s = station(), daubs = s.parts.filter((p) => p.color === 0xd2bd94).map((p) => bounds(p.g)), board = s.parts.filter((p) => p.key === "planksDark").map((p) => bounds(p.g));
  assert.equal(daubs.length, 10);
  for (const d of daubs) assert.ok(d.min.x < Math.min(...board.map((b) => b.min.x)) + 0.03 && d.min.z > board[0].min.z && d.max.z < board[0].max.z);
  // facing +x his right hand is +z: the T, all of it, then the O, then two Ls whose feet run to the right
  const [t, o, l] = [daubs.slice(0, 2), daubs.slice(2, 6), daubs.slice(6, 8)];
  assert.ok(Math.max(...t.map((b) => b.max.z)) < Math.min(...o.map((b) => b.min.z)) && Math.max(...o.map((b) => b.max.z)) < Math.min(...l.map((b) => b.min.z)));
  assert.ok(l[1].max.z > l[0].max.z + 0.1 && l[1].max.y < l[0].max.y - 0.1);
});

test("the bell's metal faces outward", () => {
  const g = station().parts.find((p) => p.color === 0xb08040)!.g, p = g.getAttribute("position"), i = g.index!, mid = bounds(g).getCenter(new Vector3());
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let out = 0, seen = 0;
  for (let k = 0; k < i.count; k += 3) {
    a.fromBufferAttribute(p, i.getX(k)); b.fromBufferAttribute(p, i.getX(k + 1)); c.fromBufferAttribute(p, i.getX(k + 2));
    const middle = a.clone().add(b).add(c).divideScalar(3), n = b.sub(a).cross(c.sub(a)).normalize(), away = middle.sub(mid).setY(0);
    if (away.length() < 0.15 || Math.abs(n.y) > 0.8) continue;
    seen++;
    if (n.dot(away) > 0) out++;
  }
  assert.ok(seen > 20 && out / seen > 0.6, `${out} of ${seen}`);
});

test("ring it: the camp is told, it tolls four times ever fainter, everything moves and comes to rest exactly as it hung", () => {
  const s = station();
  assert.equal(s.bell.interact.label(), null, "not before the zone is drawn");
  s.run(0.1);
  assert.equal(s.bell.interact.label(), "Ring the toll bell");
  const before = s.all();
  s.bell.interact.act();
  assert.equal(s.rung.length, 1);
  assert.match(s.said[0], /They have heard/);
  assert.equal(s.bell.interact.label(), null, "still swinging");
  s.bell.interact.act();
  assert.equal(s.rung.length, 1);
  let most = 0;
  s.run(1.5, () => { const now = s.all(); for (let i = 0; i < now.length; i++) most = Math.max(most, Math.abs(now[i] - before[i])); });
  assert.ok(most > 0.2 && most < 0.6, `${most}`);
  s.run(1.2);
  assert.ok(s.bell.interact.label(), "again");
  s.run(4);
  assert.equal(s.tolls.length, 4);
  assert.ok(s.tolls.every((v, i) => !i || v < s.tolls[i - 1]));
  assert.deepEqual(s.all(), before);
});

test("an empty camp is said to be empty, one not yet known is not; the dead ring nothing", () => {
  const empty = station("nobody"), dark = station("unsure"), s = station();
  for (const c of [empty, dark, s]) c.run(0.1);
  empty.bell.interact.act();
  dark.bell.interact.act();
  assert.match(empty.said[0], /empty camp/);
  assert.doesNotMatch(dark.said[0], /empty|heard/);
  s.hero.dead = true;
  s.bell.interact.act();
  assert.equal(s.rung.length, 0);
});

test("he who has rung goes in unpaid, or turns back, and is told which once; nobody asks for his crowns", () => {
  const go = (x: number, heard: Heard = "camp") => {
    const s = station(heard);
    s.run(0.1);
    s.bell.interact.act();
    s.run(1);
    assert.equal(s.said.length, 1, "nothing while he stands there");
    s.hero.x = x;
    s.run(1);
    s.hero.x = -x;
    s.run(1);
    return s;
  };
  const into = go(6), back = go(-6);
  assert.match(into.said[1], /go in unpaid/);
  assert.equal(into.camp.faced.length, 1);
  assert.equal(into.camp.settled, 0);
  assert.match(back.said[1], /turn back/);
  assert.equal(back.camp.settled, 1);
  assert.equal(back.camp.faced.length, 0);
  for (const s of [into, back]) assert.equal(s.said.length, 2);
  for (const s of [...into.said, ...back.said]) assert.doesNotMatch(s, /pay |crown/i);
  assert.equal(go(6, "nobody").said.length, 1);
  const slow = station();
  slow.run(0.1);
  slow.bell.interact.act();
  slow.run(BELL.wait + 1);
  slow.hero.x = 6;
  slow.run(1);
  assert.equal(slow.said.length, 1, "they have long stopped waiting");
});

test("won and counted: the line comes down to the far post, TOLL is struck out, and it is hung again only behind your back", () => {
  const s = station("nobody"), stretch = () => { const p = s.all(), out: number[] = []; for (let i = 0; i < p.length; i += 3) if (p[i + 2] < -1 && p[i + 2] > ACROSS + 1) out.push(p[i + 1]); return out; };
  s.run(0.1);
  const hung = s.all();
  assert.ok(stretch().length > 50);
  s.camp.done = true;
  assert.equal(s.bell.interact.label(), "Cut down the toll line");
  s.bell.interact.act();
  assert.equal(s.rung.length, 0);
  assert.match(s.said[0], /No toll on this road now/);
  s.run(1);
  assert.equal(stretch().length, 0, "nothing is left over the road");
  const down = s.all();
  for (let i = 1; i < down.length; i += 3) assert.ok(down[i] > -0.4 && Number.isFinite(down[i]), `${down[i]}`);
  // the strokes were a point, and now run the length of the word
  const board = [0.05, 1.45], reach = (p: number[]) => p.filter((_v, i) => i % 3 === 2 && Math.abs(p[i - 2] + 0.165) < 0.002).map((z) => z);
  const z = reach(down);
  assert.ok(z.length > 0 && Math.min(...z) < board[0] + 0.1 && Math.max(...z) > board[1] - 0.1, `${Math.min(...z)} to ${Math.max(...z)}`);
  // it can still be rung, and the fallen line does not stir
  assert.equal(s.bell.interact.label(), "Ring the toll bell");
  s.bell.interact.act();
  s.run(7);
  assert.deepEqual(s.all(), down);
  // bandits are back: not while he looks on
  s.camp.done = false;
  s.run(1);
  assert.deepEqual(s.all(), down);
  s.hero.x = -40;
  s.run(1);
  assert.deepEqual(s.all(), hung);
  assert.ok(!s.bell.cut);
});

test("Voss is named to him who has the oath to report, and to nobody else", () => {
  const oath = QUEST_BY_ID.q_oath;
  assert.ok(oath.giver === "voss" && oath.steps.some((q) => q.k === "talk" && q.npc === "voss"), "his quest, and it ends with him");
  const cut = (book?: QuestBook) => {
    const s = station("nobody", book && ((id) => isActive(book, id)));
    s.run(0.1);
    s.camp.done = true;
    s.bell.interact.act();
    assert.equal(s.said.length, 1);
    assert.match(s.said[0], /^No toll on this road now\./);
    return /Voss/.test(s.said[0]);
  };
  assert.ok(cut({ q_oath: { s: 0, b: 0, done: false } }), "still clearing the road");
  assert.ok(cut({ q_oath: { s: 1, b: 0, done: false } }), "with only the telling left");
  assert.ok(!cut({}), "never took it");
  assert.ok(!cut({ q_oath: { s: 2, b: 0, done: true } }), "told him long ago");
  assert.ok(!cut({ q_wolves: { s: 0, b: 0, done: false } }), "has other work");
  assert.ok(!cut(), "where the game does not say");
});
