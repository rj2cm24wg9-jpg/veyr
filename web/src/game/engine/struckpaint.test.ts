import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { StruckPaint } from "./struckpaint.ts";

test("a struck foe brightens, keeps the difference between its parts, and gets its own colours back", () => {
  const skin = new THREE.MeshLambertMaterial({ color: 0x886644 }), cloth = new THREE.MeshLambertMaterial({ color: 0x222233 });
  const paint = new StruckPaint([skin, cloth]);
  const was = [skin.color.getHex(), cloth.color.getHex()];
  for (const k of [1, 0.6, 0.2]) paint.set(k, 0xffc890, 2.6);
  paint.set(1, 0xffc890, 2.6);
  assert.ok(skin.color.r > 1.5 * new THREE.Color(was[0]).r);
  assert.ok(skin.color.r > 3 * cloth.color.r, "still two materials, not one flat shape");
  paint.set(0);
  assert.deepEqual([skin.color.getHex(), cloth.color.getHex()], was);
  assert.equal(skin.emissive.getHex(), 0);
  assert.equal(skin.emissiveIntensity, 0);
});
