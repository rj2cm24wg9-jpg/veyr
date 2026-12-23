import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { shrinkHoodVertices, wearsHelm } from "./realskin.ts";

test("full helms draw the hood in; a circlet, a bare head and a bad code do not", () => {
  const code = (head?: string) => JSON.stringify({ armour: head ? { head } : {} });
  for (const head of ["leather", "bronze", "iron", "steel", "grave"]) assert.ok(wearsHelm(code(head)), head);
  for (const bad of [code("circlet"), code(), JSON.stringify({ armour: null }), "", "[]", '["Head"]']) assert.ok(!wearsHelm(bad), bad);
});

test("the hood above the face is drawn in while the face and other bones stay put", () => {
  // hood peak, face, and a vertex that belongs to another bone
  const positions = new Float32Array([0, 15, 0, 0, 6, 6, 0, 15, 0]);
  const index = new THREE.Uint16BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0], 4);
  const weight = new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4);
  const out = shrinkHoodVertices(positions, index, weight, 1, new THREE.Matrix4(), 0.34, 9.5);
  assert.ok(out[1] < 14, `peak came down to ${out[1]}`);
  assert.deepEqual(Array.from(out.slice(3)), Array.from(positions.slice(3)));
});
