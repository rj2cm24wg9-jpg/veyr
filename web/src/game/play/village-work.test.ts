// Hearthfen's work: each job is done at the thing it is done to, all day, and a visitor gets a word and not the whole morning.
//   node --experimental-strip-types --test src/game/play/village-work.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { CLIPS, CrowdBatch, FRAMES, bakeCostume, type Clip } from "../engine/crowd.ts";
import { RAIL } from "../world/hearthfen-supper.ts";
import { WAGON } from "../world/hearthfen-wagon.ts";
import { WELL } from "../world/hearthfen-well.ts";
import { Crowd } from "./crowd.ts";
import { HEARTHFEN_LIFE } from "./village-life.ts";
import { YARD } from "./yard.ts";

const free = (x: number, z: number) => ({ x, z }), cam = { x: 0, z: 0 }, far = { x: 200, z: 200 };
const job = (id: string) => HEARTHFEN_LIFE.find((j) => j.id === id)!;
const stop = (id: string, clip: Clip) => job(id).stops.find((s) => s.clip === clip)!;
const WORK: [string, Clip][] = [["gossip-a", "hammer"], ["gossip-b", "weave"], ["well-carrier", "draw"], ["well-carrier", "feed"], ["well-carrier", "stow"], ["road-walker", "stow"], ["stall-sweeper", "sweep"], ["south-bed", "hoe"]];

test("each job is done at the thing it is done to, and faces it", () => {
  for (const [id, clip, at, reach] of [["well-carrier", "draw", WELL, 2], ["well-carrier", "feed", YARD, 3.2], ["gossip-a", "hammer", RAIL, 1.4], ["road-walker", "stow", WAGON, 2.9]] as const) {
    const s = stop(id, clip), d = Math.hypot(at.x - s.x, at.z - s.z);
    assert.ok(d < reach, `${id} is ${d.toFixed(1)} m from it`);
    assert.ok(Math.sin(s.face!) * (at.x - s.x) + Math.cos(s.face!) * (at.z - s.z) > 0.3, `${id} looks at it`);
  }
});

test("a morning on Low: everyone gets round to all their work, and the two who talk do it to each other", () => {
  const crowd = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE), seen = new Set<string>();
  for (let t = 0; t < 300; t += 0.1) {
    crowd.update(0.1, false, true, () => 0, free, far, cam, 10, []);
    const roll = crowd.roll();
    for (const p of roll) seen.add(`${p.id} ${p.clip}`);
    const a = roll.find((p) => p.id === "gossip-a")!, b = roll.find((p) => p.id === "gossip-b")!;
    if (a.clip === "talk") assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 2.7, "not talking to nobody");
  }
  for (const [id, clip] of [...WORK, ["gossip-a", "talk"], ["gossip-b", "talk"]] as const) assert.ok(seen.has(`${id} ${clip}`), `${id} ${clip}`);
  crowd.dispose();
});

test("come up to them at work: a word that fits it, then they get on with it while you stand there", () => {
  for (const [id, clip] of WORK.filter(([i, c]) => stop(i, c).say)) {
    const crowd = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE), s = stop(id, clip);
    const me = { x: s.x + Math.sin(s.face!) * 1.8, z: s.z + Math.cos(s.face!) * 1.8 }, at = job(id).stops.indexOf(s);
    const now = () => crowd.roll().find((p) => p.id === id)!;
    const step = (who: { x: number; z: number }) => crowd.update(0.05, false, true, () => 0, free, who, cam, 10, []);
    for (let i = 0; i < 6000 && !(now().at === at && now().clip === clip); i++) step(far);
    const said = new Set<string>();
    let worked = 0, there = 0;
    for (let i = 0; i < 120; i++) {
      step(me);
      crowd.eachSpeech((who, _x, _y, _z, text) => { if (who === id) said.add(text); });
      // until they have finished there and moved on
      if (i > 60 && now().at === at) { there++; if (now().clip === clip) worked++; }
    }
    assert.ok([...said].some((t) => s.say!.includes(t)), `${id} ${clip}: ${[...said]}`);
    assert.ok(there > 10 && worked === there, `${id} went back to it: ${worked} of ${there}`);
    crowd.dispose();
  }
});

test("stand in the way, or on the very corner they turn at, and they go round you to their work", () => {
  const stops = job("well-carrier").stops, i = stops.findIndex((s) => s.clip === "stow"), a = stops[i - 1], b = stops[i];
  for (const me of [{ x: a.x, z: a.z }, { x: a.x + 0.3, z: a.z + 0.4 }, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }]) {
    const crowd = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE);
    let there = false;
    for (let t = 0; t < 200 && !there; t += 0.05) {
      crowd.update(0.05, false, true, () => 0, free, me, cam, 10, []);
      const m = crowd.roll().find((p) => p.id === "well-carrier")!;
      there = m.at === i && m.clip === "stow";
    }
    assert.ok(there, `player at ${me.x}, ${me.z}`);
    crowd.dispose();
  }
});

test("caught on a wall on the way to work, they find the way round it", () => {
  // a long wall across the straight way from the last house to the well, with its end well off to one side
  const inWall = (x: number, z: number) => Math.abs(z - 4) < 0.6 && x > -30 && x < 6;
  const wall = (x: number, z: number) => (inWall(x, z) ? { x, z: z < 4 ? 3.4 : 4.6 } : { x, z });
  const crowd = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE);
  const jobs = new Set<string>();
  for (let t = 0; t < 420; t += 0.1) {
    crowd.update(0.1, false, true, () => 0, wall, far, cam, 10, []);
    for (const p of crowd.roll()) if (p.id === "well-carrier") jobs.add(p.clip);
  }
  for (const clip of ["draw", "feed", "stow"] as const) assert.ok(jobs.has(clip), clip);
  crowd.dispose();
});

test("the new work moves the hands and not the feet, and stays above the ground", () => {
  for (const cut of ["tunic", "dress"] as const) {
    const b = bakeCostume({ boots: 0x222222, cut, height: 1.75 }), n = b.geometry.getAttribute("position").count, data = b.vat.image.data as Float32Array;
    const at = (clip: Clip, f: number, i: number) => { const o = ((CLIPS.indexOf(clip) * FRAMES + f) * n + i) * 4; return [data[o], data[o + 1], data[o + 2]]; };
    for (const clip of ["draw", "feed", "hammer", "weave", "stow"] as const) {
      let hand = 0, foot = 0;
      for (let i = 0; i < n; i++) for (let f = 1; f < FRAMES; f++) {
        const p = at(clip, 0, i), q = at(clip, f, i), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        assert.ok(q[1] > -0.03, `${clip} ${q[1]}`);
        if (at("idle", 0, i)[1] < 0.1) foot = Math.max(foot, d);
        else hand = Math.max(hand, d);
      }
      assert.ok(hand > 0.12 && foot < 0.03, `${cut} ${clip} hands ${hand.toFixed(2)} feet ${foot.toFixed(2)}`);
    }
  }
});

test("the frames go to the GPU in half the memory and to within two millimetres", () => {
  const costume = { boots: 0x222222, cut: "dress", height: 1.66 } as const, batch = new CrowdBatch(costume, [{ skin: 0, hair: 0, top: 0, bottom: 0 }], false);
  const full = bakeCostume(costume).vat.image.data as Float32Array, tex = (batch as unknown as { baked: { vat: THREE.DataTexture } }).baked.vat;
  const half = tex.image.data as unknown as Uint16Array;
  assert.equal(tex.type, THREE.HalfFloatType);
  assert.equal(half.byteLength * 2, full.byteLength);
  let off = 0;
  for (let i = 0; i < full.length; i++) off = Math.max(off, Math.abs(THREE.DataUtils.fromHalfFloat(half[i]) - full[i]));
  assert.ok(off < 0.002, `${off}`);
});
