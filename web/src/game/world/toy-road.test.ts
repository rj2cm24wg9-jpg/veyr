import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { BENT, RUN, RUN_LENGTH, TOYS, trodden } = await import("./toy-road-line.ts");
const { TOY_KIT } = await import("./toy-road.ts");
const THREE = await import("three");
const { PULSE, living, seen } = await import("./warden-door.ts");
const { CREEPERS, GROVE, WATCHPOST } = await import("./warden-line.ts");
const { CASTLE_DOOR, PATH_MAIN, PATH_SHRINE } = await import("./layout.ts");
const { MOB_SPAWNS, NODE_DEFS, CACHE_DEFS } = await import("../data/world.ts");
const { distToPolyline } = await import("../engine/noise.ts");
const { readGlb } = await import("../engine/glbInfo.ts");

type P = { x: number; z: number };
const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const offRoad = (p: P) => Math.min(distToPolyline(p.x, p.z, PATH_MAIN), distToPolyline(p.x, p.z, PATH_SHRINE));

test("one unbroken root runs from Cookie's step into Bram's door", () => {
  assert.ok(gap(RUN[0], CASTLE_DOOR) < 8);
  const right = CREEPERS[2].pts[0]; // the root already lying along the right of his path
  assert.ok(gap(RUN[RUN.length - 1], right) < 0.8, "joins the root at the door");
  RUN.slice(1).forEach((p, i) => { assert.ok(p.s > RUN[i].s); assert.ok(gap(p, RUN[i]) < 2); });
  assert.ok(Math.abs(RUN_LENGTH / PULSE.gap - 3) < 0.5, "about three pulses on the road at once");
});

test("nothing solid stands on either road, by a spawn, or on what a quest or a gatherer needs", () => {
  const solid = [...TOYS, ...BENT.map((p) => ({ ...p, r: 0.35 * p.size }))];
  for (const p of solid) {
    assert.ok(offRoad(p) - p.r > 2.8, "the protected width of the road is clear");
    for (const [id, , x, z, zone] of MOB_SPAWNS) if (zone === "over") assert.ok(gap(p, { x, z }) > 2.5, id);
    for (const n of [...NODE_DEFS, ...CACHE_DEFS]) if (n.zone === "over" && n.x !== undefined && n.z !== undefined) assert.ok(gap(p, { x: n.x, z: n.z }) > 2, n.id);
    assert.ok(gap(p, { x: 8.6, z: 109.4 }) > 2.5, "room for the waystone at the fork"); // another branch's
    assert.ok(gap(p, WATCHPOST) > 3.5);
  }
  solid.forEach((p, i) => solid.slice(0, i).forEach((q) => assert.ok(gap(p, q) - p.r - q.r > 1.2, "room to walk between any two")));
});

test("the root keeps to one side of the road and never crosses it", () => {
  for (const p of RUN) assert.ok(offRoad(p) - p.r > 2.5, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
});

test("the last toy looks at Bram, and they are taken further the nearer they are to him", () => {
  const last = TOYS[TOYS.length - 1], d = gap(last, GROVE);
  assert.ok((Math.sin(last.yaw) * (GROVE.x - last.x) + Math.cos(last.yaw) * (GROVE.z - last.z)) / d > 0.97);
  TOYS.slice(1, 4).forEach((p, i) => assert.ok(p.sink > TOYS[i].sink && p.tip > TOYS[i].tip));
});

test("only the ground along the root is trodden bare", () => {
  assert.ok(trodden(RUN[20].x, RUN[20].z));
  assert.ok(!trodden(-8, 130, 3));
  assert.ok(!trodden(-3, 64, 3));
});

test("the kit ships with every toy the road asks for, inside the hero-prop budget", () => {
  const path = new URL("../../../public" + TOY_KIT, import.meta.url), raw = readFileSync(path);
  const json = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
  assert.deepEqual(json.nodes.map((n: { name: string }) => n.name).sort(), [...new Set(TOYS.map((p) => p.part))].sort());
  assert.ok(readGlb(path.pathname).tris <= 3000);
});

test("Low leaves out only what lies in the earth or faces it", () => {
  const box = (y: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, y, 0);
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(72).fill(1), 3));
    return living(g);
  };
  const count = (y: number) => seen(box(y), () => 0).getAttribute("position").count / 3;
  assert.equal(count(-2), 0, "buried");
  assert.equal(count(0.5), 10, "standing: all but its underside");
  assert.equal(count(4), 12, "overhead: whole");
});
