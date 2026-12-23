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

const { CLAWS, CREEPERS, DOOR, FOOT, GROVE, TRAIL, WAKE_IN, WAKE_S, WATCHPOST, barren, toShrine, within } = await import("./warden-line.ts");
const THREE = await import("three");
const { WARDEN_KIT, nearestFirst, reached, waking } = await import("./warden-door.ts");
const { PATH_MAIN, PATH_SHRINE } = await import("./layout.ts");
const { BOSSES } = await import("../data/bosses.ts");
const { MOB_SPAWNS } = await import("../data/world.ts");
const { distToPolyline } = await import("../engine/noise.ts");
const { readGlb } = await import("../engine/glbInfo.ts");

test("the ring lies where Bram wakes, by the game's own rule", () => {
  const game = readFileSync(new URL("../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes(`Math.hypot(q.x - A.x, q.z - A.z) < A.r - ${WAKE_IN};`), "Game.ts still wakes a boss this far inside its ring");
  assert.deepEqual([GROVE.x, GROVE.z, GROVE.r], [BOSSES.bram.x, BOSSES.bram.z, BOSSES.bram.r - WAKE_IN]);
  for (const c of CREEPERS.slice(0, 2)) for (const p of c.pts) assert.ok(Math.abs(within(p.x, p.z)) < 0.5);
  for (let s = 0; s < WAKE_S - 0.1; s += 0.5) assert.ok(within(toShrine(s).x, toShrine(s).z) < 0, `safe at ${s}`);
  assert.ok(within(toShrine(WAKE_S + 1).x, toShrine(WAKE_S + 1).z) > 0);
});

test("nothing solid stands inside the fight, in the way in, or shuts anyone in", () => {
  const feet = [-1, 1].map((u) => ({ x: DOOR.x + Math.cos(DOOR.yaw) * u * (FOOT + 0.15), z: DOOR.z - Math.sin(DOOR.yaw) * u * (FOOT + 0.15) }));
  // the fight reaches a stride and a half past his ring (bosses/bram.ts, inRing)
  for (const p of [...feet, ...CLAWS, WATCHPOST]) assert.ok(Math.hypot(p.x - GROVE.x, p.z - GROVE.z) > BOSSES.bram.r + 1.2, "outside the fight");
  assert.ok(within(TRAIL.x, TRAIL.z) < -5 && distToPolyline(TRAIL.x, TRAIL.z, PATH_SHRINE) - 0.15 > 2.8, "the trail sign too");
  assert.ok(CREEPERS.every((c) => c.pts.every((p) => Math.hypot(p.x - TRAIL.x, p.z - TRAIL.z) > p.r + 0.5)) && Math.hypot(WATCHPOST.x - TRAIL.x, WATCHPOST.z - TRAIL.z) > 3, "clear of the roots and the watch-post");
  assert.ok(Math.sin(TRAIL.yaw) * (GROVE.x - TRAIL.x) + Math.cos(TRAIL.yaw) * (GROVE.z - TRAIL.z) > 0, "and it faces whoever comes from him");
  for (const p of feet) assert.ok(distToPolyline(p.x, p.z, PATH_SHRINE) - 0.75 > 2.8, "the protected width of the path is clear");
  assert.ok(distToPolyline(WATCHPOST.x, WATCHPOST.z, PATH_SHRINE) > 4);
  const solid = [...feet.map((p) => ({ ...p, r: 0.75 })), ...CLAWS.map((p) => ({ x: p.x, z: p.z, r: 0.35 * p.size }))];
  solid.forEach((p, i) => solid.slice(0, i).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) - p.r - q.r > 1.8, "room to run out between any two")));
  for (const p of [...solid, WATCHPOST]) assert.ok(distToPolyline(p.x, p.z, PATH_MAIN) > 5);
});

test("the watch-post is safe ground", () => {
  assert.ok(within(WATCHPOST.x, WATCHPOST.z) < -8);
  for (const [id, kind, x, z, zone] of MOB_SPAWNS) if (zone === "over" && !["deer", "rabbit"].includes(kind)) assert.ok(Math.hypot(x - WATCHPOST.x, z - WATCHPOST.z) > 13, id);
});

test("nothing small grows on the turned earth, and Low clears a little more", () => {
  assert.ok(barren(GROVE.x + 3, GROVE.z));
  assert.ok(!barren(GROVE.x, GROVE.z + 11));
  assert.ok(barren(GROVE.x, GROVE.z + 11, 4.5));
  assert.ok(!barren(4, 90, 4.5));
});

test("the sap is dull from the fork and awake at the door", () => {
  assert.equal(waking(WAKE_S), 0);
  assert.equal(waking(8), 1);
});

test("the kit ships with every part the scene asks for, inside the hero-prop budget", () => {
  const path = new URL("../../../public" + WARDEN_KIT, import.meta.url), raw = readFileSync(path);
  const json = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
  assert.deepEqual(json.nodes.map((n: { name: string }) => n.name).sort(), ["claw", "claw_sap", "door", "door_sap", "post", "post_lit"]);
  assert.ok(readGlb(path.pathname).tris <= 3000);
});

test("Low: from anywhere, only what lies beyond reach of the eye is left out, and in the glade that is something", () => {
  const pos: number[] = [];
  for (let i = 0; i < 120; i++) { const x = GROVE.x - ((i * 37) % 120), z = GROVE.z - ((i * 11) % 30); pos.push(x, 0, z, x + 0.2, 0, z, x, 0, z + 0.2); }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  nearestFirst(g);
  for (const [x, z] of [[GROVE.x, GROVE.z], [GROVE.x - 40, GROVE.z], [GROVE.x - 110, GROVE.z]]) {
    const n = reached(g, x, z), left = [...g.index!.array].slice(n);
    for (const v of left) assert.ok(Math.hypot(pos[v * 3] - x, pos[v * 3 + 2] - z) > 44);
    if (x === GROVE.x) assert.ok(left.length > 0 && n > 0);
  }
});
