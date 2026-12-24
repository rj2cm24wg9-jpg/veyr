import assert from "node:assert/strict";
import test from "node:test";
import { CAPLETS, CAVE_SKETCHES, CRAWL_AT, curtainTip, CUT_LANTERNS, CUT_LIFT, CUT_RING, CUT_SIGNS, CUT_TALLY, CUT_WAY, CUT_WAY_LENGTH, cutWayAt, cutWayPoint, DRIPS, GLOWCAPS, HOLLOW_BLOOMS, HOLLOW_CAPLETS, HOLLOW_CAPS, HOLLOW_WAY, hollowWayAt, inSight, RIME_BLOOMS, RIME_COLUMNS, RIME_CURTAIN, RIME_WAY, RIME_WAY_LENGTH, rimeWayAt, sketchesSeen, STILLED_FALL } from "./caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSeams, caveSpawns, caveWays } from "./caves.ts";
import { chartOf, type ChartInput } from "./chart.ts";
import { revealSurvey, type Discovery } from "./discovery.ts";
import { distToPolyline } from "../engine/noise.ts";
import { toWorld } from "./zones.ts";

const sketchSeen = (cave: string, survey?: string) => sketchesSeen(cave, survey)[0];
const s = CAVE_SKETCHES[0], def = CAVE_BY_ID[s.cave], L = caveLayout(def), room = L.rooms[s.room];
/** the walk in, from where the mouth sets you down to the middle of the grotto */
const walk: [number, number][] = [];
const pts = [[0, 3], ...L.tunnels.find((t) => t.pts[0][0] === L.rooms[0].x && t.pts[0][1] === L.rooms[0].z)!.pts];
for (let i = 1; i < pts.length; i++) for (let k = 0; k < 40; k++)
  walk.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / 40, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / 40]);

test("the sketch is drawn at the step the grotto opens up, together with its place title, and not before", () => {
  const survey: Discovery = {};
  let at = -1;
  walk.forEach(([x, z], i) => {
    revealSurvey(survey, s.cave, toWorld(s.cave, x, z).x, z);
    const seen = !!sketchSeen(s.cave, survey[s.cave]);
    assert.equal(seen, inSight(s, x, z) || at >= 0, `title and sketch disagree at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    if (seen && at < 0) at = i;
  });
  assert.ok(at > 0, "it is seen on the walk in, and not from the way in");
  const edge = Math.hypot(walk[at][0] - room.x, walk[at][1] - room.z) - room.r;
  assert.ok(edge < 2.5, `first sight is ${edge.toFixed(1)} m short of the room`);
});

test("nowhere in the mouth room gives the grotto away", () => {
  const m = L.rooms[0];
  for (let a = 0; a < 6.28; a += 0.2) for (let d = 0; d < m.r; d += 0.5) {
    const x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d, survey: Discovery = {};
    revealSurvey(survey, s.cave, toWorld(s.cave, x, z).x, z);
    assert.equal(sketchSeen(s.cave, survey[s.cave]), undefined);
  }
});

test("the journal shows the page from the saved survey in any land, and nothing for an empty or damaged one", () => {
  const survey: Discovery = {};
  revealSurvey(survey, s.cave, toWorld(s.cave, room.x, room.z).x, room.z);
  const saved = JSON.parse(JSON.stringify(survey)) as Discovery;
  const base: ChartInput = { zone: "over", shrines: new Set<string>(), objective: null, allies: [], me: { x: 0, z: 0, yaw: 0 }, visited: ["over", s.cave] };
  const page = (o: Partial<ChartInput>) => chartOf({ ...base, ...o }).caves.find((c) => c.id === s.cave)?.sketches[0]?.id;
  assert.equal(page({ zone: "over", surveys: saved }), "glowcaps");
  assert.equal(page({ zone: s.cave, survey: saved[s.cave], surveys: saved }), "glowcaps");
  assert.equal(page({ zone: "over", surveys: {} }), undefined);
  assert.equal(page({ zone: "over" }), undefined);
  assert.equal(sketchSeen(s.cave, "not a survey"), undefined);
  assert.equal(sketchSeen("cave_fernhollow", saved[s.cave]), undefined);
});

test("everything in the grotto stands on open floor, clear of the way through, the ore and the finds", () => {
  const paths = L.tunnels.map((t) => t.pts), seams = caveSeams(def), finds = caveFinds(def);
  for (const c of [...GLOWCAPS, ...CAPLETS, ...DRIPS]) assert.ok(L.inside(c.x, c.z), `${c.x}, ${c.z} is in the rock`);
  assert.deepEqual(def.keep, GLOWCAPS.map((c) => [c.x, c.z]), "the ore keeps off every tall cap");
  for (const c of GLOWCAPS) {
    const stem = 0.16 + c.h * 0.14;
    assert.ok(Math.min(...paths.map((p) => distToPolyline(c.x, c.z, p))) - stem > 1.4, `the cap at ${c.x}, ${c.z} crowds the path`);
    for (const o of [...seams, ...finds]) assert.ok(Math.hypot(o.x - c.x, o.z - c.z) > 2, `the cap at ${c.x}, ${c.z} crowds ${"ore" in o ? o.ore : o.id}`);
  }
});

const rime = CAVE_SKETCHES.find((v) => v.id === "rimefall")!, R = caveLayout(CAVE_BY_ID[rime.cave]);

test("Rimefall is named a step past the ice, wherever you walk under it, and never where you arrive", () => {
  const seenAt = (x: number, z: number) => {
    const survey: Discovery = {};
    revealSurvey(survey, rime.cave, toWorld(rime.cave, x, z).x, z);
    assert.equal(!!sketchSeen(rime.cave, survey[rime.cave]), inSight(rime, x, z), `title and journal disagree at ${x}, ${z}`);
    return inSight(rime, x, z);
  };
  for (let x = -5; x <= 5; x += 0.5) {
    for (let z = -1; z <= RIME_CURTAIN.z; z += 0.3) if (R.inside(x, z)) assert.equal(seenAt(x, z), false, `named early at ${x}, ${z}`);
    if (R.inside(x, RIME_CURTAIN.z + 1.1)) assert.equal(seenAt(x, RIME_CURTAIN.z + 1.1), true, `not named at ${x}`);
  }
  assert.equal(seenAt(0, 3), false, "you arrive outside the ice");
});

test("the ice at Rimefall leaves head height and room to walk through, and stands clear of the rune stone", () => {
  const stone = caveFinds(CAVE_BY_ID[rime.cave]).find((f) => f.kind === "stone")!;
  for (let x = -1.8; x <= 1.8; x += 0.1) assert.ok(curtainTip(x) > 2.4, `the ice hangs too low at ${x.toFixed(1)}`);
  for (const c of RIME_COLUMNS) {
    assert.ok(R.inside(c.x, c.z));
    assert.ok(Math.abs(c.x) - 0.55 * c.s > 3, "a clear way through between the frozen falls");
    assert.ok(Math.hypot(c.x - stone.x, c.z - stone.z) > 2);
  }
});

const fall = CAVE_SKETCHES.find((v) => v.id === "stilledfall")!;

test("the frost leads all the way down from the ice to the pool, in reach of the eye from bloom to bloom, and never underfoot", () => {
  assert.ok(RIME_BLOOMS[0].at < 5 && RIME_WAY_LENGTH - RIME_BLOOMS[RIME_BLOOMS.length - 1].at < 5, "it starts at the ice and ends at the water");
  RIME_BLOOMS.forEach((b, i) => {
    if (i) assert.ok(b.at - RIME_BLOOMS[i - 1].at < 5, `a gap before ${b.at.toFixed(1)} m`);
    assert.ok(R.inside(b.x, b.z) && !R.water(b.x, b.z));
    assert.ok(distToPolyline(b.x, b.z, RIME_WAY as [number, number][]) > 1, "in the middle of the way");
    assert.ok(Math.abs(rimeWayAt(b.x, b.z) - b.at) < 1.5, "the light would reach it out of turn");
  });
  assert.equal(rimeWayAt(-18.5, 39.5), -1, "a side cave does not pull the light on");
});

test("the Stilled Fall is named and drawn as the pool opens up in front of you, and nowhere short of it", () => {
  const survey: Discovery = {};
  let at: [number, number] | null = null;
  for (let i = 1; i < RIME_WAY.length; i++) for (let k = 0; k <= 60; k++) {
    const [a, b] = RIME_WAY[i - 1], [c, d] = RIME_WAY[i], x = a + (c - a) * k / 60, z = b + (d - b) * k / 60;
    revealSurvey(survey, fall.cave, toWorld(fall.cave, x, z).x, z);
    const seen = sketchesSeen(fall.cave, survey[fall.cave]).some((s) => s.id === fall.id);
    if (inSight(fall, x, z)) at ??= [x, z];
    assert.equal(seen, !!at, `title and journal disagree at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
  const pool = R.rooms[fall.room], edge = Math.hypot(at![0] - pool.x, at![1] - pool.z) - pool.r;
  assert.ok(edge > 0 && edge < 2.5, `first sight is ${edge.toFixed(1)} m short of the room`);
  assert.deepEqual(sketchesSeen(fall.cave, survey[fall.cave]).map((s) => s.id), ["rimefall", "stilledfall"]);
});

test("the fall stands clear of every way through the pool room", () => {
  for (let u = -STILLED_FALL.half; u <= STILLED_FALL.half; u += 0.1) {
    const x = STILLED_FALL.x + Math.cos(STILLED_FALL.yaw) * u, z = STILLED_FALL.z - Math.sin(STILLED_FALL.yaw) * u;
    for (const w of caveWays(CAVE_BY_ID[fall.cave])) assert.ok(distToPolyline(x, z, w) > 0.35 + 0.42 + 0.3, `in the way at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    for (const s of caveSeams(CAVE_BY_ID[fall.cave])) assert.ok(Math.hypot(s.x - x, s.z - z) > 2);
  }
});

const hollow = CAVE_SKETCHES.find((v) => v.id === "warmhollow")!, cache = caveFinds(CAVE_BY_ID[hollow.cave]).find((f) => f.id === hollow.find)!;

test("the Warm Hollow is named only inside it, and its page waits for the cache that stands there", () => {
  const room = R.rooms[hollow.room], survey: Discovery = {};
  assert.equal(room.role, "secret");
  assert.ok(cache && Math.hypot(cache.x - room.x, cache.z - room.z) < 0.5, "the cache its page waits for is in it");
  for (const w of caveWays(CAVE_BY_ID[hollow.cave])) for (const [x, z] of w) {
    revealSurvey(survey, hollow.cave, toWorld(hollow.cave, x, z).x, z);
    if (Math.hypot(x - room.x, z - room.z) > room.r + 1) assert.equal(inSight(hollow, x, z), false);
  }
  assert.equal(inSight(hollow, room.x, room.z), true);
  const pages = (finds?: string[], s: string | undefined = survey[hollow.cave]) => sketchesSeen(hollow.cave, s, finds).map((v) => v.id);
  assert.deepEqual(pages(), ["rimefall", "stilledfall"], "walking the whole cave does not give it away");
  assert.deepEqual(pages(["c_cave_rimefall"]), ["rimefall", "stilledfall"], "nor does another cache");
  assert.deepEqual(pages([hollow.find!]), ["rimefall", "stilledfall", "warmhollow"]);
  assert.deepEqual(sketchesSeen(hollow.cave, undefined, [hollow.find!]).map((v) => v.id), ["warmhollow"], "a cache opened before surveys were saved still has its page");
  assert.deepEqual(sketchesSeen("cave_mosshollow", undefined, [hollow.find!]), []);
  const chart = chartOf({ zone: "over", shrines: new Set<string>(), objective: null, allies: [], me: { x: 0, z: 0, yaw: 0 }, visited: ["over", hollow.cave], finds: [hollow.find!] });
  assert.deepEqual(chart.caves.find((c) => c.id === hollow.cave)?.sketches.map((v) => v.id), ["warmhollow"]);
});

test("the light runs on from the pool to the hollow without a gap, and nothing it wakes stands in the way", () => {
  const way = HOLLOW_WAY as [number, number][], steps = [...HOLLOW_BLOOMS, ...HOLLOW_CAPLETS].map((b) => b.at).sort((a, b) => a - b);
  assert.ok(steps[0] < 2);
  steps.forEach((at, i) => { if (i) assert.ok(at - steps[i - 1] < 5, `a gap before ${at.toFixed(1)} m`); });
  for (const b of HOLLOW_BLOOMS) {
    assert.ok(b.at < CRAWL_AT && R.inside(b.x, b.z) && !R.water(b.x, b.z));
    assert.ok(Math.abs(hollowWayAt(b.x, b.z) - b.at) < 1.8, "the light would reach it out of turn");
  }
  for (const c of HOLLOW_CAPLETS) assert.ok(R.inside(c.x, c.z) && distToPolyline(c.x, c.z, way) > 0.6, `underfoot at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}`);
  for (const c of HOLLOW_CAPS) {
    const stem = 0.16 + c.h * 0.14 + 0.42;
    assert.ok(R.inside(c.x, c.z) && R.headroom(c.x, c.z) > c.h + 0.8);
    assert.ok(distToPolyline(c.x, c.z, [...way, [cache.x, cache.z]]) > stem + 0.3, "you can walk in to the cache");
  }
});

test("the foes past the fall leave the view alone and are met one at a time", () => {
  const def = CAVE_BY_ID.cave_rimefall, foes = caveSpawns(def), at = (n: number) => foes.find((f) => f.key === `cv_rimefall_${n}`)!;
  // how far off each kind notices you (MOB_CFG in play/mobs.ts), and how near a roused one has to be to rouse the next
  const NOTICE = { skeleton: 14, ghost: 16 }, RALLY = 8;
  const [ghost, guard, second] = [at(2), at(3), at(4)], bank = RIME_WAY[RIME_WAY.length - 1], off = (f: { x: number; z: number }, x: number, z: number) => Math.hypot(f.x - x, f.z - z);
  assert.deepEqual([ghost, guard, second].map((f) => f.kind), ["ghost", "skeleton", "skeleton"], "the same foes under the same keys");
  for (const f of [ghost, guard, second]) {
    assert.ok(R.inside(f.x, f.z) && !R.water(f.x, f.z), `${f.key} stands on dry ground`);
    assert.ok(off(f, bank[0], bank[1]) > NOTICE[f.kind as keyof typeof NOTICE] + 1, `${f.key} would come for you at the view of the fall`);
  }
  assert.ok(off(guard, bank[0], bank[1]) < 18, "but the first one is in sight on the far bank");
  assert.ok(off(second, guard.x, guard.z) > RALLY + 3 && off(ghost, second.x, second.z) > RALLY + 8, "none wakes another");
  assert.ok(off(second, HOLLOW_WAY[0][0], HOLLOW_WAY[0][1]) > NOTICE.skeleton + 4, "the second does not see you fight the first at the pool");
  for (const [x, z] of HOLLOW_WAY) assert.ok(off(ghost, x, z) > NOTICE.ghost + 8, "the ghost, which backs away and draws you after it, is no part of the way to the hollow");
  // standing them by hand moves nothing else
  const bare = { ...def, posts: undefined };
  assert.deepEqual(caveSeams(def), caveSeams(bare));
  assert.deepEqual(foes.map((f) => [f.key, f.kind]), caveSpawns(bare).map((f) => [f.key, f.kind]));
});

const landing = CAVE_SKETCHES.find((v) => v.id === "farlanding")!, cutDef = CAVE_BY_ID[landing.cave], C = caveLayout(cutDef);

test("the cable leads from the mouth to the lift, a lantern always in view, and the landing is named as it opens up", () => {
  assert.deepEqual(CUT_WAY[0], [C.rooms[0].x, C.rooms[0].z]);
  assert.ok(CUT_LANTERNS[0] < 6 && CUT_WAY_LENGTH - CUT_LANTERNS.at(-1)! < 9);
  const survey: Discovery = {};
  let at: [number, number] | null = null;
  // over the whole way as walked: up to the pit head, not into it
  for (let s = 0; s < CUT_WAY_LENGTH - CUT_RING.r; s += 0.25) {
    const [x, z] = cutWayPoint(s);
    assert.ok(C.inside(x, z), `the cable runs into the rock at ${s.toFixed(1)} m`);
    assert.ok(Math.abs(cutWayAt(x, z) - s) < 0.01, "a pull would pass you out of turn");
    revealSurvey(survey, landing.cave, toWorld(landing.cave, x, z).x, z);
    if (inSight(landing, x, z)) at ??= [x, z];
    assert.equal(sketchesSeen(landing.cave, survey[landing.cave]).length, at ? 1 : 0, `title and journal disagree at ${s.toFixed(1)} m`);
  }
  const room = C.rooms[landing.room], edge = Math.hypot(at![0] - room.x, at![1] - room.z) - room.r;
  assert.ok(edge > 0 && edge < 2.5, `first sight is ${edge.toFixed(1)} m short of the gallery`);
});

test("the nineteenth share has its page once it is taken, and keeps it", () => {
  const share = CAVE_SKETCHES.find((v) => v.id === "lastshare")!;
  assert.ok(caveFinds(cutDef).some((f) => f.id === share.find && f.kind === "cache"));
  assert.deepEqual(sketchesSeen(share.cave, undefined, []), []);
  assert.deepEqual(sketchesSeen(share.cave, undefined, [share.find!]).map((v) => v.id), ["lastshare"]);
});

test("you can only knock from inside the ring, and it is a step to get out of it", () => {
  assert.ok(CUT_RING.knock > CUT_RING.pit + 0.42 + 0.2, "there is room to stand and knock");
  assert.ok(CUT_RING.knock < CUT_RING.r, "whoever knocks has to move");
  // the open side of the fence, by the way through
  const [x, z] = [CUT_LIFT.x + 1.95, CUT_LIFT.z + 0.2];
  assert.ok(C.inside(x, z) && Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z) < CUT_RING.knock);
  assert.ok(C.inside(CUT_LIFT.x + CUT_RING.r + 0.6, z), "and floor to step out onto");
});

test("the side ways off the cable do not give the landing away", () => {
  const survey: Discovery = {}, ways = caveWays(cutDef).filter((w) => w.at(-1)![1] < 60);
  for (const w of ways) for (const [x, z] of w) revealSurvey(survey, landing.cave, toWorld(landing.cave, x, z).x, z);
  assert.deepEqual(sketchesSeen(landing.cave, survey[landing.cave]), []);
});

test("the landing, its board and the signs leave every way, deposit and find free", () => {
  const ways = caveWays(cutDef), things = [...caveSeams(cutDef), ...caveFinds(cutDef)];
  for (const [o, r] of [[CUT_LIFT, CUT_RING.pit], [CUT_TALLY, 0.8], ...CUT_SIGNS.map((s) => [s, 0.2])] as [{ x: number; z: number }, number][]) {
    assert.ok(C.inside(o.x, o.z) && !C.water(o.x, o.z));
    // a player is 0.42 m round
    for (const w of ways) assert.ok(distToPolyline(o.x, o.z, w) - r > 0.42 + 0.2, `in the way at ${o.x}, ${o.z}`);
    for (const t of things) assert.ok(Math.hypot(t.x - o.x, t.z - o.z) - r > 0.95 + 0.42, `crowds what stands at ${t.x}, ${t.z}`);
  }
});

test("nobody comes for you while you look at the landing, and the foes past it do not wake each other", () => {
  const foes = caveSpawns(cutDef), NOTICE: Record<string, number> = { bandit: 13, deserter: 14, cave_spider: 11, cave_bat: 10 }, RALLY = 8;
  // where you stop: under the first view of it, and at the board
  for (const [x, z] of [[-1.7, 69.7], [CUT_TALLY.x + 0.4, CUT_TALLY.z - 1]]) for (const f of foes) {
    if (f.z < 65) continue; // met and beaten in the halls before it
    assert.ok(Math.hypot(f.x - x, f.z - z) > NOTICE[f.kind] + 0.5, `${f.key} would come for you at ${x}, ${z}`);
  }
  const at = (n: number) => foes.find((f) => f.key === `cv_smugglers_${n}`)!, off = (a: number, b: number) => Math.hypot(at(a).x - at(b).x, at(a).z - at(b).z);
  assert.ok(off(3, 2) > RALLY + 3 && off(3, 10) > RALLY + 3 && off(2, 4) > RALLY + 2);
  for (const n of [2, 3, 10]) assert.ok(C.inside(at(n).x, at(n).z) && !C.water(at(n).x, at(n).z), `${at(n).key} stands on dry ground`);
  const bare = { ...cutDef, posts: undefined };
  assert.deepEqual(caveSeams(cutDef), caveSeams(bare));
  assert.deepEqual(foes.map((f) => [f.key, f.kind]), caveSpawns(bare).map((f) => [f.key, f.kind]));
});
