import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { CLOTH, lay, TIMBER, wooden } from "./lay.ts";

const uvs = (g: THREE.BufferGeometry) => [...g.getAttribute("uv").array];
const range = (g: THREE.BufferGeometry, axis: 0 | 1) => {
  const v = uvs(g).filter((_, i) => i % 2 === axis);
  return Math.max(...v) - Math.min(...v);
};

test("a plain box gets uv in the kit's tiles, so its stones are the size of every other wall's", () => {
  const g = new THREE.BoxGeometry(6, 17, 4);
  lay("stone", g, 0xffffff);
  assert.equal(range(g, 0), 3);
  assert.equal(range(g, 1), 8.5);
});

test("a piece whose maker already laid its texture is left alone", () => {
  const g = new THREE.BoxGeometry(6, 3, 4), uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3);
  const before = uvs(g);
  lay("stone", g, 0xffffff);
  assert.deepEqual(uvs(g), before);
});

test("the untextured pieces say what they are made of: a brown post is timber with its grain along it, a wide thin sheet is cloth", () => {
  const post = new THREE.BoxGeometry(0.16, 2.4, 0.16), awning = new THREE.BoxGeometry(1.4, 0.04, 2.2), block = new THREE.BoxGeometry(1, 1, 1);
  const at = [...post.getAttribute("position").array];
  lay("flat", post, 0x4a3f34);
  lay("flat", awning, 0x8e2f2f);
  lay("flat", block, 0x9a948a);
  assert.ok(uvs(post).filter((_, i) => i % 2 === 0).every((u) => u >= TIMBER && u < CLOTH - 50));
  assert.ok(range(post, 1) > 1.4, "the grain runs the length of the post");
  assert.ok(uvs(awning).filter((_, i) => i % 2 === 0).every((u) => u >= CLOTH));
  assert.ok(Math.max(...uvs(block)) <= 1);
  assert.deepEqual([...post.getAttribute("position").array], at, "yard props are found by their exact vertices");
});

test("oak and ash are wood; iron, copper, straw and bone are not", () => {
  for (const c of [0x4a3f34, 0x7a5e40, 0x5b4a3a, 0xc89152]) assert.ok(wooden(c), c.toString(16));
  for (const c of [0x2e3034, 0xb87333, 0xe8e0c8, 0x8e2f2f, 0x5e6b45]) assert.ok(!wooden(c), c.toString(16));
});
