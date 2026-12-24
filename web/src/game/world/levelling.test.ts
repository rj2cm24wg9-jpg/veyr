import assert from "node:assert/strict";
import { test } from "node:test";
import { DigField, type Cell } from "./digField.ts";
import { toCut, toFill, toTamp } from "./levelling.ts";

const bounds = { minX: -112, maxX: 236, minZ: -72, maxZ: 212 };
const EYE = 1.72, X = 40.5, Z = 60.5;
const all = () => true;

/** Turns about on one spot, cutting, beating and filling until there is nothing left to do. */
function work(f: DigField, level: number, feet: number, can: (c: Cell) => boolean = all) {
  const cut: Cell[] = [], beaten: Cell[] = [], filled: Cell[] = [], eye = [X, feet + EYE, Z] as const;
  for (let idle = 0, turn = 0; idle < 16; turn++) {
    const a = turn * Math.PI / 8, dir = [Math.sin(a) * 0.8, -0.6, Math.cos(a) * 0.8];
    let any = false;
    for (let n = 0; n < 60; n++) {
      const c = toCut(f, eye, dir, level, can), t = c ? null : toTamp(f, eye, dir, level, can), g = c || t ? null : toFill(f, eye, dir, level, can);
      if (c && can(c.cell)) { assert.ok(f.dig(c.cell), `cut ${c.cell}`); cut.push(c.cell); }
      else if (t) { assert.ok(f.tamp(t.cell), `beat ${t.cell}`); beaten.push(t.cell); }
      else if (g) { assert.ok(f.place(g, "soil"), `fill ${g}`); filled.push(g); }
      else break;
      any = true;
    }
    idle = any ? 0 : idle + 1;
  }
  return { cut, beaten, filled };
}
const round = (r: number) => { const out: [number, number][] = []; for (let i = Math.floor(X - r); i <= X + r; i++) for (let l = Math.floor(Z - r); l <= Z + r; l++) if (Math.hypot(i + 0.5 - X, l + 0.5 - Z) <= r) out.push([i, l]); return out; };

test("a slope is worked into a flat terrace without moving a step", () => {
  for (const slope of [0.15, 0.4, 0.7]) for (const lift of [0, 0.3, 0.5, 0.8]) {
    const height = (x: number, z: number) => 10 + lift + (x - X) * slope + Math.sin(z) * 0.15, f = new DigField(height, bounds, () => null, 3), feet = height(X, Z), level = Math.round(feet);
    const { cut, filled } = work(f, level, feet);
    // nothing that belongs is cut, and nothing is piled above the level
    assert.ok(cut.every(([, j]) => j >= level) && filled.every(([, j]) => j < level));
    const off = round(2.2).map(([i, l]) => Math.round((f.floor(i + 0.5, level + 0.5, l + 0.5) - level) * 100) / 100).filter((d) => Math.abs(d) > 0.1);
    assert.deepEqual(off, [], `slope ${slope}, standing at ${feet.toFixed(2)}`);
    assert.ok(cut.length || slope < 0.4);
  }
});

test("what is taken is what the eye can see, from the top down, and never through another block", () => {
  const f = new DigField(() => 10, bounds, () => null, 3), eye = [X, 10 + EYE, Z] as const, ahead = [0, -0.4, 0.9];
  // a wall two blocks thick and three high, two metres in front
  for (let i = 38; i <= 42; i++) for (const l of [62, 63]) for (let j = 10; j < 13; j++) assert.ok(f.place([i, j, l], "stone"));
  const first = toCut(f, eye, ahead, 10, all)!;
  assert.deepEqual([first.cell[0], first.cell[2]], [40, 62], "the nearest column of it");
  assert.equal(first.cell[1], 12, "its top");
  assert.ok(first.before && !f.solid(...first.before));
  const seen = f.aim(eye, first.cell.map((v, k) => (v + first.before![k]) / 2 + 0.5 - eye[k]), 4)!;
  assert.deepEqual(seen.cell, first.cell);
  // facing away there is nothing to do
  assert.equal(toCut(f, eye, [0, -0.4, -0.9], 10, all), null);
  assert.equal(toFill(f, eye, [0, -0.4, -0.9], 10, all), null);
  // a block that may not be dug is passed over, and named only when there is nothing else
  assert.notDeepEqual(toCut(f, eye, ahead, 10, (c) => c[0] !== 40)!.cell[0], 40);
  assert.deepEqual(toCut(f, eye, ahead, 10, () => false)!.cell, first.cell);
});

test("a hole is filled from its floor up, and one without a bottom in reach is bridged from its walls", () => {
  const f = new DigField(() => 10, bounds, () => null, 3), eye = [X, 10 + EYE, Z] as const, ahead = [0, -0.7, 0.7];
  for (const j of [9, 8]) f.dig([40, j, 62]);
  assert.deepEqual(toFill(f, eye, ahead, 10, all), [40, 8, 62]);
  f.place([40, 8, 62], "soil");
  assert.deepEqual(toFill(f, eye, ahead, 10, all), [40, 9, 62]);
  f.place([40, 9, 62], "soil");
  assert.equal(toFill(f, eye, ahead, 10, all), null);
  for (let i = 38; i <= 42; i++) for (let l = 62; l <= 66; l++) for (let j = 9; j > -4; j--) f.dig([i, j, l]);
  const bridge = toFill(f, eye, ahead, 10, all)!;
  assert.ok(bridge[1] >= 2 && !f.solid(bridge[0], bridge[1] - 1, bridge[2]), `${bridge}`);
});

test("turf beaten flat keeps its earth and can be told from grass", () => {
  const f = new DigField(() => 10.3, bounds, () => null, 3), c: Cell = [40, 9, 62];
  assert.equal(f.floor(40.5, 11, 62.5), 10.3);
  assert.equal(f.lawn(...c), true);
  const was = f.matter(...c);
  assert.equal(f.tamp(c), was);
  assert.equal(f.matter(...c), was, "the same earth");
  assert.equal(f.floor(40.5, 11, 62.5), 10);
  assert.equal(f.lawn(...c), false);
  assert.equal(f.tamp(c), null, "once is enough");
  assert.equal(f.tamp([40, 8, 63]), null, "only what grass grows on");
  const g = new DigField(() => 10.3, bounds, () => "No.", 3);
  assert.equal(g.tamp(c), null, "and not where nobody may dig");
});
