import assert from "node:assert/strict";
import { test } from "node:test";
import { CUT_SIZE, cutLayer } from "./digTexture.ts";

const px = cutLayer(), n = CUT_SIZE, at = (x: number, y: number, c: number) => px[(((y + n) % n) * n + ((x + n) % n)) * 4 + c];

test("the cut-ground picture repeats without a join", () => {
  // stones and cracks: the step across the border is no larger than steps found inside
  for (const c of [0, 2]) {
    let inside = 0, across = 0;
    for (let a = 0; a < n; a++) {
      for (let b = 1; b < n; b++) inside = Math.max(inside, Math.abs(at(b, a, c) - at(b - 1, a, c)), Math.abs(at(a, b, c) - at(a, b - 1, c)));
      across = Math.max(across, Math.abs(at(0, a, c) - at(-1, a, c)), Math.abs(at(a, 0, c) - at(a, -1, c)));
    }
    assert.ok(across <= inside, `channel ${c}: ${across} across the border, ${inside} inside`);
  }
});

test("a wall shows both stones and earth, and faces of clearly different tone", () => {
  let stone = 0;
  const tones: number[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (at(x, y, 0) > 0.6 * 255) stone++;
    if (at(x, y, 2) > 0.3 * 255) tones.push(at(x, y, 3));
  }
  const share = stone / (n * n);
  assert.ok(share > 0.03 && share < 0.4, `stones cover ${(share * 100).toFixed(0)}%`);
  tones.sort((a, b) => a - b);
  assert.ok(tones[Math.floor(tones.length * 0.9)] - tones[Math.floor(tones.length * 0.1)] > 80, "light and dark faces stand apart");
});

test("faces fade to one value at a crack, so no hard step shows between them", () => {
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
    if (at(x, y, 2) <= 2) assert.ok(at(x, y, 3) < 80, `pixel ${x},${y} at a crack is ${at(x, y, 3)}`);
});
