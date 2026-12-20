import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { soloPortalSeed } from "../../net/solo-portal-seed.ts";
import { chartOf } from "../data/chart.ts";
import { revealSurvey, type Discovery } from "../data/discovery.ts";
import { PORTALS, REALM_BURGER_PORTALS, SOLO_BURGER_PORTALS, ZONES, firstPortalToward, toWorld } from "../data/zones.ts";
import { distToPolyline, smoothPath } from "../engine/noise.ts";
import { OPTIONAL_BOSSES } from "../systems/quests.ts";
import { BURGER_GATE, BURGER_PROTECTION, BURGER_RETURN, BURGER_TRACK, WAYFARERS_REST, burgerPlaceAt } from "./burgerPlaces.ts";

test("the two place names match Charlie's approval", () => {
  assert.deepEqual([WAYFARERS_REST, BURGER_GATE].map(({ name, nameApprovedBy }) => [name, nameApprovedBy]), [
    ["Wayfarer's Rest", "Charlie"],
    ["Barley Arch", "Charlie"],
  ]);
});

test("the sole playable Burger Land portal pair is out of Hearthfen and lands clear of both doors", () => {
  assert.deepEqual(PORTALS.filter((p) => p.from === "burger" || p.to === "burger"), SOLO_BURGER_PORTALS);
  const [entrance, exit] = SOLO_BURGER_PORTALS;
  assert.deepEqual([entrance.from, entrance.to, exit.from, exit.to], ["kingdom", "burger", "burger", "kingdom"]);
  assert.deepEqual([entrance.x, entrance.z], [BURGER_GATE.x, BURGER_GATE.z]);
  assert.deepEqual([exit.tx, exit.tz], [BURGER_RETURN.x, BURGER_RETURN.z]);
  assert.ok(Math.hypot(exit.tx - entrance.x, exit.tz - entrance.z) > entrance.r + 0.5);
  assert.ok(Math.hypot(entrance.tx - exit.x, entrance.tz - exit.z) > exit.r + 0.5);
  assert.ok(exit.z >= ZONES.burger.bounds.minZ + 6, "return door is inside the outdoor movement inset");
});

test("the Kingsroad turnout connects both places, with clearance for the anchor and return landing", () => {
  const track = smoothPath(BURGER_TRACK.points);
  const { anchor, corridor } = BURGER_PROTECTION;
  assert.equal(anchor.id, "portal:burger-land:entrance");
  assert.equal(anchor.portal, SOLO_BURGER_PORTALS[0].id);
  const b = ZONES.kingdom.bounds;
  assert.equal(corridor, BURGER_TRACK);
  assert.equal(burgerPlaceAt(...BURGER_TRACK.points[0]), undefined);
  for (const p of [WAYFARERS_REST, BURGER_GATE, BURGER_RETURN]) {
    assert.ok(distToPolyline(p.x, p.z, track) < 0.1);
  }
  assert.equal(burgerPlaceAt(WAYFARERS_REST.x, WAYFARERS_REST.z), WAYFARERS_REST);
  assert.equal(burgerPlaceAt(BURGER_RETURN.x, BURGER_RETURN.z), BURGER_GATE);
  assert.ok(BURGER_GATE.portalRadius < anchor.radius);
  assert.ok(Math.hypot(BURGER_RETURN.x - anchor.x, BURGER_RETURN.z - anchor.z) + corridor.clearance <= anchor.radius);
  for (const landing of BURGER_PROTECTION.landings) {
    const door = SOLO_BURGER_PORTALS.find((p) => p.from === landing.zone)!;
    assert.ok(Math.hypot(landing.x - door.x, landing.z - door.z) > door.r + landing.radius);
  }
  for (const [x, z, r] of [[anchor.x, anchor.z, anchor.radius], ...track.map(([x, z]) => [x, z, corridor.clearance])]) {
    assert.ok(x - r > b.minX && x + r < b.maxX && z - r > b.minZ && z + r < b.maxZ);
  }
});

test("Stevie's optional objective routes through the Green Gate and the named map marks follow the new route", () => {
  assert.ok(OPTIONAL_BOSSES.includes("stevie"));
  assert.equal(firstPortalToward("over", "burger")?.id, "over_kingdom");
  assert.equal(firstPortalToward("kingdom", "burger")?.id, "kingdom_burger");
  assert.equal(firstPortalToward("burger", "over")?.id, "burger_kingdom");
  assert.equal(firstPortalToward("burger", "burger"), undefined);
  const survey: Discovery = {};
  for (const p of [WAYFARERS_REST, BURGER_GATE]) revealSurvey(survey, "kingdom", toWorld("kingdom", p.x, p.z).x, p.z);
  const chart = (zone: "over" | "kingdom" | "burger", ink?: string) => chartOf({
    zone, me: { ...toWorld(zone, 0, 0), yaw: 0 }, shrines: new Set(), visited: ["burger"], allies: [], objective: null, survey: ink,
  });
  assert.ok(!chart("over").marks.some((m) => m.label.includes("Burger Land")));
  assert.ok(!chart("kingdom").marks.some((m) => m.k === "place"));
  assert.ok(chart("kingdom", survey.kingdom).marks.some((m) => m.k === "place" && m.label === WAYFARERS_REST.name));
  assert.ok(chart("kingdom", survey.kingdom).marks.some((m) => m.k === "way" && m.label === "Barley Arch · Burger Land" && m.x === BURGER_GATE.x && m.z === BURGER_GATE.z));
  assert.ok(chart("burger").marks.some((m) => m.k === "way" && m.label === BURGER_GATE.name));
});

test("the local portal overlay replaces the old rows and is idempotent without touching unrelated rows", async () => {
  const db = new PGlite();
  try {
    await db.exec("create table vm_portals (id text primary key, from_zone text, x real, z real, r real, to_zone text, tx real, tz real, flag text)");
    for (const id of [...REALM_BURGER_PORTALS.map((p) => p.id), "over_kingdom"]) {
      await db.query("insert into vm_portals (id) values ($1)", [id]);
    }
    await db.exec(soloPortalSeed);
    await db.exec(soloPortalSeed);
    const { rows } = await db.query("select id, from_zone, x, z, to_zone, tx, tz from vm_portals order by id");
    assert.deepEqual(rows, [
      ...[...SOLO_BURGER_PORTALS].reverse().map((p) => ({
        id: p.id, from_zone: p.from, ...toWorld(p.from, p.x, p.z), to_zone: p.to, tx: toWorld(p.to, p.tx, p.tz).x, tz: p.tz,
      })),
      { id: "over_kingdom", from_zone: null, x: null, z: null, to_zone: null, tx: null, tz: null },
    ]);
  } finally {
    await db.close();
  }
});
