// Background villagers: where they gather, what they cost, and that the baked bodies are sound.
//   node --experimental-strip-types --test src/game/play/crowd.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { COSTUMES, CROWD_BUDGET, crowdPlan, crowdSpots } from "./crowd.ts";
import { HEARTHFEN_LIFE, outfit } from "./village-life.ts";
import { CLIPS, FRAMES, ROWS, bakeCostume, type Costume } from "../engine/crowd.ts";

const stops = [
  { x: 4.6, z: -4.2, wait: 20 }, { x: 4.8, z: -6.4, wait: 6 }, { x: -6.2, z: 9.5, wait: 14 }, { x: -6.6, z: 12.2, wait: 8 },
  { x: 9.4, z: 7.4, wait: 18 }, { x: 8.3, z: 4.2, wait: 4 }, { x: 25, z: -1.5, wait: 6 }, { x: 8.5, z: 1.2, wait: 3 },
];

test("spots come from places people linger, spaced apart, within the tier's budget", () => {
  for (const tier of ["low", "medium", "high"] as const) {
    const total = CROWD_BUDGET[tier].people;
    const spots = crowdSpots(stops, total);
    assert.ok(spots.length > 0);
    assert.ok(spots.reduce((a, s) => a + s.n, 0) <= total, tier);
    for (const s of spots) assert.ok(stops.some((p) => p.x === s.x && p.z === s.z && p.wait >= 6), "a spot is a stop where someone waits");
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) >= 7);
  }
});

test("the budget falls with the tier and Low draws the fewest costumes", () => {
  assert.ok(CROWD_BUDGET.low.people < CROWD_BUDGET.medium.people && CROWD_BUDGET.medium.people < CROWD_BUDGET.high.people);
  assert.ok(CROWD_BUDGET.low.costumes <= CROWD_BUDGET.medium.costumes);
});

test("no stops, no crowd", () => assert.deepEqual(crowdSpots([], 16), []));

const base: Costume = { boots: 0x222222, cut: "tunic", height: 1.75 };

test("baked bodies are light, human-sized and animated", () => {
  for (const cut of ["tunic", "dress", "cloak"] as const) {
    const b = bakeCostume({ ...base, cut, hat: cut === "tunic" ? "straw" : undefined });
    assert.ok(b.triangles >= 500 && b.triangles <= 1000, `${cut} ${b.triangles} triangles`);
    const n = b.geometry.getAttribute("position").count;
    assert.ok(n <= 4096);
    const data = b.vat.image.data as Float32Array;
    assert.equal(data.length, n * ROWS * 4);
    assert.ok(data.every(Number.isFinite));
    // the head is about 1.75 m up (7.5 heads tall), the body about half a metre wide
    let top = 0, minX = 9, maxX = -9;
    for (let i = 0; i < n; i++) { const y = data[i * 4 + 1], x = data[i * 4]; top = Math.max(top, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    assert.ok(top > 1.65 && top < 1.85, `${cut} top ${top}`);
    assert.ok(maxX - minX > 0.4 && maxX - minX < 0.8, `${cut} width ${maxX - minX}`);
    // walking moves the legs; idle barely moves
    const diff = (r0: number, r1: number) => { let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(data[(r0 * n + i) * 4 + 2] - data[(r1 * n + i) * 4 + 2])); return d; };
    assert.ok(diff(FRAMES, FRAMES + FRAMES / 4) > 0.1, "walk swings the limbs");
    assert.ok(diff(0, FRAMES / 4) < 0.05, "idle is a breath, not a stride");
  }
});

test("work clips move the arms, planted feet stay put, and a tool folds away when it is not in use", () => {
  const b = bakeCostume(base);
  const n = b.geometry.getAttribute("position").count;
  const data = b.vat.image.data as Float32Array;
  const at = (clip: (typeof CLIPS)[number], f: number, i: number) => { const o = ((CLIPS.indexOf(clip) * FRAMES + f) * n + i) * 4; return [data[o], data[o + 1], data[o + 2]]; };
  for (const clip of ["talk", "sweep", "hoe"] as const) {
    let hand = 0, foot = 0;
    for (let i = 0; i < n; i++) for (let f = 1; f < FRAMES; f++) {
      const p = at(clip, 0, i), q = at(clip, f, i), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (at("idle", 0, i)[1] < 0.1) foot = Math.max(foot, d);
      else hand = Math.max(hand, d);
    }
    assert.ok(hand > 0.12, `${clip} moves ${hand}`);
    assert.ok(foot < 0.03, `${clip} feet slide ${foot}`);
  }
  // nothing pokes through the ground, and only the sweeper's broom reaches out past arm's length at the floor
  for (let i = 0; i < data.length; i += 4) assert.ok(data[i + 1] > -0.06, `below ground ${data[i + 1]}`);
  const reach = (clip: (typeof CLIPS)[number]) => { let r = 0; for (let i = 0; i < n; i++) { const p = at(clip, 0, i); if (p[1] < 0.2) r = Math.max(r, Math.hypot(p[0], p[2])); } return r; };
  assert.ok(reach("sweep") > 0.4 && reach("idle") < 0.35, `${reach("sweep")} ${reach("idle")}`);
});

test("colours are light enough to read: no villager is a silhouette", () => {
  // the regression this guards: converting sRGB to linear twice left every cloth under 2% grey
  const b = bakeCostume(base);
  const col = b.geometry.getAttribute("color"), part = b.geometry.getAttribute("aPart");
  let sum = 0, k = 0;
  for (let i = 0; i < col.count; i++) if (part.getX(i) > 0) { sum += col.getX(i); k++; assert.ok(col.getX(i) > 0.4, "even a fold keeps the person's own colour"); }
  assert.ok(sum / k > 0.8, `mean shade ${sum / k}`);
});

test("neighbours do not share an outfit", () => {
  for (const cut of ["tunic", "dress", "cloak"] as const) {
    const tops = new Set(Array.from({ length: 8 }, (_, i) => outfit(i, 1234, cut).top));
    assert.equal(tops.size, 8);
    for (let i = 0; i < 40; i++) assert.notEqual(outfit(i, 1234, "dress").top, outfit(i, 1234, "dress").bottom);
  }
});

test("Hearthfen's rounds: every tier fits its budget, Low sees work, talk and walking, pairs face each other", () => {
  for (const tier of ["low", "medium", "high"] as const) {
    const plan = crowdPlan(crowdSpots(stops, CROWD_BUDGET[tier].people), HEARTHFEN_LIFE, tier, "crowd-over");
    assert.ok(plan.length <= CROWD_BUDGET[tier].people);
    assert.ok(plan.every((p) => p.k < CROWD_BUDGET[tier].costumes && p.k < COSTUMES.length));
  }
  const low = HEARTHFEN_LIFE.slice(0, CROWD_BUDGET.low.people);
  const clips = new Set(low.flatMap((j) => j.stops.map((s) => s.clip)));
  for (const c of ["sweep", "hoe", "talk"] as const) assert.ok(clips.has(c), c);
  assert.ok(low.some((j) => j.gait === "carry"));
  assert.equal(new Set(HEARTHFEN_LIFE.map((j) => j.id)).size, HEARTHFEN_LIFE.length);
  const turns = HEARTHFEN_LIFE.filter((j) => j.turn !== undefined);
  for (const a of turns) {
    const b = turns.find((o) => o !== a && Math.hypot(o.stops[0].x - a.stops[0].x, o.stops[0].z - a.stops[0].z) < 2.2);
    assert.ok(b && b.turn !== a.turn, a.id + " has somebody to talk to");
    const want = Math.atan2(b!.stops[0].x - a.stops[0].x, b!.stops[0].z - a.stops[0].z), f = a.stops[0].face!;
    assert.ok(Math.cos(want - f) > 0.9, `${a.id} faces ${b!.id}: ${want.toFixed(2)}`);
  }
});

/** a round thing `r` across the middle that people are kept 0.38 m off, as the game does it */
const post = (px: number, pz: number, r: number) => (x: number, z: number) => {
  const d = Math.hypot(x - px, z - pz), min = r + 0.38;
  return d >= min ? { x, z } : { x: px + ((x - px) / (d || 1)) * min, z: pz + ((z - pz) / (d || 1)) * min };
};

test("something stood on a round at the better tiers is walked round, never scraped along", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  // the stone well Medium and High put by the north road, then the same thing square in the way
  for (const [px, pz] of [[-0.5, 8.5], [0.7, 8.5]]) {
    const solid = post(px, pz, 1);
    const c = new Crowd(new THREE.Group(), "over", [], "high", "crowd-over", () => 0.5, HEARTHFEN_LIFE);
    const far = { x: 200, z: 200 }, cam = { x: 0, z: 0 }, at = new Set<number>();
    let pushed = 0, widest = 0;
    const resolve = (x: number, z: number) => solid(x, z);
    for (let t = 0; t < 200; t += 0.05) {
      c.update(0.05, false, true, () => 0, resolve, far, cam, 10, []);
      const m = c.roll().find((q) => q.id === "north-walker")!;
      at.add(m.at);
      if (Math.hypot(m.x - px, m.z - pz) < 1.385) pushed++;
      widest = Math.max(widest, Math.abs(m.x - 0.7));
    }
    assert.equal(pushed, 0, `well at ${px}: ${pushed} steps against it`);
    assert.equal(at.size, 4, "the whole round");
    assert.ok(widest < 2.2, `no wider of it than need be: ${widest.toFixed(1)} m`);
    c.dispose();
  }
});

test("stand on a corner of the way home and they still get home", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const c = new Crowd(new THREE.Group(), "over", [], "low", "crowd-over", () => 0.5, HEARTHFEN_LIFE);
  const cam = { x: 0, z: 0 };
  // a long wall between the work and the houses beyond it
  const solid = (x: number, z: number) => (Math.abs(z - 4) < 0.6 && x > -30 && x < 6 ? { x, z: z < 4 ? 3.4 : 4.6 } : { x, z });
  let me = { x: 200, z: 200 };
  const blocked = new Set<string>();
  const targets = () => (c as unknown as { members: { job?: { id: string }; tx: number; tz: number; path: unknown[]; day: string }[] }).members;
  for (let t = 0, hour = 17; t < 400; t += 0.05, hour = Math.min(19.4, hour + 0.05 / 90)) {
    // always stood exactly where somebody means to turn next
    const w = targets().find((q) => q.day === "going" && q.path.length);
    if (w) { me = { x: w.tx, z: w.tz }; blocked.add(w.job!.id); }
    c.update(0.05, false, true, () => 0, solid, me, cam, hour, []);
  }
  assert.ok(blocked.size > 0, "stood in somebody's way");
  assert.deepEqual(c.roll().filter((q) => q.day !== "in").map((q) => q.id), [], `stood in the way of ${[...blocked]}`);
  c.dispose();
});

test("a crowd member works, turns to a player who comes close, greets once, and walks the round", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const c = new Crowd(new THREE.Group(), "over", [], "low", "crowd-over", () => 0, HEARTHFEN_LIFE);
  const cam = { x: 0, z: 0 }, free = (x: number, z: number) => ({ x, z });
  const step = (s: number, me: { x: number; z: number }) => { for (let i = 0; i < s * 20; i++) c.update(0.05, false, true, () => 0, free, me, cam); };
  const said = () => { const out: string[] = []; c.eachSpeech((id) => out.push(id)); return out; };
  step(2, { x: 60, z: 60 });
  assert.equal(c.roll().find((m) => m.id === "south-bed")!.clip, "hoe");
  assert.deepEqual(said(), []);
  const g = c.roll().find((m) => m.id === "gossip-a")!;
  step(1, { x: g.x, z: g.z - 2 });
  assert.ok(said().includes("gossip-a"));
  step(8, { x: g.x, z: g.z - 2 });
  assert.ok(!said().includes("gossip-a"), "not over and over");
  const seen = new Set<number>();
  for (let i = 0; i < 200; i++) { step(1, { x: 60, z: 60 }); seen.add(c.roll().find((m) => m.id === "road-walker")!.at); }
  assert.equal(seen.size, HEARTHFEN_LIFE.find((j) => j.id === "road-walker")!.stops.length);
  c.update(0.05, true, true, () => 0, free, cam, cam);
  assert.ok(c.roll().every((m) => !m.show), "indoors at night");
});
