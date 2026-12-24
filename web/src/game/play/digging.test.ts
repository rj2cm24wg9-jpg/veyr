import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Digging, type Body, type DigHost } from "./digging.ts";
import type { GroundChange, GroundResult } from "../../net/dig-save.ts";

const TALL = 1.85, EYE = 1.72, FRAME = 1 / 60;
type Height = (x: number, z: number) => number;
/** Open country well away from anything protected, dug by the real code; only the drawing, the sounds and the save are stood in for. */
async function miner(height: Height, { pick = 4, bag = 40, change }: { pick?: number; bag?: number; change?: (c: GroundChange) => Promise<GroundResult> } = {}) {
  const said: string[] = [], sounds: string[] = [], quiet = { burst() {} } as unknown as DigHost["dust"];
  const heard = new Proxy({}, { get: (_, name: string) => () => void sounds.push(name) }) as DigHost["audio"];
  const host = {
    root: new THREE.Group(), ground: { bounds: { minX: -112, maxX: 236, minZ: -72, maxZ: 212 }, waterAt: () => 0, lawnAt: () => ({ color: [0.3, 0.4, 0.2], splat: [1, 0, 0], normal: [0, 1, 0] }), hide() {} },
    heightAt: height, lawnMaterial: new THREE.MeshBasicMaterial(), low: true, groundAt: height, gate: () => false, nodes: [], standing: () => false, clear: (x: number, z: number) => ({ x, z }),
    count: () => bag, tall: () => TALL, dust: quiet, sparks: quiet, audio: heard, floater() {}, say: (t: string) => void said.push(t), tip() {}, struck() {}, result() {}, failed() {}, shake() {}, lens() {}, night: () => 0,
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
    if (!cell || !dig.place(p, [])) { wrong.push(`${part / 20} slope ${slope}: refused`); continue; }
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
