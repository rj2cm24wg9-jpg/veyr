import assert from "node:assert/strict";
import test from "node:test";
import { CAPLETS, CAVE_SKETCHES, curtainTip, DRIPS, GLOWCAPS, inSight, RIME_COLUMNS, RIME_CURTAIN, sketchSeen } from "./caveSketch.ts";
import { CAVE_BY_ID, caveFinds, caveLayout, caveSeams } from "./caves.ts";
import { chartOf, type ChartInput } from "./chart.ts";
import { revealSurvey, type Discovery } from "./discovery.ts";
import { distToPolyline } from "../engine/noise.ts";
import { toWorld } from "./zones.ts";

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
  const page = (o: Partial<ChartInput>) => chartOf({ ...base, ...o }).caves.find((c) => c.id === s.cave)?.sketch?.id;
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
