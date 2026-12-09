// Background villagers: where they gather, what they cost, and that the baked bodies are sound.
//   node --experimental-strip-types --test src/game/play/crowd.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { CROWD_BUDGET, crowdSpots } from "./crowd.ts";
import { FRAMES, ROWS, bakeCostume, type Costume } from "../engine/crowd.ts";

const stops = [
  { x: 4.6, z: -4.2, wait: 20 }, { x: 4.8, z: -6.4, wait: 6 }, { x: -6.2, z: 9.5, wait: 14 }, { x: -6.6, z: 12.2, wait: 8 },
  { x: 9.4, z: 7.4, wait: 18 }, { x: 8.3, z: 4.2, wait: 4 }, { x: 25, z: -1.5, wait: 6 }, { x: 8.5, z: 1.2, wait: 3 },
];

test("spots come from places people linger, spaced apart, within the tier's budget", () => {
  for (const tier of ["low", "medium", "high"] as const) {
    const total = CROWD_BUDGET[tier].people;
    const spots = crowdSpots(stops, total);
    assert.ok(spots.length > 0);
    assert.ok(spots.reduce((a, s) => a + s.n, 0) <= total, tier);
    for (const s of spots) assert.ok(stops.some((p) => p.x === s.x && p.z === s.z && p.wait >= 6), "a spot is a stop where someone waits");
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) >= 7);
  }
});

test("the budget falls with the tier and Low draws the fewest costumes", () => {
  assert.ok(CROWD_BUDGET.low.people < CROWD_BUDGET.medium.people && CROWD_BUDGET.medium.people < CROWD_BUDGET.high.people);
  assert.ok(CROWD_BUDGET.low.costumes <= CROWD_BUDGET.medium.costumes);
});

test("no stops, no crowd", () => assert.deepEqual(crowdSpots([], 16), []));

const base: Costume = { skin: 0xd8b8a0, hair: 0x333333, top: 0x886644, bottom: 0x444444, boots: 0x222222, cut: "tunic", height: 1.75 };

test("baked bodies are light, human-sized and animated", () => {
  for (const cut of ["tunic", "dress", "cloak"] as const) {
    const b = bakeCostume({ ...base, cut, hat: cut === "tunic" ? "straw" : undefined });
    assert.ok(b.triangles >= 500 && b.triangles <= 1000, `${cut} ${b.triangles} triangles`);
    const n = b.geometry.getAttribute("position").count;
    assert.ok(n <= 4096);
    const data = b.vat.image.data as Float32Array;
    assert.equal(data.length, n * ROWS * 4);
    assert.ok(data.every(Number.isFinite));
    // the head is about 1.75 m up (7.5 heads tall), the body about half a metre wide
    let top = 0, minX = 9, maxX = -9;
    for (let i = 0; i < n; i++) { const y = data[i * 4 + 1], x = data[i * 4]; top = Math.max(top, y); minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
    assert.ok(top > 1.65 && top < 1.85, `${cut} top ${top}`);
    assert.ok(maxX - minX > 0.4 && maxX - minX < 0.8, `${cut} width ${maxX - minX}`);
    // walking moves the legs; idle barely moves
    const diff = (r0: number, r1: number) => { let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, Math.abs(data[(r0 * n + i) * 4 + 2] - data[(r1 * n + i) * 4 + 2])); return d; };
    assert.ok(diff(FRAMES, FRAMES + FRAMES / 4) > 0.1, "walk swings the limbs");
    assert.ok(diff(0, FRAMES / 4) < 0.05, "idle is a breath, not a stride");
  }
});
