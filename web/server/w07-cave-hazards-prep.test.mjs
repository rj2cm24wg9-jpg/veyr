// W07 proposals only. Each key represents one server-known cave cell.
import assert from "node:assert/strict";
import { test, after } from "node:test";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

function cave() {
  return {
    links: { spring: ["gate"], gate: ["pool"], pool: ["base", "shrine", "drain"],
      base: ["behindBase"], shrine: ["behindShrine"], drain: [], behindBase: [], behindShrine: [] },
    reserved: ["base", "shrine"], open: false, owner: "a",
  };
}

// Bounded breadth-first traversal, also used for the light and escape probes.
function reach(links, start, pass, radius = Infinity) {
  const seen = new Set();
  const queue = [[start, 0]];
  for (const [key, distance] of queue) {
    if (!Object.hasOwn(links, key) || seen.has(key) || !pass(key)) continue;
    seen.add(key);
    if (distance < radius) for (const next of links[key]) queue.push([next, distance + 1]);
  }
  return seen;
}

function barrier(c, actor, open) {
  if (actor !== c.owner || typeof open !== "boolean") throw Error("denied");
  return { ...c, open };
}
function field(c, kind, radius) {
  return reach(c.links, "spring", k => (c.open || k !== "gate") &&
    (kind === "light" || !c.reserved.includes(k)), radius);
}

test("dark beyond light radius, lit on its rim and occluded by a shut gate", () => {
  const c = barrier(cave(), "a", true);
  assert.deepEqual([...field(c, "light", 0)], ["spring"]);
  const lit = field(c, "light", 2);
  assert.ok(lit.has("pool") && !lit.has("drain"));
  assert.ok(!field(barrier(c, "a", false), "light", 5).has("pool"));
});

for (const kind of ["water", "lava"]) {
  test(kind + " obeys gate authority and cannot flow through a base or protected cell", () => {
    const c = cave();
    assert.throws(() => barrier(c, "b", true), /denied/);
    assert.deepEqual([...field(c, kind)], ["spring"]);
    const open = barrier(c, "a", true);
    assert.deepEqual([...field(open, kind)], ["spring", "gate", "pool", "drain"]);
    assert.throws(() => barrier(open, "b", false), /denied/);
    assert.deepEqual([...field(barrier(open, "a", false), kind)], ["spring"]);
  });
}
