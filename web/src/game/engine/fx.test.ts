import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Flashes } from "./fx.ts";

function opacity(parent: THREE.Group, i: number): number {
  return ((parent.children[i] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity;
}

test("flashes fade from their own starting opacity (arc 0.7, ring 0.8)", () => {
  const parent = new THREE.Group();
  const flashes = new Flashes(parent);
  flashes.arc(0, 1, 0, 0, 2, false);
  flashes.ring(0, 0, 0, 2);
  flashes.update(0);
  assert.equal(opacity(parent, 0), 0.7, "arc must not jump from 0.7 to the ring's 0.8 on first update");
  assert.equal(opacity(parent, 1), 0.8);
  flashes.update(0.08); // half the arc's 0.16s life
  assert.ok(Math.abs(opacity(parent, 0) - 0.35) < 1e-9, `arc half-life opacity ${opacity(parent, 0)}`);
});

test("the first blow makes nothing new: its meshes were there, hidden, when the game loaded", () => {
  const parent = new THREE.Group();
  const flashes = new Flashes(parent);
  const made = [...parent.children] as THREE.Mesh[];
  assert.ok(made.length >= 3 && made.every((m) => !m.visible));
  flashes.arc(0, 1, 0, 0, 2, false);
  flashes.cut(0, 1, 0, 1, 0);
  flashes.ring(0, 0, 0, 2);
  assert.deepEqual(parent.children, made);
  assert.ok(made.every((m) => m.visible && (m.material as THREE.Material).forceSinglePass));
  flashes.arc(0, 1, 0, 0, 2, false);
  assert.equal(parent.children.length, made.length + 1, "and more when more are wanted");
});
