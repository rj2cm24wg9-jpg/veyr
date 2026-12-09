import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { own } from "./tag.ts";
import { selectDisposable } from "./dispose.ts";

test("selects only owned resources no longer referenced by the scene", () => {
  const gone = new THREE.BufferGeometry();
  const retained = new THREE.BufferGeometry();
  const shared = own(new THREE.BufferGeometry(), "shared");
  assert.deepEqual(selectDisposable([gone, retained, shared], new Set([retained])), [gone]);
});
