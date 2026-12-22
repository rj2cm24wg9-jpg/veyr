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
