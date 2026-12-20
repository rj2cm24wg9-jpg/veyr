import assert from "node:assert/strict";
import test from "node:test";
import { toWorld } from "../data/zones.ts";
import { soloRouteMove, type MovePlayerTarget } from "./solo-route.ts";
import { beyondSealedGate, readCaveDepths, W05_GATES } from "./w05.ts";

const at = (z: number): MovePlayerTarget => ({ zone: "mine", ...toWorld("mine", 2, z) });

test("W12 route never inspects or moves a landing outside active solo play", async () => {
  const solo = { solo: true, zone: "mine", ready: true } as const;
  for (const [session, reason] of [
    [null, "solo-only"],
    [{ ...solo, solo: false }, "solo-only"],
    [{ ...solo, ready: false }, "not-ready"],
  ] as const) {
    const movePlayer = soloRouteMove({
      session: () => session,
      blocked: () => assert.fail("landing inspected"),
      move: async () => assert.fail("player moved"),
    });
    assert.deepEqual(await movePlayer(at(4)), { ok: false, reason });
  }
});

test("W12 route validates same-zone finite world coordinates and preserves W05 seals", async () => {
  let depths = readCaveDepths(undefined);
  const moved: MovePlayerTarget[] = [];
  const movePlayer = soloRouteMove({
    session: () => ({ solo: true, zone: "mine", ready: true }),
    blocked: ({ z }) => beyondSealedGate(z, depths),
    move: async (at) => { moved.push(at); return true; },
  });
  for (const target of [
    null, {}, { ...at(4), zone: "over" }, { ...at(4), zone: "__proto__" },
    { ...at(4), x: 2 }, { ...at(4), x: NaN }, { ...at(4), z: Infinity },
    { ...at(4), z: "4" }, at(0), at(100),
  ]) {
    assert.deepEqual(await movePlayer(target as MovePlayerTarget), { ok: false, reason: "invalid-target" });
  }
  const [upper, deep] = W05_GATES;
  assert.deepEqual(await movePlayer(at(upper.z)), { ok: false, reason: "blocked" });
  assert.deepEqual(await movePlayer(at(upper.z + 2)), { ok: false, reason: "blocked" });
  depths = { ...depths, upper: 0 };
  assert.deepEqual(await movePlayer(at(deep.z + 2)), { ok: false, reason: "blocked" });
  assert.deepEqual(moved, []);
  assert.deepEqual(await movePlayer(at(upper.z + 2)), { ok: true, at: at(upper.z + 2) });
  assert.deepEqual(moved, [at(upper.z + 2)]);
});

test("W12 route distinguishes a refused move from a local position write failure", async () => {
  const context = {
    session: () => ({ solo: true, zone: "mine", ready: true } as const),
    blocked: () => false,
  };
  assert.deepEqual(await soloRouteMove({ ...context, move: async () => false })(at(4)), { ok: false, reason: "not-ready" });
  assert.deepEqual(await soloRouteMove({ ...context, move: async () => { throw new Error("write failed"); } })(at(4)),
    { ok: false, reason: "save-failed" });
});
