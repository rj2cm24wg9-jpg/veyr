import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
const mill = read("./mill.ts");

test("the Hearthfen mill keeps its wheel to one draw and its place in the world", () => {
  assert.equal(mill.match(/new THREE\.Mesh\(/g)?.length, 1, "only the turning wheel is a mesh of its own; the rest is batched");
  assert.match(mill, /ctx\.col\.circle\(x, z, FOOT\)/);
  assert.match(mill, /const FOOT = 3\.4;/, "the collider is the one saves were made against");
  assert.match(read("./overworld.ts"), /towerMill\(ctx, M, MILL\.x, MILL\.z, MILL\.rot\)/);
  assert.match(mill, /MILL = \{ x: 168, z: -34, rot: 0\.6 \}/);
});

test("the Hearthfen mill is lit after dark: one door lantern for the light pool, and window halos no smaller than a cottage's", () => {
  assert.equal(mill.match(/ctx\.lamps\.push\(/g)?.length, 1, "the four pooled lights are shared with the village, so the mill asks for one");
  const cottage = Number(read("./village-kit.ts").match(/ctx\.glows\.push\(\{[^}]*size: ([\d.]+)/)?.[1]);
  const sizes = [...mill.matchAll(/ctx\.glows\.push\(\{[^}]*size: ([\d.]+)/g)].map((m) => Number(m[1]));
  assert.equal(sizes.length, 2, "windows and lantern");
  for (const s of sizes) assert.ok(s >= cottage, `halo ${s} against a cottage's ${cottage}`);
});
