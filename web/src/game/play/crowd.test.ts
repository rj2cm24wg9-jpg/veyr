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
  // the clock runs on until the two who sit up after supper have set off as well, then stops short of the hour that sends everybody in
  for (let t = 0, hour = 17; t < 440; t += 0.05, hour = Math.min(20.45, hour + 0.05 / 90)) {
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

/** a house behind every front door in the village, with room to stand in front of it */
const houses = async () => {
  const { HOMES } = await import("./village-dusk.ts");
  const walls = Object.values(HOMES).map(({ door }) => { const d = Math.hypot(door.x, door.z); return { x: door.x, z: door.z, nx: door.x / d, nz: door.z / d }; });
  return (x: number, z: number) => {
    for (const w of walls) {
      const deep = (x - w.x) * w.nx + (z - w.z) * w.nz, along = (x - w.x) * w.nz - (z - w.z) * w.nx;
      if (deep > 0.15 && deep < 3 && Math.abs(along) < 3) return { x: x - w.nx * (deep - 0.15), z: z - w.nz * (deep - 0.15) };
    }
    return { x, z };
  };
};

test("dusk on every tier: they finish what they are at, stand a while by their own door, and go in through it one at a time", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { EVENINGS, HOMES } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const solid = await houses(), far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  for (const tier of ["low", "medium", "high"] as const) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE);
    const home = new Map<string, number>(), stood = new Map<string, number>(), last = new Map<string, { x: number; z: number }>(), stretched = new Set<string>(), was = new Map<string, string>();
    for (let t = 0, hour = 17.6; hour < 20.95; t += 0.05, hour += 0.05 / 90) {
      const before = new Map(c.roll().map((p) => [p.id, p]));
      c.update(0.05, false, true, () => 0, solid, far, cam, hour, []);
      for (const p of c.roll()) {
        const door = HOMES[EVENINGS[p.id]?.home]?.door;
        if (!door) continue;
        if (was.get(p.id) === "out" && p.day === "going") { const b = before.get(p.id)!; if (["sweep", "hoe", "draw", "feed", "hammer", "weave", "stow"].includes(b.clip)) { assert.equal(p.clip, "wake", `${p.id} drops ${b.clip} and goes`); stretched.add(p.id); } }
        const b = before.get(p.id)!;
        if (p.day === "going" && Math.hypot(p.x - b.x, p.z - b.z) < 1e-3 && Math.hypot(p.x - door.x, p.z - door.z) < 3) stood.set(p.id, (stood.get(p.id) ?? 0) + 0.05);
        if (p.day === "going") last.set(p.id, { x: p.x, z: p.z });
        if (was.get(p.id) === "going" && p.day === "in") home.set(p.id, t);
        was.set(p.id, p.day);
      }
    }
    assert.ok(stretched.size > 0, `${tier}: ${stretched.size} were at work when the day ended`);
    for (const [id, at] of last) {
      const { door } = HOMES[EVENINGS[id].home], d = Math.hypot(door.x, door.z);
      assert.ok(home.has(id), `${tier}: ${id} is in by night`);
      assert.ok(((at.x - door.x) * door.x + (at.z - door.z) * door.z) / d > 0.6, `${tier}: ${id} is through the door before they are gone`);
      assert.ok(stood.get(id)! > 12, `${tier}: ${id} stood ${stood.get(id)?.toFixed(0)} s by the door`);
      for (const [o, t] of home) if (o < id && EVENINGS[o].home === EVENINGS[id].home) assert.ok(Math.abs(t - home.get(id)!) > 2, `${tier}: ${o} and ${id} in one doorway`);
    }
    c.dispose();
  }
});

test("come up to somebody by their door: a word, and good night as they go in, wherever you stand", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { HOMES } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const solid = await houses(), cam = { x: 0, z: 0 }, door = HOMES.east.door, d = Math.hypot(door.x, door.z);
  // a few steps off, right on the doorstep, and in the very place they mean to stand
  for (const [out, side] of [[2.4, 0], [0.2, 0], [0.2, 1.1]]) {
    const me = { x: door.x - (door.x / d) * out - (door.z / d) * side, z: door.z - (door.z / d) * out + (door.x / d) * side };
    const c = new Crowd(new THREE.Group(), "over", [], "low", "crowd-over", () => 0, HEARTHFEN_LIFE), said: string[] = [];
    let faced = 0;
    for (let hour = 18.9; hour < 20.95; hour += 0.05 / 90) {
      c.update(0.05, false, true, () => 0, solid, me, cam, hour, []);
      c.eachSpeech((id, _x, _y, _z, text) => { if (id === "road-walker" && said.at(-1) !== text) said.push(text); });
      const m = (c as unknown as { members: { job?: { id: string }; day: string; hail: number; p: { x: number; z: number; yaw: number } }[] }).members.find((q) => q.job?.id === "road-walker")!;
      if (m.day === "going" && m.hail > 0) faced = Math.max(faced, Math.cos(m.p.yaw - Math.atan2(me.x - m.p.x, me.z - m.p.z)));
    }
    assert.ok(said.length >= 2, `at ${out}, ${side}: ${said}`);
    assert.match(said.at(-1)!, /night|well/i, `at ${out}, ${side}: ${said}`);
    assert.ok(faced > 0.95, "they turn to you to say it");
    assert.equal(c.roll().find((q) => q.id === "road-walker")!.day, "in", `at ${out}, ${side}`);
    c.dispose();
  }
});

test("stand on somebody's way to their door: they come round you and still wait by the house, not where they met you", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { EVENINGS, HOMES } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const solid = await houses(), cam = { x: 0, z: 0 };
  let met = 0;
  for (const [home, { door }] of Object.entries(HOMES)) for (const out of [2.5, 4, 5.5]) for (const side of [-1.5, 0, 1.5]) {
    const d = Math.hypot(door.x, door.z), me = { x: door.x - (door.x / d) * out - (door.z / d) * side, z: door.z - (door.z / d) * out + (door.x / d) * side };
    const c = new Crowd(new THREE.Group(), "over", [], "medium", "crowd-over", () => 0, HEARTHFEN_LIFE), rest = new Map<string, number>(), at = new Map<string, { x: number; z: number }>();
    for (let hour = 18.1; hour < 20.95; hour += 0.1 / 90) {
      c.update(0.1, false, true, () => 0, solid, me, cam, hour, []);
      for (const p of c.roll()) {
        if (EVENINGS[p.id].home !== home || p.day !== "going") continue;
        if (Math.hypot(p.x - me.x, p.z - me.z) < 1) met++;
        const b = at.get(p.id);
        // five seconds and more in one place is where they have settled
        rest.set(p.id, b && Math.hypot(p.x - b.x, p.z - b.z) < 1e-3 ? rest.get(p.id)! + 0.1 : 0);
        if (rest.get(p.id)! > 5) assert.ok(Math.hypot(p.x - door.x, p.z - door.z) < 3.2, `${p.id} settled ${Math.hypot(p.x - door.x, p.z - door.z).toFixed(1)} m from the door, you at ${out}, ${side}`);
        at.set(p.id, { x: p.x, z: p.z });
      }
    }
    assert.ok(c.roll().every((p) => p.day === "in"), `${home} ${out} ${side}`);
    c.dispose();
  }
  assert.ok(met > 50, "nobody came past you");
});

test("dawn on every tier: out through the door, a stretch on their own side of the step, and then to work", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { EVENINGS, HOMES } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const solid = await houses(), far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  for (const tier of ["low", "medium", "high"] as const) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE);
    const first = new Map<string, number>(), stretch = new Map<string, number>(), stood = new Map<string, number>(), was = new Map<string, { x: number; z: number }>(), set = new Map<string, number>();
    let t = 0;
    for (let hour = 5.8; hour < 7.9; hour += 0.05 / 90, t += 0.05) {
      c.update(0.05, false, true, () => 0, solid, far, cam, hour, []);
      for (const p of c.roll()) {
        const door = HOMES[EVENINGS[p.id]?.home]?.door;
        if (!door) continue;
        const d = Math.hypot(door.x, door.z), deep = ((p.x - door.x) * door.x + (p.z - door.z) * door.z) / d, b = was.get(p.id);
        if (p.day === "up" && !first.has(p.id)) { first.set(p.id, deep); assert.ok(p.show); }
        if (p.day === "up" && p.clip === "wake") {
          stretch.set(p.id, (stretch.get(p.id) ?? 0) + 0.05);
          assert.ok(deep <= 0.151, `${tier}: ${p.id} stretches outside the wall`);
          assert.ok(Math.hypot(p.x - door.x, p.z - door.z) > 0.7, `${tier}: ${p.id} is not in the doorway`);
        }
        if (p.day === "up" && b && Math.hypot(p.x - b.x, p.z - b.z) < 1e-3) stood.set(p.id, (stood.get(p.id) ?? 0) + 0.05);
        if (p.day === "out" && first.has(p.id) && !set.has(p.id)) set.set(p.id, t);
        was.set(p.id, { x: p.x, z: p.z });
      }
    }
    for (const j of HEARTHFEN_LIFE.slice(0, first.size)) {
      assert.ok(first.get(j.id)! > 0.6, `${tier}: ${j.id} comes from inside`);
      assert.ok(stretch.get(j.id)! > 2, `${tier}: ${j.id} stretches`);
      if (!EVENINGS[j.id].lamps) assert.ok(stood.get(j.id)! > 6, `${tier}: ${j.id} looks the morning over`);
      assert.ok(set.has(j.id), `${tier}: ${j.id} goes to work`);
    }
    assert.ok(first.size >= 6);
    assert.ok(c.roll().every((p) => p.show && p.day !== "in"));
    c.dispose();
  }
});

test("by somebody's door of a morning: the stretch, then good morning to you, then a word as they go, wherever you stand", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { HOMES, MORNING_LINES } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const solid = await houses(), cam = { x: 0, z: 0 }, door = HOMES.east.door, d = Math.hypot(door.x, door.z);
  for (const [out, side] of [[2.4, 0], [0.2, 0], [0.2, 1.1], [1.5, 1.2]]) {
    const me = { x: door.x - (door.x / d) * out - (door.z / d) * side, z: door.z - (door.z / d) * out + (door.x / d) * side };
    const c = new Crowd(new THREE.Group(), "over", [], "low", "crowd-over", () => 0, HEARTHFEN_LIFE), said: string[] = [], where = `at ${out}, ${side}`;
    let faced = 0;
    for (let hour = 5.8; hour < 7.6; hour += 0.05 / 90) {
      c.update(0.05, false, true, () => 0, solid, me, cam, hour, []);
      const p = c.roll().find((q) => q.id === "road-walker")!;
      c.eachSpeech((id, _x, _y, _z, text) => {
        if (id !== "road-walker" || said.at(-1) === text) return;
        assert.notEqual(p.clip, "wake", `${where}: not in the middle of a stretch`);
        said.push(text);
      });
      const m = (c as unknown as { members: { job?: { id: string }; hail: number; p: { x: number; z: number; yaw: number } }[] }).members.find((q) => q.job?.id === "road-walker")!;
      if (m.hail > 0) faced = Math.max(faced, Math.cos(m.p.yaw - Math.atan2(me.x - m.p.x, me.z - m.p.z)));
    }
    assert.ok(MORNING_LINES.includes(said[0]), `${where}: ${said}`);
    assert.match(said[1] ?? "", /Work|start|off|Right/, `${where}: ${said}`);
    assert.ok(faced > 0.95, `${where}: they turn to you to say it`);
    const p = c.roll().find((q) => q.id === "road-walker")!;
    assert.ok(p.day === "out" && Math.hypot(p.x - door.x, p.z - door.z) > 4, `${where}: and away to work`);
    c.dispose();
  }
});

test("a working day on every tier: they break off for a word with a neighbour, or a stretch, and then get on with it", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const work = ["sweep", "hoe", "draw", "feed", "hammer", "stow"], far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  type M = { job?: { id: string; stops: { x: number; z: number; clip?: string }[] }; beat: number; to: object; yawn: number; at: number; path: unknown[]; p: { x: number; z: number; yaw: number; clip: string } };
  for (const tier of ["low", "medium", "high"] as const) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE);
    const members = (c as unknown as { members: M[] }).members, was = new Map<string, M["p"] & { at: number; paused: boolean; from: string }>();
    const stretched = new Set<string>(), resumed = new Set<string>(), said = new Set<string>();
    let faced = 0, hours = 0, paused = 0;
    for (let i = 0; i < 6000; i++) {
      c.update(0.05, false, true, () => 0, (x, z) => ({ x, z }), far, cam, 10.5, []);
      c.eachSpeech((_id, _x, _y, _z, text) => said.add(text));
      for (const m of members) {
        const id = m.job?.id;
        if (!id) continue;
        const b = was.get(id), stop = m.job!.stops[m.at], on = m.beat > 0 && Math.hypot(m.p.x - stop.x, m.p.z - stop.z) < 0.09 /* at the work, not met on the way to it */ && ["talk", "idle"].includes(m.p.clip) && work.includes(m.job!.stops[m.at].clip ?? ""), up = m.p.clip === "wake", now = (on || up) && !m.path.length;
        if (now) paused++;
        hours++;
        if (up) stretched.add(id);
        if (on) {
          const o = members.find((q) => q.p === m.to)!;
          assert.ok(Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z) < 8, "a neighbour, not somebody across the village");
          if (m.beat < 1 && Math.cos(m.p.yaw - Math.atan2(o.p.x - m.p.x, o.p.z - m.p.z)) > 0.99) faced++;
        }
        if (now && b?.paused) assert.ok(Math.hypot(m.p.x - b.x, m.p.z - b.z) < 0.02, `${id} stands still for it`);
        if (b?.paused && !now && m.at === b.at) { assert.equal(m.p.clip, m.job!.stops[m.at].clip, `${id} takes the same work up again`); resumed.add(id); }
        was.set(id, { ...m.p, at: m.at, paused: now, from: "" });
      }
    }
    assert.ok(stretched.size >= 2, `${tier}: ${[...stretched]} stretch`);
    assert.ok(resumed.size >= 4, `${tier}: ${[...resumed]} go back to it`);
    assert.ok(faced > 0, `${tier}: neighbours face each other`);
    assert.ok(["How goes it?", "Warm work, this.", "All well?", "Nearly done?"].some((l) => said.has(l)), `${tier}: somebody calls across`);
    assert.ok(["Getting there.", "Can't complain.", "Slow but sure.", "Ask me at supper."].some((l) => said.has(l)), `${tier}: and is answered`);
    assert.ok(paused / hours < 0.2, `${tier}: mostly they work (${(paused / hours).toFixed(2)} paused)`);
    c.dispose();
  }
});

test("two who meet on their rounds stop, turn to each other, swap a word, and both walk on", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const MEET = ["Busy day?", "Off again?", "How are you keeping?"], far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  type M = { job?: { id: string }; beat: number; to: object; at: number; said: string; hail: number; day: string; p: { x: number; z: number; yaw: number; clip: string } };
  for (const tier of ["low", "medium", "high"] as const) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE);
    const members = (c as unknown as { members: M[] }).members, last = new Map<M, number>();
    let met = 0, faced = 0;
    const open: { m: M; o: M; t: number; x: number; z: number; done: boolean }[] = [];
    for (let i = 0; i < 9000; i++) {
      const t = i * 0.05;
      c.update(0.05, false, true, () => 0, (x, z) => ({ x, z }), far, cam, 10.5, []);
      for (const m of members) if (m.job && m.hail > 3.39 && MEET.includes(m.said)) {
        const o = members.find((q) => q.p === m.to)!;
        met++;
        assert.ok(t - (last.get(m) ?? -99) > 44, `${tier}: ${m.job.id} does not stop for everybody`);
        last.set(m, t);
        open.push({ m, o, t, x: m.p.x, z: m.p.z, done: false });
      }
      for (const e of open) {
        if (e.done) continue;
        if (t - e.t > 3 && t - e.t < 3.06) {
          const d = Math.hypot(e.o.p.x - e.m.p.x, e.o.p.z - e.m.p.z), eye = (a: M, b: M) => Math.cos(a.p.yaw - Math.atan2(b.p.x - a.p.x, b.p.z - a.p.z));
          assert.ok(d < 2.3 && Math.hypot(e.m.p.x - e.x, e.m.p.z - e.z) < 0.1, "stood where they met");
          assert.ok(!["walk", "carry"].includes(e.m.p.clip));
          if (eye(e.m, e.o) > 0.95) faced++;
        }
        if (t - e.t > 12) { e.done = true; assert.ok(Math.hypot(e.m.p.x - e.x, e.m.p.z - e.z) > 0.3, `${tier}: ${e.m.job!.id} went on their way`); }
      }
    }
    assert.ok(met >= 2 && faced >= 2, `${tier}: ${met} met, ${faced} face to face`);
    c.dispose();
  }
});

test("the whole of midday on every tier: work put down with a stretch and a word, the meal, a word as they get up, and work again", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const DOWN = ["That's midday.", "That'll keep.", "Time to eat, I'd say."], BACK = ["Back to it, then.", "That was good broth.", "No rest for some."];
  const work = ["sweep", "hoe", "draw", "feed", "hammer", "weave", "stow"], far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  for (const tier of ["low", "medium", "high"] as const) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE);
    const was = new Map<string, { clip: string; day: string }>(), down = new Set<string>(), up = new Set<string>(), again = new Set<string>(), stopped = new Set<string>();
    for (let hour = 11.6; hour < 14.6; hour += 0.05 / 90) {
      c.update(0.05, false, true, () => 0, (x, z) => ({ x, z }), far, cam, hour, []);
      c.eachSpeech((id, _x, _y, _z, text) => { if (DOWN.includes(text)) down.add(id); if (BACK.includes(text)) up.add(id); });
      for (const p of c.roll()) {
        const b = was.get(p.id);
        if (b?.day === "out" && p.day === "noon" && work.includes(b.clip)) { stopped.add(p.id); assert.equal(p.clip, "wake", `${tier}: ${p.id} drops ${b.clip} and goes`); }
        if (up.has(p.id) && p.day === "out" && work.includes(p.clip)) again.add(p.id);
        was.set(p.id, { clip: p.clip, day: p.day });
      }
    }
    const all = c.roll(), hands = HEARTHFEN_LIFE.filter((j) => j.stops.some((s) => work.includes(s.clip ?? "")) && all.some((p) => p.id === j.id));
    assert.ok(stopped.size > 0 && [...stopped].every((id) => down.has(id)), `${tier}: ${[...stopped]} say so as they stop`);
    assert.equal(up.size, all.length, `${tier}: everybody has a word as they get up`);
    for (const j of hands) assert.ok(again.has(j.id), `${tier}: ${j.id} is back at work`);
    c.dispose();
  }
});

test("the end of the day on every tier: a word as work goes down, somebody answers, words on the way home, and all in by night", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const PART = ["That's me done.", "Enough for one day.", "Lamps are coming on. Home.", "Leave it for the morning."], TILL = ["Till morning, then.", "Good night to you.", "Mind how you go.", "Sleep well."];
  const work = ["sweep", "hoe", "draw", "feed", "hammer", "weave", "stow"], solid = await houses(), far = { x: 200, z: 200 }, cam = { x: 0, z: 0 };
  type M = { job?: { id: string }; day: string; beat: number; yawn: number; hail: number; said: string; to: object; lamp: object | null; p: { x: number; z: number; yaw: number; clip: string } };
  for (const tier of ["low", "medium", "high"] as const) {
    let parted = 0, answered = 0, onTheWay = 0, faced = 0;
    // a few evenings: who is near whom as the day ends is not the same every time
    for (const seed of ["crowd-over", "a", "b", "c"]) {
      const c = new Crowd(new THREE.Group(), "over", [], tier, seed, () => 0, HEARTHFEN_LIFE), members = (c as unknown as { members: M[] }).members, was = new Map<M, string>();
      for (let hour = 17.3; hour < 20.95; hour += 0.05 / 90) {
        const before = new Map(members.map((m) => [m, m.day]));
        c.update(0.05, false, true, () => 0, solid, far, cam, hour, []);
        for (const m of members) {
          if (!m.job) continue;
          if (before.get(m) === "out" && m.day === "going" && work.includes(was.get(m) ?? "")) { assert.ok(PART.includes(m.said) && m.hail > 3, `${tier}: ${m.job.id} says so`); parted++; }
          else if (m.hail > 3.39 && PART.includes(m.said) && m.day === "going") onTheWay++;
          if (m.hail > 3.39 && TILL.includes(m.said)) answered++;
          if (m.day === "going" && m.beat > 0 && m.beat < 0.5 && m.yawn <= 0 && !m.lamp) { const o = members.find((q) => q.p === m.to)!; if (Math.cos(m.p.yaw - Math.atan2(o.p.x - m.p.x, o.p.z - m.p.z)) > 0.95) faced++; }
          was.set(m, m.p.clip);
        }
      }
      assert.ok(c.roll().every((p) => p.id === "group" || p.day === "in"), `${tier}: all in by night`);
      c.dispose();
    }
    assert.ok(parted >= 4 && answered >= 2 && onTheWay >= 1 && faced >= 1, `${tier}: parted ${parted}, answered ${answered}, met on the way ${onTheWay}, faced ${faced}`);
  }
});

test("nobody finishes for the day beside a free neighbour and tells it to thin air: it is said to them, and answered, wherever the player stands", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const PART = ["That's me done.", "Enough for one day.", "Lamps are coming on. Home.", "Leave it for the morning."], TILL = ["Till morning, then.", "Good night to you.", "Mind how you go.", "Sleep well."];
  type M = { job?: { id: string }; day: string; beat: number; yawn: number; hail: number; said: string; to: object; p: { x: number; z: number; clip: string } };
  const { lanternRound } = await import("./village-dusk.ts");
  // the village's lanterns, lit when they are due: most of those on Low have one to see to on the way home
  const LAMPS = [[3.5, -18], [-1.8, -8], [3.4, 1.5], [-1.6, 13], [3.6, 22], [8, 3.5], [22, 3.2], [-6, -2]].map(([x, z]) => ({ x, z })), due = new Map(lanternRound(LAMPS).map((l) => [l.lamp as object, l.due]));
  const solid = await houses(), cam = { x: 0, z: 0 };
  let beside = 0, answered = 0;
  for (const player of [{ x: 200, z: 200 }, { x: 1.6, z: -14.2 }]) for (const tier of ["low", "medium"] as const) for (const seed of ["crowd-over", "a", "b", "c"]) for (const from of [17.3, 17.9]) {
    const c = new Crowd(new THREE.Group(), "over", [], tier, seed, () => 0, HEARTHFEN_LIFE), members = (c as unknown as { members: M[] }).members.filter((m) => m.job);
    const live = [...LAMPS], attended = new Set<object>();
    const owed = new Map<M, { t: number; by: M; x: number; z: number }>(), day = new Map<M, string>(), beat = new Map<M, number>();
    for (let hour = from, t = 0; hour < 20.5; hour += 0.05 / 90, t += 0.05) {
      c.update(0.05, false, true, () => 0, solid, player, cam, hour, live);
      live.splice(0, live.length, ...LAMPS.filter((l) => hour > due.get(l)!));
      for (const l of LAMPS) if (Math.abs(hour - due.get(l)!) < 0.2 / 90 && members.some((m) => m.p.clip === "light" && Math.hypot(m.p.x - l.x, m.p.z - l.z) < 1.2)) attended.add(l);
      for (const m of members) {
        const spoke = m.hail > 3.34 && PART.includes(m.said);
        if (spoke && day.get(m) === "out" && m.day === "going" && members.some((o) => o !== m && ["out", "going"].includes(o.day) && Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z) < 2.5 && o.yawn <= 0 && o.p.clip !== "light" && (o.beat <= 0 || o.to === m.p) /* not in the middle of a word with somebody else */)) {
          beside++;
          assert.ok(members.every((o) => o.p !== m.to || Math.hypot(o.p.x - m.p.x, o.p.z - m.p.z) > 0.6), `${tier} ${seed}: ${m.job!.id} is stood in whoever they say it to`);
          assert.ok(m.beat > 4.9, `${tier} ${seed}: ${m.job!.id} says it to nobody, player at ${player.x}`);
        }
        if (spoke && m.beat > 4.9 && (beat.get(m) ?? 0) <= 0) owed.set(members.find((o) => o.p === m.to)!, { t, by: m, x: m.p.x, z: m.p.z });
        const word = owed.get(m);
        if (word && m.hail > 3.3 && TILL.includes(m.said)) {
          assert.ok(Math.hypot(word.by.p.x - word.x, word.by.p.z - word.z) < 0.3, `${tier} ${seed}: ${word.by.job!.id} has walked off before ${m.job!.id} can answer`);
          owed.delete(m);
          answered++;
        }
      }
      for (const m of members) { day.set(m, m.day); beat.set(m, m.beat); }
      for (const [m, word] of owed) assert.ok(t - word.t < 2.5, `${tier} ${seed}: ${m.job!.id} never answers`);
    }
    assert.ok(attended.size >= 5, `${tier} ${seed}: a word on the way makes nobody late for a lantern, ${attended.size} of ${LAMPS.length} attended`);
    c.dispose();
  }
  assert.ok(beside >= 8 && answered >= beside, `beside a neighbour ${beside}, answered ${answered}`);
});

test("the start of the day on every tier: a word as they set off, one good morning to a neighbour, each answered, and no lantern missed", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { lanternRound } = await import("./village-dusk.ts");
  const THREE = await import("three");
  const OFF = ["Well. Work won't do itself.", "Best make a start.", "I'll be off, then. Mind how you go.", "Right. To it."], GO = ["Mind how you go.", "I'm not far behind you.", "See you at midday.", "Go easy."];
  const GREET = ["Morning, neighbour.", "You're up early.", "Fair morning for it."], BACK = ["Morning to you.", "Same as ever.", "It'll do.", "Morning. Sleep all right?"];
  const LAMPS = [[3.5, -18], [-1.8, -8], [3.4, 1.5], [-1.6, 13], [3.6, 22], [8, 3.5], [22, 3.2], [-6, -2]].map(([x, z]) => ({ x, z })), out = new Map(lanternRound(LAMPS).map((l) => [l.lamp as object, l.out]));
  type M = { job?: { id: string }; day: string; beat: number; hail: number; said: string; to: object | null; porch: { here: boolean } | null; p: { x: number; z: number; clip: string } };
  const solid = await houses(), cam = { x: 0, z: 0 };
  for (const tier of ["low", "medium", "high"] as const) {
    let off = 0, greeted = 0, answered = 0;
    for (const player of [{ x: 200, z: 200 }, { x: -12.4, z: -2.6 }]) for (const seed of ["crowd-over", "a", "b"]) {
      const c = new Crowd(new THREE.Group(), "over", [], tier, seed, () => 0, HEARTHFEN_LIFE), members = (c as unknown as { members: M[] }).members.filter((m) => m.job);
      const live = [...LAMPS], attended = new Set<object>(), beat = new Map<M, number>(), greets = new Map<M, number>(), at = `${tier} ${seed}, you at ${player.x}`;
      const owed = new Map<M, { t: number; by: M; back: string[]; x: number; z: number }>();
      for (let hour = 5, t = 0; hour < 9; hour += 0.05 / 90, t += 0.05) {
        c.update(0.05, false, true, () => 0, solid, player, cam, hour, live);
        live.splice(0, live.length, ...LAMPS.filter((l) => hour < out.get(l)!));
        for (const l of LAMPS) if (Math.abs(hour - out.get(l)!) < 0.2 / 90 && members.some((m) => m.p.clip === "light" && Math.hypot(m.p.x - l.x, m.p.z - l.z) < 1.2)) attended.add(l);
        for (const m of members) {
          if (m.beat > 4.9 && (beat.get(m) ?? 0) <= 0 && m.hail > 3.3 && (OFF.includes(m.said) || GREET.includes(m.said))) {
            const mate = members.find((o) => o.p === m.to)!, hello = GREET.includes(m.said);
            assert.ok(Math.hypot(mate.p.x - m.p.x, mate.p.z - m.p.z) > 0.6, `${at}: ${m.job!.id} is stood in ${mate.job!.id}`);
            owed.set(mate, { t, by: m, back: hello ? BACK : GO, x: m.p.x, z: m.p.z });
            if (hello) for (const o of [m, mate]) greets.set(o, (greets.get(o) ?? 0) + 1);
            hello ? greeted++ : off++;
          }
          const word = owed.get(m);
          if (word && m.hail > 3.3 && word.back.includes(m.said)) {
            assert.ok(Math.hypot(word.by.p.x - word.x, word.by.p.z - word.z) < 0.3, `${at}: ${word.by.job!.id} walks off before the answer`);
            owed.delete(m);
            answered++;
          }
        }
        for (const m of members) beat.set(m, m.beat);
        for (const [m, word] of owed) assert.ok(t - word.t < 2.5, `${at}: ${m.job!.id} never answers "${word.by.said}"`);
      }
      for (const [m, n] of greets) assert.equal(n, 1, `${at}: ${m.job!.id} says good morning to the neighbours once`);
      assert.ok(attended.size >= 5, `${at}: ${attended.size} of ${LAMPS.length} lanterns put out by hand`);
      assert.ok(members.every((m) => m.day === "out"), `${at}: everybody is at work`);
      c.dispose();
    }
    assert.ok(off >= 6 && greeted >= 6, `${tier}: ${off} words as they set off and ${greeted} good mornings in six mornings`);
    assert.equal(answered, off + greeted, tier);
  }
});

test("by the west door, morning and evening, nobody waits in the place the miner's wife has", async () => {
  const { Crowd } = await import("./crowd.ts");
  const { WIFE } = await import("../data/second-bell.ts");
  const THREE = await import("three");
  type M = { job?: { id: string }; day: string; porch: { here: boolean; left: number | null } | null; p: { x: number; z: number } };
  // the door itself is 0.84 m from her: they may brush past on the way in, not through her
  let waited = 0;
  for (const seed of ["crowd-over", "a"]) for (const [from, to] of [[5, 8], [18, 20.95]]) {
    const c = new Crowd(new THREE.Group(), "over", [], "medium", seed, () => 0, HEARTHFEN_LIFE);
    for (let hour = from; hour < to; hour += 0.1 / 90) {
      c.update(0.1, false, true, () => 0, (x, z) => ({ x, z }), { x: 200, z: 200 }, { x: 0, z: 0 }, hour, []);
      for (const m of (c as unknown as { members: M[] }).members) if (m.porch?.here) {
        waited++;
        assert.ok(Math.hypot(m.p.x - WIFE.x, m.p.z - WIFE.z) > (m.porch.left === null ? 0.6 : 0.9), `${seed} ${hour.toFixed(2)}: ${m.job!.id} is ${m.porch.left === null ? "going in through" : "stood in"} her, ${Math.hypot(m.p.x - WIFE.x, m.p.z - WIFE.z).toFixed(2)} m`);
      }
    }
    c.dispose();
  }
  assert.ok(waited > 100);
});

/** the houses, and the long table, its posts, the rail and the stalls beside it as the village builds them */
async function street() {
  const { Colliders } = await import("../world/collide.ts");
  const { buildMarket } = await import("../world/hearthfen-market.ts");
  const { buildSupper } = await import("../world/hearthfen-supper.ts");
  const col = new Colliders(), ctx = { batch: { add() {} }, M: {}, col, h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  buildSupper(ctx as never);
  buildMarket(ctx as never);
  const walls = await houses();
  return (x: number, z: number) => { const a = walls(x, z); return col.resolve(a.x, a.z, 0.38); };
}
type Sitter = { job?: { id: string }; day: string; sat: boolean; hail: number; said: string; p: { x: number; z: number; clip: string; show: boolean } };
/** a village on a given evening of the six, and how to let it live until an hour with somebody stood at `me` */
async function evening(n: number, tier: "low" | "medium" | "high", hour: number) {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const c = new Crowd(new THREE.Group(), "over", [], tier, "crowd-over", () => 0, HEARTHFEN_LIFE), solid = await street();
  (c as unknown as { evening: () => number }).evening = () => n;
  const members = (c as unknown as { members: Sitter[] }).members, heard: { id: string; said: string; hour: number }[] = [], was = new Map<Sitter, number>();
  const until = (to: number, me: { x: number; z: number } | (() => { x: number; z: number }), each?: () => void, cam = { x: 0, z: 0 }) => {
    for (; hour < to; hour += 0.05 / 90) {
      c.update(0.05, hour >= 21, true, () => 0, solid, typeof me === "function" ? me() : me, cam, hour, []);
      for (const m of members) {
        if (m.job && m.day === "late" && m.hail > (was.get(m) ?? 0)) heard.push({ id: m.job.id, said: m.said, hour });
        was.set(m, Math.max(0, m.hail));
      }
      each?.();
    }
  };
  return { c, members, heard, until, sitting: () => members.filter((m) => m.day === "late").map((m) => m.job!.id) };
}
const AWAY = { x: 200, z: 200 };

test("after supper on every tier: two of them sit up at the long table and talk turn about, a different two each evening, and are home by night", async () => {
  const { SITTERS } = await import("./crowd.ts");
  const { PLACES } = await import("./village-noon.ts");
  const seats = [PLACES["stall-sweeper"], PLACES["well-carrier"]], turns = new Map<string, number>();
  for (let n = 0; n < SITTERS.length; n++) {
    // the evening count goes up by one or by two from one evening to the next
    for (const k of [1, 2]) assert.notDeepEqual([...SITTERS[n]].sort(), [...SITTERS[(n + k) % SITTERS.length]].sort());
    for (const tier of ["low", "medium", "high"] as const) {
      const v = await evening(n, tier, 17.6);
      v.until(19.75, AWAY);
      v.until(20.15, AWAY, () => {
        assert.deepEqual(v.sitting().sort(), [...SITTERS[n]].sort(), `${tier} evening ${n}`);
        for (const m of v.members) if (m.day === "late") assert.ok(m.sat && ["sit", "eat"].includes(m.p.clip) && seats.some((s) => Math.hypot(s.x - m.p.x, s.z - m.p.z) < 0.1), `${tier} evening ${n}: ${m.job!.id} is in their seat`);
        assert.ok(v.members.filter((m) => m.day === "late" && m.hail > 0).length < 2, "one speaks at a time");
      });
      assert.ok(v.members.filter((m) => m.job && m.day !== "late").every((m) => m.day === "in"), `${tier} evening ${n}: the rest have turned in`);
      const talk = v.heard.filter((h) => h.hour > 19.75);
      assert.ok(talk.length >= 5, `${tier} evening ${n}: ${talk.length} things said`);
      for (const id of SITTERS[n]) assert.ok(talk.some((h) => h.id === id), `${id} has their say`);
      v.until(20.95, AWAY);
      assert.ok(v.members.every((m) => !m.job || m.day === "in"), `${tier} evening ${n}: all in by night`);
      if (tier === "low") for (const id of SITTERS[n]) turns.set(id, (turns.get(id) ?? 0) + 1);
      v.c.dispose();
    }
  }
  assert.deepEqual([...turns.values()], [2, 2, 2, 2, 2, 2], "everybody has their turn");
});

test("stop by the two at the table: walk past and nothing, stay and one tells you about tomorrow, then the other, once each, and good night to you", async () => {
  const { SITTERS, TOMORROW, UP } = await import("./crowd.ts");
  for (let n = 0; n < SITTERS.length; n++) {
    const v = await evening(n, "low", 17.6), told = () => v.heard.filter((h) => TOMORROW[h.id].includes(h.said));
    v.until(19.6, AWAY);
    const [a, b] = v.members.filter((m) => m.day === "late"), me = { x: a.p.x + (a.p.x - b.p.x), z: a.p.z + (a.p.z - b.p.z) };
    v.until(19.6 + 1.5 / 90, me);
    v.until(19.63, AWAY);
    assert.equal(told().length, 0, `evening ${n}: nobody calls after somebody walking by`);
    v.until(19.63 + 8 / 90, me);
    assert.deepEqual(told().map((h) => h.id), [a.job!.id], `evening ${n}: the nearer one has a word`);
    v.until(UP - 0.01, me);
    assert.deepEqual(told().map((h) => h.id), [a.job!.id, b.job!.id], `evening ${n}: then the other, and no more`);
    assert.ok(v.heard.filter((h) => h.hour > told()[1].hour).length >= 3, "and their own talk goes on");
    v.until(20.4, me);
    assert.ok(v.heard.some((h) => h.hour > UP - 0.01 && /[Gg]ood night/.test(h.said)), `evening ${n}: good night to you`);
    v.until(20.95, AWAY);
    assert.ok(v.members.every((m) => !m.job || m.day === "in"), "and home");
    v.c.dispose();
  }
});

test("come late and they are sat there already; put the clock back and they go to work", async () => {
  const { SITTERS } = await import("./crowd.ts");
  for (const start of [19.8, 17.6]) {
    const v = await evening(1, "low", start), afar = { x: 300, z: 300 };
    v.until(start + 0.01, AWAY);
    if (start === 17.6) v.until(19.8, afar, undefined, afar); // gone from the village while they would have been walking
    v.until(19.82, AWAY);
    assert.deepEqual(v.sitting().sort(), [...SITTERS[1]].sort(), `from ${start}`);
    v.c.dispose();
  }
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const c = new Crowd(new THREE.Group(), "over", [], "low", "crowd-over", () => 0, HEARTHFEN_LIFE), solid = await houses();
  for (const hour of [19.8, 10]) for (let t = 0; t < 40; t += 0.05) c.update(0.05, false, true, () => 0, solid, AWAY, { x: 0, z: 0 }, hour, []);
  assert.ok(c.roll().every((m) => m.day === "out"), c.roll().map((m) => m.day).join());
  c.dispose();
});

test("sent indoors in the middle of a word, by a night slept through, they come out next morning with it over", async () => {
  const { Crowd } = await import("./crowd.ts");
  const THREE = await import("three");
  const c = new Crowd(new THREE.Group(), "over", [], "medium", "crowd-over", () => 0, HEARTHFEN_LIFE), solid = await houses(), cam = { x: 0, z: 0 };
  const members = (c as unknown as { members: { job?: object; beat: number }[] }).members;
  const live = (hour: number, to: number, done = () => false) => { for (; hour < to && !done(); hour += 0.05 / 90) c.update(0.05, hour >= 21 || hour < 5.6, true, () => 0, solid, AWAY, cam, hour, []); };
  live(10, 14, () => members.some((m) => m.beat > 3));
  assert.ok(members.some((m) => m.beat > 3), "somebody is talking");
  live(23, 23.01);
  assert.ok(members.every((m) => !m.job || m.beat <= 0), "nobody is still at it in bed");
  live(5.7, 8);
  assert.ok(c.roll().every((m) => m.day === "out"));
  c.dispose();
});

test("stand still in somebody's way of an evening and they come round you: nobody treads the same spot", async () => {
  let met = 0;
  for (const me of [{ x: 12, z: -15.6 }, { x: 7, z: -17 }, { x: 10, z: -17.2 }, { x: 1.6, z: -8 }, { x: -12, z: -2.2 }]) for (const n of [0, 1, 2]) {
    const v = await evening(n, "low", 17.6), at = new Map<Sitter, { x: number; z: number; t: number }>();
    let t = 0;
    v.until(20.95, me, () => {
      t += 0.05;
      for (const m of v.members) {
        const was = at.get(m), walking = m.day === "going" && ["walk", "carry"].includes(m.p.clip);
        if (walking && Math.hypot(m.p.x - me.x, m.p.z - me.z) < 1.3) met++;
        if (!was || !walking || Math.hypot(m.p.x - was.x, m.p.z - was.z) > 1.5) at.set(m, { x: m.p.x, z: m.p.z, t });
        else assert.ok(t - was.t < 14, `evening ${n}: ${m.job!.id} is walking on the spot in front of somebody at ${me.x},${me.z}`);
      }
    });
    assert.ok(v.members.every((m) => !m.job || m.day === "in"), `evening ${n}: all in by night`);
    v.c.dispose();
  }
  assert.ok(met > 100, `in the way ${met} times`);
});

test("market errands on every tier: work down, out with empty hands, a place in the queue, asked and thanked for, and carried back and set down", async () => {
  const { COUNTER, ERRANDS, QUEUE } = await import("./crowd.ts");
  const stall = await street();
  for (const p of [COUNTER, ...QUEUE]) { const s = stall(p.x, p.z); assert.ok(Math.hypot(s.x - p.x, s.z - p.z) < 0.02, `somebody can stand at ${p.x},${p.z}`); }
  for (const tier of ["low", "medium", "high"] as const) {
    const v = await evening(0, tier, 9.6), said = new Map<string, string[]>(), did = new Map<string, string[]>();
    type S = Sitter & { served: number | null; load: number; tx: number; tz: number };
    let waited = 0;
    v.until(17, AWAY, () => {
      const at = (v.members as S[]).filter((m) => m.day === "shop");
      assert.ok(at.filter((m) => m.served !== null).length < 2, "one at the counter at a time");
      for (const a of at) for (const b of at) if (a !== b) assert.ok(Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) > 0.6, `${tier}: ${a.job!.id} is stood in ${b.job!.id}`);
      if (at.some((m) => m.served !== null) && at.some((m) => m.served === null && m.p.clip === "idle")) waited++;
      for (const m of v.members as S[]) {
        if (!m.job || !(m.job.id in ERRANDS)) continue;
        const id = m.job.id, l = did.get(id) ?? [], now = m.day === "shop" ? (m.served === null ? "go" : m.p.clip === "talk" ? "ask" : m.load > 0 ? "has" : "") : m.load > 0 ? (m.p.clip === "stow" ? "down" : "back") : "";
        if (now && l.at(-1) !== now) l.push(now);
        did.set(id, l);
        if (m.day === "shop" && m.hail > 3.34) (said.get(id) ?? said.set(id, []).get(id)!).push(m.said);
        if (now === "go" && m.p.clip !== "wake") assert.ok(["walk", "idle", "talk"].includes(m.p.clip), `${id} goes with empty hands: ${m.p.clip}`);
      }
    });
    const ids = v.members.map((m) => m.job?.id ?? "").filter((id) => id in ERRANDS);
    assert.ok(ids.length >= 4, `${tier}: ${ids}`);
    for (const id of ids) {
      assert.deepEqual(did.get(id)!.filter((s, i, a) => s !== a[i - 1]).join(">"), "go>ask>has>back>down", `${tier}: ${id}`);
      assert.ok(said.get(id)!.includes(ERRANDS[id].ask), `${id} asks for it`);
    }
    assert.ok(waited > 20, `${tier}: somebody waits their turn, ${(waited * 0.05).toFixed(1)} s`);
    assert.ok(v.members.every((m) => m.day === "out"));
    v.c.dispose();
  }
});

test("at the counter before them: they wait behind you and say so, are served once you step away, and give it up if you stay", async () => {
  const { COUNTER } = await import("./crowd.ts");
  const me = { x: COUNTER.x + 0.2, z: COUNTER.z + 0.2 };
  for (const stay of [false, true]) {
    const v = await evening(0, "low", 9.9), a = v.members.find((m) => m.job!.id === "gossip-a")! as Sitter & { served: number | null; load: number }, said = new Set<string>();
    const hear = () => { if (a.hail > 0) said.add(a.said); };
    let hour = 9.9;
    while (a.day !== "shop" || Math.hypot(a.p.x - me.x, a.p.z - me.z) > 1.75) { v.until((hour += 0.01), me, hear); assert.ok(hour < 10.6, "they come"); }
    v.until((hour += 4 / 90), me, hear);
    assert.ok([...said].some((s) => /After you|You were first/.test(s)), [...said].join());
    assert.equal(a.served, null, "not past you");
    v.until((hour += (stay ? 26 : 1) / 90), me, hear);
    if (stay) assert.ok(said.has("I'll come back later.") && (a.day as string) === "out" && a.load <= 0);
    else { v.until((hour += 9 / 90), AWAY, hear); assert.ok(a.load > 0 && said.has("Nails, Corrin. The long ones."), [...said].join()); }
    v.c.dispose();
  }
});

test("the egg round on every tier: eggs found, taken to each neighbour in turn, put down by them, and home with an empty basket", async () => {
  const { EGGS, EGGS_TO } = await import("./crowd.ts");
  type S = Sitter & { load: number };
  for (const tier of ["low", "medium", "high"] as const) for (const follow of [false, true]) {
    const v = await evening(0, tier, 8.8), she = v.members.find((m) => m.job?.id === EGGS.by)! as S, said: string[] = [], did: string[] = [], put = new Set<string>(), was = new Map<Sitter, number>();
    let end = 0, hour = 0;
    // stood a little behind her all the way, or nowhere near
    const me = () => (follow && she.day === "eggs" ? { x: she.p.x - 1.6, z: she.p.z + 1.2 } : AWAY);
    v.until(10.6, me, () => {
      hour += 0.05 / 90;
      for (const m of v.members) {
        if (m.hail > (was.get(m) ?? 0) + 1 && she.day === "eggs" || (m === she && m.hail > (was.get(m) ?? 0) + 1)) said.push(`${m.job?.id}: ${m.said}`);
        was.set(m, Math.max(0, m.hail));
        if (she.day === "eggs" && EGGS_TO.some((t) => t.id === m.job?.id) && (m as S).load > 0 && m.p.clip === "stow") put.add(m.job!.id);
      }
      if (she.day !== "eggs") { if (did.length && !end) end = 8.8 + hour; return; }
      if (did.at(-1) !== she.p.clip) did.push(she.p.clip);
    });
    const who = `${tier}${follow ? ", followed" : ""}`;
    let at = -1;
    for (const t of EGGS_TO) {
      const give = said.indexOf(`${EGGS.by}: ${t.give}`), back = said.indexOf(`${t.id}: ${t.back}`);
      assert.ok(give > at && back > give, `${who}: ${t.id} is given theirs, in turn, and says so: ${said.join(" | ")}`);
      at = back;
      assert.ok(put.has(t.id), `${who}: ${t.id} puts them down`);
      if (follow) assert.ok(said.some((l) => t.going.some((g) => l.endsWith(g))), `${who}: she says they are for ${t.id}`);
    }
    assert.ok(did.includes("stow") && did.includes("carry") && did.at(-1) === "walk", `${who}: full basket out, empty one home: ${did}`);
    assert.ok(said.some((l) => l.endsWith(follow ? "Thanks for the company." : "That's everybody fed.")), `${who}: ${said.at(-1)}`);
    assert.ok(end < EGGS.end, `${who}: home in time, ${end.toFixed(2)}`);
    v.c.dispose();
  }
});

test("the egg round cut short: the clock put on or back, or a night slept through, and she is at her work again and goes round the next day", async () => {
  const { EGGS } = await import("./crowd.ts");
  for (const to of [11.4, 8, 23]) {
    const { c, members, until } = await evening(0, "low", 8.8), she = members.find((m) => m.job?.id === EGGS.by)!, solid = await street();
    until(9.35, AWAY);
    assert.equal(she.day, "eggs");
    const run = (from: number, until: number) => { for (let h = from; h < until; h += 0.05 / 90) c.update(0.05, h >= 21 || h < 5.6, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []); };
    run(to, to + 0.2);
    assert.equal(she.day, to === 23 ? "in" : "out", `${to}`);
    run(5, 9.35);
    assert.equal(she.day, "eggs", `${to}: the next day`);
    c.dispose();
  }
});

test("whichever two sat up, everybody is in by the hour the village turns in, with nothing in anybody's way", async () => {
  const { Crowd, SITTERS } = await import("./crowd.ts");
  const THREE = await import("three");
  for (let n = 0; n < SITTERS.length; n++) {
    const c = new Crowd(new THREE.Group(), "town", [], "low", "t", () => 0, HEARTHFEN_LIFE);
    (c as unknown as { evening: () => number }).evening = () => n;
    for (let h = 17.5; h < 20.9; h += 0.1 / 90) c.update(0.1, false, true, () => 0, (x, z) => ({ x, z }), AWAY, { x: 0, z: 0 }, h, []);
    assert.deepEqual(c.roll().filter((p) => p.day !== "in").map((p) => p.id), [], `evening ${n}`);
    c.dispose();
  }
});

test("wake at nine, with the village still on its way out of doors, and the egg round is late but still gets to everybody", async () => {
  const { EGGS, EGGS_TO } = await import("./crowd.ts");
  const v = await evening(0, "low", 7), said = new Set<string>(), solid = await street();
  v.until(7.02, AWAY);
  for (let h = 9; h < 10.5; h += 0.05 / 90) {
    v.c.update(0.05, false, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
    for (const m of v.members) if (m.hail > 0) said.add(m.said);
  }
  for (const t of EGGS_TO) assert.ok(said.has(t.give) && said.has(t.back), t.id);
  assert.equal(v.members.find((m) => m.job?.id === EGGS.by)!.day, "out");
  v.c.dispose();
});

test("from dawn: whoever steps over a rail to their bed is done with it once they are at work, and gets their eggs over it", async () => {
  const { EGGS_TO } = await import("./crowd.ts");
  const v = await evening(0, "low", 5), bed = v.members.find((m) => m.job?.id === "south-bed") as Sitter & { hop: object | null }, solid = await street(), said = new Set<string>();
  for (let h = 5; h < 10.5; h += 0.05 / 90) {
    v.c.update(0.05, h < 5.6, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
    if (bed.p.clip === "hoe" && bed.p.show) assert.equal(bed.hop, null, `at the beds at ${h.toFixed(2)}, not on the rail`);
    for (const m of v.members) if (m.hail > 0) said.add(m.said);
  }
  for (const t of EGGS_TO) assert.ok(said.has(t.give) && said.has(t.back), t.id);
  v.c.dispose();
});

test("the well is as solid as it is in the game: home from the egg round, and out of a morning, she ends up at it and nowhere else", async () => {
  const { EGGS } = await import("./crowd.ts");
  // the real yard: the stone drum, the washing line, the pails, and a yard's width to come in by
  const { Colliders } = await import("../world/collide.ts");
  const { buildWell } = await import("../world/hearthfen-well.ts");
  const v = await evening(0, "low", 5), walls = await street(), home = HEARTHFEN_LIFE.find((j) => j.id === EGGS.by)!.stops[0], well = new Colliders();
  buildWell({ batch: { add() {} }, M: {}, col: well, h: () => 0, glows: [], smoke: [], fires: [], lamps: [] } as never);
  const solid = (x: number, z: number) => { const a = walls(x, z); return well.resolve(a.x, a.z, 0.38); };
  const she = v.members.find((m) => m.job?.id === EGGS.by)!;
  let wound = 0, round = false, back = 0;
  for (let h = 5; h < 10.6; h += 0.05 / 90) {
    v.c.update(0.05, h < 5.6, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
    if (she.day === "eggs") round = true;
    if (she.day !== "out" || she.p.clip !== "draw") continue;
    assert.ok(Math.hypot(she.p.x - home.x, she.p.z - home.z) < 0.2, `winds the well at ${she.p.x.toFixed(1)},${she.p.z.toFixed(1)}, ${h.toFixed(2)}`);
    round ? back++ : wound++;
  }
  assert.ok(wound > 40 && back > 40, `${wound} and ${back}`);
  v.c.dispose();
});

/** the houses, the table, the stalls and the yards beyond them, wagon and well and all */
async function village() {
  const { Colliders } = await import("../world/collide.ts");
  const { buildWell } = await import("../world/hearthfen-well.ts");
  const col = new Colliders(), walls = await street();
  buildWell({ batch: { add() {} }, M: {}, col, h: () => 0, glows: [], smoke: [], fires: [], lamps: [] } as never);
  return (x: number, z: number) => { const a = walls(x, z); return col.resolve(a.x, a.z, 0.38); };
}

test("supper on every tier: water, cabbages and flour are fetched, carried to the long table and set down, and everybody is back at work before the lanterns", async () => {
  const { BRINGS, POT } = await import("./crowd.ts");
  const solid = await village();
  for (const tier of ["low", "medium", "high"] as const) for (const from of [14, 16.5]) {
    const v = await evening(0, tier, from), said = new Set<string>(), carried = new Set<string>(), down = new Map<string, number>(), at = (id: string) => v.members.find((m) => m.job?.id === id)!;
    let speaking = 0, tended = 0;
    for (let h = from; h < 18.19; h += 0.05 / 90) {
      v.c.update(0.05, false, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
      const pot = v.members.filter((m) => m.day === "pot");
      for (const m of pot) if (m.hail > 0) said.add(m.said);
      const near = pot.filter((m) => m.hail > 0 && Math.hypot(m.p.x - POT.x, m.p.z - POT.z) < 2.5).length;
      speaking = Math.max(speaking, near);
      for (const [id, b] of Object.entries(BRINGS)) {
        const m = at(id);
        if (m.day !== "pot") continue;
        if (m.p.clip === "carry") carried.add(id);
        if (m.p.clip === "stow" && Math.hypot(m.p.x - b.x, m.p.z - b.z) < 0.5 && !down.has(id)) down.set(id, h);
      }
      const cook = at(POT.by);
      if (cook.day === "pot" && Math.hypot(cook.p.x - POT.x, cook.p.z - POT.z) < 0.5) tended++;
    }
    for (const [id, b] of Object.entries(BRINGS)) assert.ok(carried.has(id) && down.has(id) && said.has(b.give) && said.has(b.back), `${tier} from ${from}: ${id} ${[...said].join("|")}`);
    assert.ok(Math.max(...down.values()) < POT.close, `${tier}: all in by ${Math.max(...down.values()).toFixed(2)}`);
    assert.ok(speaking < 3, "a line and its answer, and nobody over the top of them");
    assert.ok(tended / 20 > 60, `${tier}: she is at the pot for ${(tended / 20).toFixed(0)} s`);
    assert.ok(v.members.every((m) => m.day === "out"), `${tier}: ${v.members.filter((m) => m.day !== "out").map((m) => m.job!.id)} not back`);
    v.c.dispose();
  }
});

test("supper walked in with them is thanked for, you stood in the way of it does not stop it, and a clock put forward ends it", async () => {
  const { BRINGS, POT } = await import("./crowd.ts");
  const solid = await village();
  for (const id of Object.keys(BRINGS)) {
    const v = await evening(0, "low", 16.5), m = v.members.find((o) => o.job?.id === id)!, said = new Set<string>();
    for (let h = 16.5; h < 18.1; h += 0.05 / 90) {
      v.c.update(0.05, false, true, () => 0, solid, { x: m.p.x + 2, z: m.p.z + 1 }, { x: 0, z: 0 }, h, []);
      for (const o of v.members) if (o.hail > 0) said.add(o.said);
    }
    assert.ok(said.has("That's everything. And thank you for walking it in."), `${id}: ${[...said].join("|")}`);
    assert.ok(said.has(BRINGS[id].off) || said.has(BRINGS[id].way), id);
    v.c.dispose();
  }
  // from the far end of the road, with you at their elbow and in front of them by turns the whole way: a word costs them time, not supper
  for (const tier of ["low", "high"] as const) {
    const v = await evening(0, tier, 16.98), m = v.members.find((o) => o.job?.id === "road-walker")! as Sitter & { at: number; tx: number; tz: number }, said = new Set<string>(), far = HEARTHFEN_LIFE.find((j) => j.id === "road-walker")!.stops[4];
    Object.assign(m, { at: 4, tx: far.x, tz: far.z });
    Object.assign(m.p, { x: far.x, z: far.z });
    for (let h = 16.98, i = 0; h < 18.19; h += 0.05 / 90, i++) {
      const a = Math.atan2(m.tx - m.p.x, m.tz - m.p.z), d = i % 240 < 80 ? 1.2 : 2;
      v.c.update(0.05, false, true, () => 0, solid, { x: m.p.x + Math.sin(a) * d, z: m.p.z + Math.cos(a) * d }, { x: 0, z: 0 }, h, []);
      for (const o of v.members) if (o.hail > 0) said.add(o.said);
    }
    assert.ok(said.has(BRINGS["road-walker"].give), `${tier}: ${[...said].join("|")}`);
    assert.ok(v.members.every((o) => o.day === "out"), tier);
    v.c.dispose();
  }
  // stood in her place at the pot, and in the place each of them sets it down
  for (const me of [POT, ...Object.values(BRINGS)]) {
    const v = await evening(0, "low", 16.5), you = { x: me.x, z: me.z };
    for (let h = 16.5; h < 18.19; h += 0.05 / 90) v.c.update(0.05, false, true, () => 0, solid, you, { x: 0, z: 0 }, h, []);
    assert.ok(v.members.every((m) => m.day === "out"), "back at work all the same");
    v.c.dispose();
  }
  const v = await evening(0, "low", 16.5);
  for (let h = 16.5; h < 17.1; h += 0.05 / 90) v.c.update(0.05, false, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
  assert.ok(v.members.some((m) => m.day === "pot"));
  v.c.update(0.05, true, true, () => 0, solid, AWAY, { x: 0, z: 0 }, 23, []);
  assert.ok(v.members.every((m) => m.day === "in"));
  v.c.dispose();
});

test("opening up on every tier: the table swept, the stall swept, stocked and mended, called open, and all of them at work by nine", async () => {
  const { OPENING, COUNTER } = await import("./crowd.ts");
  const solid = await village();
  for (const p of [OPENING, OPENING.first!, ...Object.values(OPENING.brings), ...Object.values(OPENING.brings).flatMap((b) => b.from ?? [])]) { const s = solid(p.x, p.z); assert.ok(Math.hypot(s.x - p.x, s.z - p.z) < 0.02, `somebody can stand at ${p.x.toFixed(2)},${p.z.toFixed(2)}`); }
  for (const p of [OPENING, ...Object.values(OPENING.brings)]) assert.ok(Math.hypot(p.x - COUNTER.x, p.z - COUNTER.z) > 1.1, "the counter is left to you");
  // from their doors at dawn; and with the village first seen as it is about to start
  for (const tier of ["low", "medium", "high"] as const) for (const from of [5, 7.95]) {
    const v = await evening(0, tier, from), said = new Set<string>(), did = new Map<string, number>(), at = (id: string) => v.members.find((m) => m.job?.id === id)!;
    for (let h = from; h < 9; h += 0.05 / 90) {
      v.c.update(0.05, h < 5.6, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
      for (const m of v.members.filter((o) => o.day === "pot")) {
        if (m.hail > 0) said.add(m.said);
        for (const [name, p, clip] of [["table", OPENING.first!, "sweep"], ["stall", OPENING, "sweep"], ...Object.entries(OPENING.brings).map(([id, b]) => [id, b, b.job?.clip ?? "stow"] as const)] as const)
          if (m.p.clip === clip && Math.hypot(m.p.x - p.x, m.p.z - p.z) < 0.5 && (name === m.job!.id || m.job!.id === OPENING.by)) did.set(name, h);
        if (m.job!.id === "gossip-a") assert.notEqual(m.p.clip, "carry", "a mallet is not a basket");
      }
    }
    assert.deepEqual([...did.keys()].sort(), ["gossip-a", "gossip-b", "road-walker", "stall", "table"], `${tier} from ${from}`);
    for (const b of Object.values(OPENING.brings)) assert.ok(said.has(b.give) && said.has(b.back), `${tier} from ${from}: ${[...said].join("|")}`);
    assert.ok(said.has(OPENING.allIn[0]) && OPENING.off.some((l) => said.has(l)), "called open, and answered");
    assert.ok(Math.max(...["gossip-a", "gossip-b", "road-walker"].map((id) => did.get(id)!)) < OPENING.close - 0.05, `${tier} from ${from}: done with time in hand`);
    assert.ok(v.members.every((m) => m.day === "out"), `${tier} from ${from}: at work by nine`);
    assert.ok(at(OPENING.by));
    v.c.dispose();
  }
});

test("opening up with you: walked with, stood in the way, and late to start, it still gets done, and the same day has its eggs, errands and supper", async () => {
  const { BRINGS, EGGS_TO, ERRANDS, OPENING } = await import("./crowd.ts");
  const solid = await village();
  for (const id of [...Object.keys(OPENING.brings)]) {
    const v = await evening(0, "low", 7), m = v.members.find((o) => o.job?.id === id)!, said = new Set<string>();
    for (let h = 7; h < 9; h += 0.05 / 90) {
      v.c.update(0.05, false, true, () => 0, solid, { x: m.p.x + 2, z: m.p.z + 1 }, { x: 0, z: 0 }, h, []);
      for (const o of v.members) if (o.hail > 0) said.add(o.said);
    }
    assert.ok(said.has(OPENING.withYou[0]), `${id}: ${[...said].join("|")}`);
    v.c.dispose();
  }
  for (const me of [OPENING, OPENING.first!, ...Object.values(OPENING.brings)]) {
    const v = await evening(0, "low", 7), you = { x: me.x, z: me.z };
    for (let h = 7; h < 9; h += 0.05 / 90) v.c.update(0.05, false, true, () => 0, solid, you, { x: 0, z: 0 }, h, []);
    assert.ok(v.members.every((m) => m.day === "out"), "at work all the same");
    v.c.dispose();
  }
  const v = await evening(0, "low", 5), said = new Set<string>();
  for (let h = 5; h < 18.19; h += 0.05 / 90) {
    v.c.update(0.05, h < 5.6, true, () => 0, solid, AWAY, { x: 0, z: 0 }, h, []);
    for (const o of v.members) if (o.hail > 0) said.add(o.said);
  }
  for (const line of [OPENING.allIn[0], ...EGGS_TO.map((t) => t.give), ERRANDS["gossip-a"].ask, ERRANDS["gossip-b"].ask, ...Object.values(BRINGS).map((b) => b.give)]) assert.ok(said.has(line), line);
  v.c.dispose();
});
