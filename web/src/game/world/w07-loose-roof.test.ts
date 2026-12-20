import assert from "node:assert/strict";
import test from "node:test";
import { ROOF_COOLDOWN_MS, ROOF_WARNING_MS, stepLooseRoof, type RoofState } from "./w07-loose-roof.ts";

const area = { minX: 0, maxX: 2, minZ: 1, maxZ: 4 };
const centre = { x: 1, z: 2 };
const edge = { x: 2, z: 2 };
const clear = { x: 2.01, z: 2 };
const ready: RoofState = { phase: "ready" };
const impactAt = 500 + ROOF_WARNING_MS;
const warning: RoofState = { phase: "warning", impactAt };

test("entering the footprint warns once and cannot damage on entry or during the tell", () => {
  assert.deepEqual(stepLooseRoof(ready, 500, area, clear), { state: ready });
  assert.deepEqual(stepLooseRoof(ready, 500, area, null), { state: ready });
  assert.deepEqual(stepLooseRoof(ready, 500, area, edge), { state: warning, event: { kind: "warn", impactAt } });
  assert.deepEqual(stepLooseRoof(warning, impactAt - 1, area, centre), { state: warning });
  assert.deepEqual(stepLooseRoof(warning, impactAt - 1, area, clear), { state: warning });
});

test("one impact lands at the deadline and missing or clearing the footprint avoids damage", () => {
  const state: RoofState = { phase: "cooldown", readyAt: impactAt + ROOF_COOLDOWN_MS };
  assert.deepEqual(stepLooseRoof(warning, impactAt, area, edge), { state, event: { kind: "impact", hit: true } });
  assert.deepEqual(stepLooseRoof(warning, impactAt, area, clear), { state, event: { kind: "impact", hit: false } });
  assert.deepEqual(stepLooseRoof(warning, impactAt, area, null), { state, event: { kind: "impact", hit: false } });
  assert.deepEqual(stepLooseRoof(state, impactAt, area, edge), { state });
});

test("late ticks resolve once and re-arm only after cooldown with the footprint clear", () => {
  const now = impactAt + 250;
  const readyAt = now + ROOF_COOLDOWN_MS;
  const state: RoofState = { phase: "cooldown", readyAt };
  assert.deepEqual(stepLooseRoof(warning, now, area, centre), { state, event: { kind: "impact", hit: true } });
  assert.deepEqual(stepLooseRoof(state, readyAt - 1, area, clear), { state });
  assert.deepEqual(stepLooseRoof(state, readyAt, area, centre), { state });
  assert.deepEqual(stepLooseRoof(state, readyAt + 1, area, clear), { state: ready });
  assert.equal(stepLooseRoof(ready, readyAt + 2, area, centre).event?.kind, "warn");
});
