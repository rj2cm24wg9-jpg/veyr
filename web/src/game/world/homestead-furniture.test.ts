import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILD } from "../systems/homestead.ts";
import { FURNITURE, furnitureGeometry, isFurniture, MADE_ON_LOW } from "./homestead-furniture.ts";

test("the chest and bench stand on the floor, inside what stops a walker, and stay cheap", () => {
  for (const kind of FURNITURE) {
    const geo = furnitureGeometry(kind);
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox!;
    const [, , width, depth] = BUILD[kind].collision![0];
    assert.ok(Math.abs(min.y) < 0.005, `${kind} stands on the floor: ${min.y}`);
    assert.ok(max.x - min.x > width - 0.15 && max.x - min.x < width + 0.05, `${kind} is as wide as it stops you: ${max.x - min.x}`);
    assert.ok(max.z - min.z > depth - 0.15 && max.z - min.z < depth + 0.05, `${kind} is as deep as it stops you: ${max.z - min.z}`);
    assert.ok(max.y < 1.1, `${kind} can be seen over: ${max.y}`);
    assert.ok(geo.attributes.position.count / 3 < 1000, `${kind} triangles: ${geo.attributes.position.count / 3}`);
  }
});

test("only the chest and bench are made furniture, and Low's full ones stay a small part of its triangles", () => {
  assert.ok(isFurniture("chest") && isFurniture("bench") && !isFurniture("bed") && !isFurniture("wall"));
  const full = FURNITURE.reduce((sum, kind) => sum + MADE_ON_LOW * furnitureGeometry(kind).attributes.position.count / 3, 0);
  assert.ok(full < 30_000, `${full} triangles`);
});
