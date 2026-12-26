import { test } from "node:test";
import assert from "node:assert/strict";
import { chartOf, chartPoint } from "./chart.ts";
import { decodeSurvey, encodeSurvey, exploredPercent, pointRevealed, revealSurvey, type Discovery } from "./discovery.ts";
import { PORTALS, SHRINES, ZONES, ZONE_IDS, toWorld } from "./zones.ts";

const base = { zone: "over" as const, me: { x: 10, z: 20, yaw: 0 }, shrines: new Set(["hearthfen"]), visited: ["over"], objective: null, allies: [] };

test("the map shows only shrines already found, at their real positions", () => {
  const c = chartOf(base);
  const shown = c.marks.filter((m) => m.k === "shrine");
  assert.deepEqual(shown.map((m) => m.label), ["Hearthfen bedroll"]);
  const def = SHRINES.find((s) => s.id === "hearthfen")!;
  assert.deepEqual([shown[0].x, shown[0].z], [def.x, def.z]);
  const both = chartOf({ ...base, shrines: new Set(["hearthfen", "forest", "lodge"]) }).marks.filter((m) => m.k === "shrine");
  assert.deepEqual(both.map((m) => m.label).sort(), ["Hearthfen bedroll", "Ruined shrine"], "a shrine in another land is not drawn here");
});

test("a way to a land not yet visited is drawn without that land's name", () => {
  const c = chartOf(base);
  const ways = c.marks.filter((m) => m.k === "way");
  assert.ok(ways.length >= 2);
  assert.ok(ways.every((m) => m.label === "A way on"));
  const d = chartOf({ ...base, visited: ["over", "castle"] });
  assert.ok(d.marks.some((m) => m.k === "way" && m.label === ZONES.castle.name));
  assert.ok(d.marks.some((m) => m.k === "way" && m.label === "A way on"));
});

test("the nine lands keep their order and names; unvisited ones are flagged, the current one is marked", () => {
  const c = chartOf({ ...base, zone: "kingdom", me: { x: 3000, z: 0, yaw: 1 }, visited: ["over"] });
  assert.deepEqual(c.lands.map((l) => l.id), ZONE_IDS);
  assert.equal(c.lands.filter((l) => l.id !== "mine" && l.id !== "burger").length, 9);
  assert.deepEqual(c.lands.slice(-2).map((l) => l.id), ["mine", "burger"], "the optional mine and Burger Land are appended without reordering the nine lands");
  assert.deepEqual(c.lands.filter((l) => l.visited).map((l) => l.id), ["over", "kingdom"]);
  assert.deepEqual(c.lands.filter((l) => l.here).map((l) => l.id), ["kingdom"]);
  for (const l of c.lands) assert.equal(l.name, ZONES[l.id].name);
  assert.deepEqual(c.me, { x: 0, z: 0, yaw: 1 }, "the player is placed in the land's own coordinates");
});

test("the objective is marked in this land, and only named by land when it is elsewhere", () => {
  const here = chartOf({ ...base, objective: { x: 50, z: 60, text: "Find Tanic" } });
  assert.deepEqual(here.marks.filter((m) => m.k === "goal"), [{ k: "goal", x: 50, z: 60, label: "Find Tanic" }]);
  assert.equal(here.goalElsewhere, null);
  const far = chartOf({ ...base, objective: { x: 3010, z: 0, text: "Reach Harrenvale" } });
  assert.equal(far.marks.filter((m) => m.k === "goal").length, 0);
  assert.equal(far.goalElsewhere, "a land not yet reached");
  assert.equal(chartOf({ ...base, visited: ["over", "kingdom"], objective: { x: 3010, z: 0, text: "x" } }).goalElsewhere, ZONES.kingdom.name);
});

test("companions in this land are marked; those elsewhere are listed, not placed", () => {
  const c = chartOf({ ...base, allies: [{ name: "Bryn", zone: "over", x: -20, z: 30 }, { name: "Odo", zone: "castle", x: 1200, z: 50 }] });
  assert.deepEqual(c.marks.filter((m) => m.k === "ally"), [{ k: "ally", x: -20, z: 30, label: "Bryn" }]);
  assert.deepEqual(c.alliesElsewhere, [{ name: "Odo", land: "another land" }]);
  assert.equal(chartOf(base).marks.filter((m) => m.k === "ally").length, 0);
});

test("everything drawn falls inside the picture, north up and +x (east) to the right", () => {
  for (const id of ZONE_IDS) {
    const b = ZONES[id].bounds;
    for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.maxZ], [b.minX, b.maxZ], [b.maxX, b.minZ]]) {
      const [px, py] = chartPoint(b, x, z, 300, 220);
      assert.ok(px >= 0 && px <= 300 && py >= 0 && py <= 220, `${id} ${x},${z} -> ${px},${py}`);
    }
  }
  const b = ZONES.kingdom.bounds;
  assert.ok(chartPoint(b, 0, 100, 300, 220)[1] < chartPoint(b, 0, -100, 300, 220)[1]);
  assert.ok(chartPoint(b, 100, 0, 300, 220)[0] > chartPoint(b, -100, 0, 300, 220)[0], "east (+x) draws to the right of west");
});

test("an objective reached through a door is named by its land, not marked at the door", () => {
  const p = PORTALS.find((x) => x.from === "over")!;
  const w = toWorld("over", p.x, p.z);
  const c = chartOf({ zone: "over", me: { x: 0, z: 0, yaw: 0 }, shrines: new Set(), visited: ["over", p.to], objective: { x: w.x, z: w.z, text: "Go on", land: p.to }, allies: [] });
  assert.equal(c.marks.some((m) => m.k === "goal"), false);
  assert.equal(c.goalElsewhere, ZONES[p.to].name);
});

test("survey reveals a circle in local metres, expands as the player walks, and is idempotent", () => {
  const survey: Discovery = {};
  const b = ZONES.kingdom.bounds;
  assert.equal(exploredPercent(decodeSurvey()), 0);
  assert.equal(revealSurvey(survey, "kingdom", 3010, 20), true);
  assert.equal(revealSurvey(survey, "kingdom", 3010, 20), false);
  const first = decodeSurvey(survey.kingdom);
  assert.equal(encodeSurvey(first), survey.kingdom);
  assert.equal(survey.kingdom!.length, 256);
  assert.ok(pointRevealed(first, b, 10, 20));
  assert.ok(pointRevealed(first, b, 30, 20));
  assert.ok(!pointRevealed(first, b, 32, 42), "the diagonal of the sample square is still fogged");
  assert.ok(!pointRevealed(first, b, 3010, 20), "point queries use local coordinates");
  assert.ok(exploredPercent(first) > 0);
  assert.equal(revealSurvey(survey, "kingdom", 3090, 90), true);
  assert.ok(exploredPercent(decodeSurvey(survey.kingdom)) > exploredPercent(first));
  assert.equal(survey.over, undefined);
});

test("survey gates people and shops, not the player, objective, or known navigation pins", () => {
  const survey: Discovery = {};
  const places = [
    { k: "npc", x: 3010, z: 20, label: "Local person" },
    { k: "shop", x: 3090, z: 90, label: "Distant store" },
  ] as const;
  const input = { ...base, zone: "kingdom" as const, me: { x: 3010, z: 20, yaw: 0 },
    places, objective: { x: 3100, z: 100, text: "Distant objective" } };
  const fresh = chartOf(input);
  assert.equal(fresh.explored, 0);
  assert.deepEqual(fresh.me, { x: 10, z: 20, yaw: 0 });
  assert.ok(fresh.marks.some((m) => m.k === "goal"));
  assert.ok(fresh.marks.some((m) => m.k === "way" && m.label === "A way on"));
  assert.ok(!fresh.marks.some((m) => m.k === "npc" || m.k === "shop"));
  revealSurvey(survey, "kingdom", 3010, 20);
  const nearby = chartOf({ ...input, survey: survey.kingdom });
  assert.deepEqual(nearby.marks.filter((m) => m.k === "npc"), [{ k: "npc", x: 10, z: 20, label: "Local person" }]);
  assert.ok(!nearby.marks.some((m) => m.k === "shop"));
  revealSurvey(survey, "kingdom", 3090, 90);
  assert.ok(chartOf({ ...input, survey: survey.kingdom }).marks.some((m) => m.k === "shop" && m.label === "Distant store"));
});

test("caves: a mouth is not on the map until its ground is surveyed, then named and dated only once entered", async () => {
  const { CAVES } = await import("./caves.ts");
  const fern = CAVES.find((c) => c.id === "cave_fernhollow")!;
  const unseen = chartOf(base);
  assert.ok(!unseen.marks.some((m) => m.k === "cave"), "no cave is drawn before its mouth is surveyed");
  assert.equal(unseen.caves.length, 0, "the journal is empty");
  assert.ok(!unseen.marks.some((m) => m.k === "way" && m.label === "A way on" && Math.hypot(m.x - fern.x, m.z - fern.z) < 6), "a cave is never a plain way on");
  const survey: Discovery = {};
  revealSurvey(survey, "over", toWorld("over", fern.x, fern.z).x, fern.z);
  const seen = chartOf({ ...base, survey: survey.over, surveys: survey });
  const mark = seen.marks.find((m) => m.k === "cave")!;
  assert.equal(mark.label, "A cave mouth · Beginner · Lv 1–3");
  assert.equal(mark.tier, "beginner");
  assert.deepEqual(seen.caves.map((c) => [c.id, c.name, c.entered, c.skulls]), [["cave_fernhollow", "An unexplored cave", false, 1]]);
  const been = chartOf({ ...base, survey: survey.over, surveys: survey, visited: ["over", "cave_fernhollow"] });
  assert.equal(been.marks.find((m) => m.k === "cave")!.label, "Fernhollow Burrow · Beginner · Lv 1–3");
  assert.equal(been.caves[0].land, ZONES.over.name);
  assert.ok(!been.lands.some((l) => l.id.startsWith("cave_")), "caves are not lands");
});

test("caves: a hidden mouth stays off the map even when its ground is surveyed, until it has been entered", async () => {
  const { CAVES } = await import("./caves.ts");
  const moss = CAVES.find((c) => c.id === "cave_mosshollow")!;
  assert.ok("hidden" in moss && moss.hidden);
  const survey: Discovery = {};
  revealSurvey(survey, "over", toWorld("over", moss.x, moss.z).x, moss.z);
  const seen = chartOf({ ...base, survey: survey.over, surveys: survey });
  assert.ok(!seen.caves.some((c) => c.id === moss.id));
  assert.ok(!seen.marks.some((m) => m.k === "cave" && Math.hypot(m.x - moss.x, m.z - moss.z) < 6));
  const been = chartOf({ ...base, survey: survey.over, surveys: survey, visited: ["over", moss.id] });
  assert.ok(been.caves.some((c) => c.id === moss.id && c.entered));
});

test("caves: the journal lists mouths surveyed in other lands, by their land", async () => {
  const { CAVES } = await import("./caves.ts");
  const hollow = CAVES.find((c) => c.id === "cave_sinkhole")!;
  const survey: Discovery = {};
  revealSurvey(survey, "kingdom", toWorld("kingdom", hollow.x, hollow.z).x, hollow.z);
  const c = chartOf({ ...base, surveys: survey });
  assert.deepEqual(c.caves.map((v) => [v.id, v.land]), [["cave_sinkhole", ZONES.kingdom.name]]);
  assert.ok(!c.marks.some((m) => m.k === "cave"), "it is listed, not drawn on another land's map");
});
