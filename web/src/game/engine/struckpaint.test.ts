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

test("a foe that glows of itself (a wraith, ember eyes) still does after a blow, and a glow map is never touched", () => {
  const spirit = new THREE.MeshStandardMaterial({ color: 0x8899aa, emissive: 0x1c2c58, emissiveIntensity: 0.5 });
  const eyes = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveMap: new THREE.Texture() });
  const paint = new StruckPaint([spirit, eyes]);
  paint.set(1, 0xffc890, 2);
  assert.ok(eyes.color.r > 1.5, "its coat lights up with the blow");
  assert.deepEqual([eyes.emissive.getHex(), eyes.emissiveIntensity], [0xffffff, 1]);
  paint.set(0);
  assert.deepEqual([spirit.emissive.getHex(), spirit.emissiveIntensity], [0x1c2c58, 0.5]);
  assert.equal(eyes.color.getHex(), 0xffffff);
});
