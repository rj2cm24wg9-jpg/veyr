import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { lookToHuman, type Look } from "./look.ts";
import { buildRealisticHuman } from "./engine/rig.ts";

// CHARSELECT-01: every option the creator exposes must visibly change the
// model — a control that does nothing is a fake option. The mapping is
// lookToHuman (look.ts); the beard is the only new field, and it must reach
// the built rig as real geometry, not just a flag.

const base: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 };

const totalTris = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry as THREE.BufferGeometry;
    n += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  });
  return n;
};

test("every exposed creation option changes the human the look describes", () => {
  const h = lookToHuman(base);
  assert.notEqual(lookToHuman({ ...base, body: 0 }).frame, h.frame);
  assert.notEqual(lookToHuman({ ...base, body: 2 }).height, h.height);
  assert.notEqual(lookToHuman({ ...base, skin: 0 }).skin, h.skin);
  assert.notEqual(lookToHuman({ ...base, skin: 4 }).skin, h.skin);
  assert.notEqual(lookToHuman({ ...base, hair: 1 }).hairStyle, h.hairStyle);
  assert.notEqual(lookToHuman({ ...base, hair: 3 }).hairStyle, h.hairStyle);
  assert.notEqual(lookToHuman({ ...base, hairColor: 0 }).hair, h.hair);
  assert.notEqual(lookToHuman({ ...base, hairColor: 5 }).hair, h.hair);
  assert.notEqual(lookToHuman({ ...base, coat: 1 }).coat, h.coat);
  assert.notEqual(lookToHuman({ ...base, coat: 5 }).coat, h.coat);
  assert.equal(lookToHuman({ ...base, beard: 1 }).beard, true);
  assert.equal(lookToHuman(base).beard, false);
});

test("a beard is drawn on the model, in the hair colour", () => {
  const clean = buildRealisticHuman(lookToHuman(base));
  const bearded = buildRealisticHuman(lookToHuman({ ...base, beard: 1 }));
  assert.ok(totalTris(bearded.group) > totalTris(clean.group), "a beard adds geometry to the rig");
  assert.equal(lookToHuman({ ...base, beard: 1, hairColor: 4 }).hair, 0x9a3a22, "the beard takes the hair colour");
});

test("worn armour reaches the model, so the selection preview shows real gear", () => {
  const h = lookToHuman(base, { chest: "iron", head: "leather" });
  assert.equal(h.armour?.chest, "iron");
  assert.equal(h.armour?.head, "leather");
  assert.equal(lookToHuman(base).armour, undefined);
});

test("a look saved before the beard option still builds, clean-shaven", () => {
  const legacy = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0 } as Look;
  assert.equal(lookToHuman(legacy).beard, false);
  const rig = buildRealisticHuman(lookToHuman(legacy));
  assert.ok(totalTris(rig.group) > 0);
});

test("out-of-range look values fall back instead of breaking the model", () => {
  const weird = { body: 9, skin: 99, hair: 9, hairColor: 99, coat: 99, beard: 2 } as unknown as Look;
  const h = lookToHuman(weird);
  assert.equal(h.skin, 0xe2c0a0);
  assert.equal(h.frame, 1, "out-of-range body falls back to the average frame");
  assert.equal(h.height, 1.8, "out-of-range body falls back to the average height");
  assert.equal(h.hairStyle, "tied");
  assert.equal(h.coat, 0x7a6248);
  assert.equal(h.beard, false);
});
