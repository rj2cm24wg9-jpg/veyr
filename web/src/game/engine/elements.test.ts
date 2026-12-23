import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ElementsVisuals } from "./elements.ts";

function ys(v: ElementsVisuals): number[] {
  const pos = v.points.geometry.getAttribute("position") as THREE.BufferAttribute;
  return Array.from({ length: pos.count }, (_, i) => pos.getY(i));
}

test("expired element particles are hidden, not left glowing at the target", () => {
  const v = new ElementsVisuals();
  v.cast("Fireball", new THREE.Vector3(0, 1, 0), new THREE.Vector3(3, 1, 0));
  v.update(0.01);
  assert.ok(ys(v).some((y) => Math.abs(y - 1) < 0.2), "live particles are drawn along the cast");
  v.update(10);
  assert.ok(ys(v).every((y) => y < -100), `expired particles must be hidden, got ys ${ys(v).slice(0, 20)}`);
});
