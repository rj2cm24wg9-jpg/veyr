import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { ADV, ADV_ANIMS, ADV_HEIGHT, MESHY_PLAYER_HEIGHT, ModelActor, loadModel, modelReady, modelsLoading, repaint, setModelWarmer } from "./models.ts";

test("adventurer clip source is the knight body and heights are sane", () => {
  assert.equal(ADV_ANIMS, ADV.knight, "shared clips come from the knight file");
  assert.ok(ADV_HEIGHT > 1.5 && ADV_HEIGHT < 2);
  assert.ok(MESHY_PLAYER_HEIGHT >= ADV_HEIGHT, "hero fits at or above adventurer height");
  for (const url of Object.values(ADV)) assert.ok(url.startsWith("/models/adv_") && url.endsWith(".glb"));
});

/** a file small enough to write here: one mesh, no picture */
const file = (name: string) => {
  const bytes = Buffer.from(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer).toString("base64");
  const gltf = {
    asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name, mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: 36, uri: `data:application/octet-stream;base64,${bytes}` }], bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] }],
  };
  return `data:model/gltf+json,${encodeURIComponent(JSON.stringify(gltf))}`;
};
// three's file loader reports its progress with a browser event that Node has not got
(globalThis as { ProgressEvent?: unknown }).ProgressEvent ??= class extends Event {};
(globalThis as { self?: unknown }).self ??= globalThis;

test("a model is handed over once it is warm, and counts as loading until then", async () => {
  const plain = await loadModel(file("plain"));
  assert.equal(modelsLoading(), 0);
  let warm = () => {};
  const asked: unknown[] = [];
  setModelWarmer((root) => { asked.push(root); return new Promise<void>((done) => { warm = done; }); });
  try {
    const url = file("cold");
    const p = loadModel(url);
    while (!asked.length) await new Promise((done) => setTimeout(done, 1));
    assert.equal(modelReady(url), undefined);
    assert.equal(modelsLoading(), 1);
    warm();
    const t = await p;
    assert.deepEqual(asked, [t.scene]);
    assert.equal(modelReady(url), t);
    assert.equal(await loadModel(url), t);
    assert.equal(asked.length, 1, "warmed once");
    // a warmer that fails, now or later, costs nobody their body
    setModelWarmer(() => Promise.reject(new Error("lost")));
    assert.ok((await loadModel(file("rejects"))).scene);
    setModelWarmer(() => { throw new Error("lost"); });
    assert.ok((await loadModel(file("throws"))).scene);
  } finally {
    setModelWarmer(null);
  }
  assert.equal(modelsLoading(), 0);
  assert.ok(plain.scene);
});

test("a clip that has faded out is no longer worked out, and the one showing has full weight", () => {
  const scene = new THREE.Group();
  const still = (name: string, x: number) => [name, new THREE.AnimationClip(name, 1, [new THREE.VectorKeyframeTrack(".position", [0, 1], [x, 0, 0, x, 0, 0])])] as const;
  const a = new ModelActor({ scene, clips: new Map([still("a", 1), still("b", 5)]) }, 1);
  const weights = () => [...(a as unknown as { actions: Map<string, THREE.AnimationAction> }).actions.values()].map((x) => x.getEffectiveWeight());
  a.pose("a", 1);
  assert.deepEqual(weights(), [1]);
  a.pose("b", 1 / 60);
  assert.ok(weights()[0]! > 0.8 && weights()[1]! > 0.1, "it still fades");
  for (let i = 0; i < 90; i++) a.pose("b", 1 / 60);
  assert.deepEqual(weights(), [0, 1]);
  assert.equal(a.root.position.x, 5);
  a.pose("a", 1 / 60);
  assert.ok(weights()[0]! > 0.1, "and it can come back");
  a.dispose();
});

test("swatches repainted in one array come out as they did read and written one at a time", () => {
  const W = 64, H = 32, w = 8, h = 8;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const start = Uint8ClampedArray.from({ length: W * H * 4 }, (_, i) => (i % 4 === 3 ? 255 : rnd() * (i % 4 ? 90 : 255)));
  // grey: left alone unless it is in the top row
  for (let y = 16; y < 24; y++) for (let x = 16; x < 24; x++) start.set([90, 95, 92, 255], (y * W + x) * 4);
  const jobs: [number, number, number][] = [[0, 0, 0xe2c8b0], [1, 0, 0x5a3a22], [0, 1, 0x7a4a3a], [2, 2, 0xff2010], [6, 0, 0xffffff]];
  const old = start.slice();
  for (const [col, row, hex] of jobs) {
    const px = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) px.set(old.subarray(((row * h + y) * W + col * w) * 4, ((row * h + y) * W + col * w + w) * 4), y * w * 4);
    let sum = 0, sat = 0;
    for (let i = 0; i < px.length; i += 4) {
      sum += px[i]! * 0.3 + px[i + 1]! * 0.59 + px[i + 2]! * 0.11;
      sat += Math.max(px[i]!, px[i + 1]!, px[i + 2]!) - Math.min(px[i]!, px[i + 1]!, px[i + 2]!);
    }
    const n = px.length / 4;
    if (row > 0 && sat / n < 40) continue;
    const mean = sum / n || 1;
    const r = (hex >> 16) & 255, gg = (hex >> 8) & 255, b = hex & 255;
    for (let i = 0; i < px.length; i += 4) {
      const k = (px[i]! * 0.3 + px[i + 1]! * 0.59 + px[i + 2]! * 0.11) / mean;
      px[i] = Math.min(255, r * k);
      px[i + 1] = Math.min(255, gg * k);
      px[i + 2] = Math.min(255, b * k);
    }
    for (let y = 0; y < h; y++) old.set(px.subarray(y * w * 4, (y + 1) * w * 4), ((row * h + y) * W + col * w) * 4);
  }
  const now = start.slice();
  repaint(now, W, w, h, jobs);
  assert.deepEqual(now, old);
  assert.notDeepEqual(now, start);
});
