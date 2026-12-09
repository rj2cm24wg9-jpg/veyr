import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { foldBind, usedBones } from "./skin.ts";

let seed = 0x9e3779b9;

function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
}

function matrix() {
  return new THREE.Matrix4().compose(
    new THREE.Vector3((random() - 0.5) * 5, (random() - 0.5) * 5, (random() - 0.5) * 5),
    new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - 0.5) * 2, (random() - 0.5) * 2, (random() - 0.5) * 2)),
    new THREE.Vector3(0.5 + random(), 0.5 + random(), 0.5 + random()),
  );
}

function fixture() {
  seed = 0x9e3779b9;
  const shared = [matrix(), matrix(), matrix()];
  const constant = matrix();
  const bind = matrix();
  const inverseBind = bind.clone().invert();
  const part = shared.map((m) => m.clone().multiply(constant).multiply(inverseBind));
  return { shared, constant, bind, part };
}

function approximatelyEqual(a: THREE.Matrix4 | null, b: THREE.Matrix4, tolerance = 1e-5) {
  assert.ok(a);
  for (let i = 0; i < 16; i++) assert.ok(Math.abs(a.elements[i] - b.elements[i]) <= tolerance);
}

test("foldBind extracts the constant part transform", () => {
  const { shared, constant, bind, part } = fixture();
  approximatelyEqual(foldBind(shared, part, bind, [0, 1, 2]), constant);
});

test("foldBind rejects a perturbation to a used bone", () => {
  const { shared, bind, part } = fixture();
  part[1].elements[12] += 0.01;
  assert.equal(foldBind(shared, part, bind, [0, 1]), null);
});

test("foldBind ignores a perturbation to an unused bone", () => {
  const { shared, constant, bind, part } = fixture();
  part[2].elements[12] += 0.5;
  approximatelyEqual(foldBind(shared, part, bind, [0, 1]), constant);
});

test("foldBind rejects an empty used-bone set", () => {
  const { shared, bind, part } = fixture();
  assert.equal(foldBind(shared, part, bind, []), null);
});

test("usedBones includes only positively weighted indices", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 1, 2, 3, 4, 5, 6, 7], 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 0, 0.25, 0, 0], 4));
  assert.deepEqual([...usedBones(geometry)], [0, 5]);
  geometry.dispose();
});
