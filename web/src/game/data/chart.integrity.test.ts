import { test } from "node:test";
import assert from "node:assert/strict";
import { chartOf, type ChartInput } from "./chart.ts";
import { PORTALS, SHRINES, ZONES, ZONE_IDS } from "./zones.ts";

const allShrineIds = new Set(SHRINES.map((s) => s.id));
const allVisited = ZONE_IDS.slice();

function inputFor(zone: (typeof ZONE_IDS)[number], extras: Partial<ChartInput> = {}): ChartInput {
  const b = ZONES[zone].bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  return { zone, me: { x: cx, z: cz, yaw: 0 }, shrines: allShrineIds, visited: allVisited, objective: null, allies: [], ...extras };
}

test("lands array contains every ZONE_ID exactly once with no duplicate ids", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    const ids = c.lands.map((l) => l.id);
    assert.deepEqual(ids, [...new Set(ids)], `duplicate land ids in zone ${id}`);
    for (const zid of ZONE_IDS) assert.ok(ids.includes(zid), `missing land ${zid} in zone ${id}`);
  }
});

test("exactly one land is marked 'here' and it matches the input zone", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    const hereList = c.lands.filter((l) => l.here);
    assert.equal(hereList.length, 1, `expected 1 here in ${id}`);
    assert.equal(hereList[0].id, id);
  }
});

test("every land has a non-empty name, a finite level, and visited is boolean", () => {
  const c = chartOf(inputFor("over"));
  for (const l of c.lands) {
    assert.ok(l.name.length > 0, `empty name for ${l.id}`);
    assert.ok(Number.isFinite(l.level), `non-finite level for ${l.id}`);
    assert.equal(typeof l.visited, "boolean");
  }
});

test("bounds are finite with min < max for every zone", () => {
  for (const id of ZONE_IDS) {
    const { bounds: b } = chartOf(inputFor(id));
    assert.ok(Number.isFinite(b.minX) && Number.isFinite(b.maxX), `non-finite X bounds in ${id}`);
    assert.ok(Number.isFinite(b.minZ) && Number.isFinite(b.maxZ), `non-finite Z bounds in ${id}`);
    assert.ok(b.minX < b.maxX, `minX >= maxX in ${id}`);
    assert.ok(b.minZ < b.maxZ, `minZ >= maxZ in ${id}`);
  }
});

test("me position is finite and clamped within bounds", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    const { me, bounds: b } = c;
    assert.ok(Number.isFinite(me.x) && Number.isFinite(me.z) && Number.isFinite(me.yaw), `non-finite me in ${id}`);
    assert.ok(me.x >= b.minX && me.x <= b.maxX, `me.x out of bounds in ${id}`);
    assert.ok(me.z >= b.minZ && me.z <= b.maxZ, `me.z out of bounds in ${id}`);
  }
});

test("all marks have a valid kind, finite in-bounds coordinates, and non-empty label", () => {
  const validKinds = new Set(["shrine", "way", "goal", "ally", "npc", "shop", "landmark"]);
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    for (const m of c.marks) {
      assert.ok(validKinds.has(m.k), `unknown mark kind '${m.k}' in ${id}`);
      assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z), `non-finite mark coords in ${id}`);
      assert.ok(m.x >= c.bounds.minX && m.x <= c.bounds.maxX, `mark x out of bounds in ${id}: ${m.label}`);
      assert.ok(m.z >= c.bounds.minZ && m.z <= c.bounds.maxZ, `mark z out of bounds in ${id}: ${m.label}`);
      assert.ok(m.label.length > 0, `empty label in ${id}`);
    }
  }
});

test("shrine mark labels resolve to SHRINES in that zone", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    const shrineMarks = c.marks.filter((m) => m.k === "shrine");
    const zoneShrineNames = new Set(SHRINES.filter((s) => s.zone === id).map((s) => s.name));
    for (const m of shrineMarks) {
      assert.ok(zoneShrineNames.has(m.label), `shrine mark '${m.label}' not in SHRINES for ${id}`);
    }
  }
});

test("named way marks resolve to an outgoing portal destination", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    const wayMarks = c.marks.filter((m) => m.k === "way");
    const portalDests = new Set(PORTALS.filter((p) => p.from === id).map((p) => p.to));
    for (const m of wayMarks) {
      // label is either "A way on" or the destination zone's name
      if (m.label !== "A way on") {
        const destNames = new Set([...portalDests].map((d) => ZONES[d].name));
        assert.ok(destNames.has(m.label), `way label '${m.label}' doesn't match any portal dest from ${id}`);
      }
    }
  }
});

test("explored is between 0 and 100 and survey is a string", () => {
  for (const id of ZONE_IDS) {
    const c = chartOf(inputFor(id));
    assert.equal(typeof c.survey, "string");
    assert.ok(c.explored >= 0 && c.explored <= 100, `explored ${c.explored} out of range in ${id}`);
  }
});

test("no objective/allies gives empty elsewhere fields; alliesElsewhere entries are non-empty", () => {
  const c = chartOf(inputFor("over", { objective: null, allies: [] }));
  assert.equal(c.goalElsewhere, null);
  assert.deepEqual(c.alliesElsewhere, []);
  const withAlly = chartOf(inputFor("over", { allies: [{ name: "Bryn", zone: "castle", x: 1200, z: 50 }] }));
  for (const a of withAlly.alliesElsewhere) {
    assert.ok(a.name.length > 0);
    assert.ok(a.land.length > 0);
  }
});

test("chartOf is deterministic: identical inputs yield identical outputs", () => {
  for (const id of ZONE_IDS) {
    const inp = inputFor(id);
    const a = chartOf(inp);
    const b = chartOf(inp);
    assert.deepEqual(a, b, `non-deterministic output for ${id}`);
  }
});
