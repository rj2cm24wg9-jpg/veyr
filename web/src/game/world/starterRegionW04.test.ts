import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { PORTALS } from "../data/zones.ts";

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (context.parentURL?.endsWith("/world/layout.ts") && specifier === "../engine/noise") {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});
const { distanceToRoute, isOnProtectedRoute, nearestProtectedRoute, PROTECTED_ROUTES, STARTER_ANCHORS, validateStarterRegionIntegrity } =
  await import("./starterRegionW04.ts");
hook.deregister();

test("proposed corridors cover Hearthfen, the Kingsroad, Harrenvale gates and quarry access in local coordinates", () => {
  for (const anchor of STARTER_ANCHORS) assert.ok(isOnProtectedRoute(anchor.x, anchor.z, anchor.zone), anchor.id);
  assert.equal(nearestProtectedRoute(56, 55)?.route.id, "east-quarry-track");
  assert.equal(nearestProtectedRoute(1.5, -22, "over")?.distance, 0);
  assert.equal(isOnProtectedRoute(-120, 150, "kingdom"), false);
  assert.equal(nearestProtectedRoute(3111, 60), null);
  assert.equal(nearestProtectedRoute(NaN, 60), null);
});

test("point-to-corridor distance projects onto segments and clamps to their ends", () => {
  const segment = [[0, 0], [10, 0]] as const;
  assert.equal(distanceToRoute(5, 3, segment), 3);
  assert.equal(distanceToRoute(13, 4, segment), 5);
  assert.equal(distanceToRoute(0, 5, [[0, 0]]), 5);
  assert.equal(distanceToRoute(0, 0, []), Infinity);
  assert.equal(nearestProtectedRoute(56, 55)?.centerDistance, 0);
});

test("Lanternvein uses the existing timber entrance and keeps the whole entry radius clear", () => {
  const portal = PORTALS.find((p) => p.id === "kingdom_mine")!;
  const anchor = STARTER_ANCHORS.find((p) => p.id === portal.id)!;
  assert.deepEqual([anchor.x, anchor.z, anchor.zone], [111, 60, "kingdom"]);
  assert.equal(anchor.clearance, portal.r);
  for (const [dx, dz] of [[-portal.r, 0], [portal.r, 0], [0, portal.r], [0, -portal.r]]) {
    assert.ok(isOnProtectedRoute(anchor.x + dx, anchor.z + dz));
  }
  assert.deepEqual(validateStarterRegionIntegrity(), []);
});

test("integrity reports obstructed approaches, misplaced anchors and malformed corridors", () => {
  const anchor = STARTER_ANCHORS.find((a) => a.id === "kingdom_mine")!;
  const route = PROTECTED_ROUTES.find((r) => r.id === anchor.route)!;
  assert.deepEqual(validateStarterRegionIntegrity({
    anchors: [{ ...anchor, id: "too-close", x: anchor.x + 2 }, { ...anchor, id: "outside", x: 161 }],
    routes: [route, { ...route, id: "empty", points: [] }],
    obstacles: [{ ...anchor, id: "blocked-mouth", radius: 0.25 }],
  }), ["empty: invalid corridor", "too-close: insufficient lanternvein-approach clearance", "outside: outside kingdom bounds", "blocked-mouth: obstructs lanternvein-approach"]);
});
