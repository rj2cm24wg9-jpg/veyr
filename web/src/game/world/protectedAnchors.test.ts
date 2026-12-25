import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOSSES } from "../data/bosses.ts";
import { QUESTS } from "../data/quests.ts";
import { PORTALS, SHRINES } from "../data/zones.ts";
import { BURGER_GATE } from "./burgerPlaces.ts";
import { BELL, CASTLE_DOOR, DUN, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, SPAWN } from "./layout.ts";
import {
  BOSS_ARENA_ANCHORS, PORTAL_ANCHORS, PROTECTED_ANCHORS, QUEST_SITE_ANCHORS, ROUTE_ANCHORS,
  SITE_ANCHORS, bossArenaAnchorsAt, protectedAnchorsAt, type AnchorPoint,
} from "./protectedAnchors.ts";

test("one zone-local anchor represents each authored boss arena", () => {
  assert.equal(BOSS_ARENA_ANCHORS.length, Object.keys(BOSSES).length);
  assert.equal(new Set(BOSS_ARENA_ANCHORS.map(({ id }) => id)).size, BOSS_ARENA_ANCHORS.length);
  for (const { id, zone, x, z, r } of Object.values(BOSSES)) {
    assert.deepEqual(bossArenaAnchorsAt({ zone, x, z }), [
      { id: `boss:${id}`, kind: "boss-arena", zone, x, z, radius: r },
    ]);
  }
});

test("the arena boundary is inclusive, does not use combat reach, and is zone-local", () => {
  const { zone, x, z, r } = BOSSES.cookie;
  assert.deepEqual(bossArenaAnchorsAt({ zone, x: x + r, z }).map(({ id }) => id), ["boss:cookie"]);
  assert.deepEqual(bossArenaAnchorsAt({ zone, x: x + r + 0.01, z }), []);
  assert.deepEqual(bossArenaAnchorsAt({ zone: "over", x, z }), []);
});

const matches = (id: string, point: AnchorPoint) => protectedAnchorsAt(point).some((anchor) => anchor.id === id);

test("settlements and castle locations keep their authored points and zone offsets", () => {
  assert.ok(matches("settlement:hearthfen", { zone: "over", ...BELL }));
  for (const id of ["harrenvale", "lodge", "drear", "caldus"]) {
    const shrine = SHRINES.find((s) => s.id === id)!;
    assert.ok(matches(`settlement:${id}`, shrine));
  }
  assert.ok(matches("castle:cookie:door", { zone: "over", ...CASTLE_DOOR }));
  assert.ok(matches("castle:cookie:interior", { zone: "castle", x: 0, z: DUN.entry.z }));
  assert.ok(!matches("castle:cookie:interior", { zone: "castle", ...DUN.entry }));
  assert.ok(!matches("settlement:hearthfen", { zone: "over", x: BELL.x + 0.01, z: BELL.z }));
});

test("spawn points cover the starting position and each shrine without adding a radius", () => {
  assert.equal(SITE_ANCHORS.filter((a) => a.kind === "spawn").length, 1 + SHRINES.length);
  assert.ok(matches("spawn:new-character", { zone: "over", ...SPAWN }));
  assert.ok(!matches("spawn:new-character", { zone: "kingdom", ...SPAWN }));
  for (const shrine of SHRINES) {
    assert.ok(matches(`spawn:shrine:${shrine.id}`, shrine));
    assert.ok(!matches(`spawn:shrine:${shrine.id}`, { ...shrine, z: shrine.z + 0.01 }));
  }
});

test("quest-site bounds come from coordinate-based reaches, not whole-zone goals", () => {
  const expects = QUESTS.flatMap((quest) => quest.steps.flatMap((step, index) =>
    step.k === "reach" && step.zone !== undefined && step.x !== undefined && step.z !== undefined
      ? [{ id: `quest:${quest.id}:${index}`, kind: "quest-site", zone: step.zone, x: step.x, z: step.z, radius: step.r ?? 10 }]
      : []));
  assert.deepEqual(QUEST_SITE_ANCHORS, expects);
  const [a] = QUEST_SITE_ANCHORS;
  assert.ok(matches(a.id, { ...a, x: a.x + a.radius }));
  assert.ok(!matches(a.id, { ...a, x: a.x + a.radius + 0.01 }));
});

test("each portal preserves the source trigger and destination point, with a stable Burger Land entrance ID", () => {
  assert.equal(PORTAL_ANCHORS.length, 2 * PORTALS.length);
  for (const portal of PORTALS) {
    const id = portal.id === "kingdom_burger" ? "portal:burger-land:entrance" : `portal:${portal.id}:entrance`;
    assert.ok(matches(id, { zone: portal.from, x: portal.x, z: portal.z }));
    const arrival = `portal:${portal.id}:arrival`;
    assert.ok(matches(arrival, { zone: portal.to, x: portal.tx, z: portal.tz }));
    assert.ok(!matches(arrival, { zone: portal.to, x: portal.tx, z: portal.tz + 0.01 }));
  }
  const gate = "portal:burger-land:entrance";
  assert.ok(matches(gate, { zone: "kingdom", ...BURGER_GATE }));
  const gateAnchor = PORTAL_ANCHORS.find(({ id }) => id === gate);
  assert.ok(gateAnchor && "radius" in gateAnchor && gateAnchor.radius === BURGER_GATE.portalRadius);
  assert.ok(matches(gate, { zone: "kingdom", ...BURGER_GATE, x: BURGER_GATE.x + 3.19 }));
  assert.ok(!matches(gate, { zone: "kingdom", ...BURGER_GATE, x: BURGER_GATE.x + 3.21 }));
  assert.ok(!matches(gate, { zone: "over", ...BURGER_GATE }));
});

test("route corridors follow every authored polyline and stop at a rounded edge", () => {
  assert.deepEqual(ROUTE_ANCHORS.map(({ points }) => points), [PATH_MAIN, PATH_EAST, PATH_CAMP, PATH_SHRINE, [[0, 124], [0, 132], [0, 140]]]);
  for (const { id, zone, points } of ROUTE_ANCHORS) {
    for (const [x, z] of points) assert.ok(matches(id, { zone, x, z }));
  }
  const [a] = ROUTE_ANCHORS;
  assert.ok(matches(a.id, { zone: "over", x: 1.5, z: -43.4 }));
  assert.ok(!matches(a.id, { zone: "over", x: 1.5, z: -43.41 }));
  assert.ok(!matches(a.id, { zone: "kingdom", x: 1.5, z: -40 }));
});

test("survey anchor IDs are unique across all kinds", () => {
  assert.equal(new Set(PROTECTED_ANCHORS.map(({ id }) => id)).size, PROTECTED_ANCHORS.length);
});

test("no prop of MESHY-ENV-01 stands in the middle of a boss arena: a tree on the shrine's altar once hid Bram's whole introduction", () => {
  const placed = [...readFileSync(new URL("./meshy-env01.ts", import.meta.url), "utf8").matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+)/g)].map(([, x, z]) => ({ x: +x, z: +z }));
  assert.ok(placed.length > 30, `${placed.length} placements read`);
  for (const a of BOSS_ARENA_ANCHORS.filter((b) => b.zone === "over")) for (const p of placed) assert.ok(Math.hypot(p.x - a.x, p.z - a.z) > 4, `${a.id} ${JSON.stringify(p)}`);
});
