import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Mesh, Object3D, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { PlayerState } from "../play/env.ts";
import { BELL, buildTollBell, type Heard } from "./bandit-bell.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const ACROSS = -8.8, RISE = 0.3; // the post over the road, and how much higher it stands
const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);
const indexed = (g: BufferGeometry) => (g.index ? g : g.clone().setIndex([...Array(g.getAttribute("position").count).keys()]));

function station(heard: Heard = "camp") {
  const parts: { key: string; g: BufferGeometry; color: unknown }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const frame = (dy: number, dz: number) => ({ at: (x: number, y: number, z: number) => new Vector3(x, y + dy, z + dz) }) as Frame;
  const put = ((_c, key, g, f, x, y, z, rx = 0, ry = 0, rz = 0, color) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(f.at(x, y, z)));
    parts.push({ key, g, color });
  }) as typeof Put;
  const hero = { x: -1, y: 0, z: 0, yaw: 0, dead: false } as unknown as PlayerState, said: string[] = [], tolls: number[] = [], rung: Vector3[] = [];
  const bell = buildTollBell(put, ctx, frame(0, 0), frame(RISE, ACROSS), { players: () => [hero], say: (s) => said.push(s), audio: { bell: (v = 0) => tolls.push(v) } }, (at) => (rung.push(at), heard));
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
  return { bell, parts, ctx, hero, said, tolls, rung, all, run(s: number, each?: () => void) { for (let i = 0; i < s * 30; i++) { bell.tend(root, 1 / 30); each?.(); } } };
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
