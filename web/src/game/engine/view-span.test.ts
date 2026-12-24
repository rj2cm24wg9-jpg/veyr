import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicDrawUsage, Frustum, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Triangle, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { setLowTierModels } from "./lowTier.ts";
import { viewSpan, viewSpans } from "./view-span.ts";

const land = () => new Mesh(new PlaneGeometry(400, 400, 40, 40).rotateX(-Math.PI / 2).translate(3000, 0, 0), new MeshStandardMaterial());
const draw = (m: Mesh, c: PerspectiveCamera) => (m.onBeforeRender as (...a: unknown[]) => void)(null, null, c);
function look(x: number, z: number, yaw: number) {
  const c = new PerspectiveCamera(55, 2.2, 0.1, 900);
  c.position.set(x, 4, z);
  c.rotation.set(-0.1, yaw, 0, "YXZ");
  c.updateMatrixWorld();
  return c;
}
const key = (a: number, b: number, c: number) => [a, b, c].join();
function drawn(m: Mesh) {
  const { start, count } = m.geometry.drawRange, i = m.geometry.index!, out: string[] = [];
  for (let k = start; k < start + count; k += 3) out.push(key(i.getX(k), i.getX(k + 1), i.getX(k + 2)));
  return out;
}

test("everything in view is drawn, once, from anywhere and facing any way; and much of the rest is not", () => {
  const whole = land(), m = land(), all = whole.geometry.index!, pos = whole.geometry.getAttribute("position");
  assert.equal(viewSpan(m), true);
  let share = 0, views = 0;
  for (const [x, z] of [[3000, 0], [2850, 120], [3190, -190]]) for (let k = 0; k < 16; k++) {
    const cam = look(x, z, (k * Math.PI) / 8), f = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    draw(m, cam);
    const got = drawn(m), set = new Set(got);
    assert.equal(set.size, got.length, "nothing twice");
    for (let t = 0; t < all.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => all.getX(t + j));
      const tri = new Triangle(...([a, b, c].map((v) => new Vector3().fromBufferAttribute(pos, v)) as [Vector3, Vector3, Vector3]));
      if (f.containsPoint(tri.getMidpoint(new Vector3())) || [tri.a, tri.b, tri.c].some((p) => f.containsPoint(p))) assert.ok(set.has(key(a, b, c)), `in view and drawn: ${x},${z} facing ${k}`);
    }
    share += got.length / (all.count / 3);
    views++;
  }
  assert.ok(share / views < 0.65, `draws ${(100 * share / views).toFixed(0)}% of it on average`);
});

test("where one face lies on another, the one that showed still shows, whichever way you look", () => {
  // a floor, and doorsteps let into it flush: at every angle, and wall against wall as well as flat
  const laid = Array.from({ length: 60 }, (_, k) => {
    const slab = (w: number, d: number, x: number) => new PlaneGeometry(w, d, 1, 1).rotateX(-Math.PI / 2).translate(x, 0, 0.2)
      .rotateZ([0, 0.8, Math.PI / 2][k % 3]).rotateY(k * 0.37).translate(2900 + (k % 10) * 21, 3, -100 + Math.floor(k / 10) * 40);
    return k % 2 ? [slab(12, 12, 0), slab(2, 2, 5), slab(3, 1, -4)] : [slab(2, 2, 0), slab(0.5, 0.6, 0.6), slab(0.7, 0.4, -0.5)];
  });
  const ground = land().geometry.translate(0, -9, 0), m = new Mesh(mergeGeometries([ground, ...laid.flat()]), new MeshStandardMaterial());
  const first = ground.getAttribute("position").count, was = m.geometry.index!.count;
  viewSpan(m);
  const list = Array.from(m.geometry.index!.array);
  for (let way = 0; way < 4; way++) {
    const seen = list.slice(way * was, (way + 1) * was).filter((v) => v >= first).map((v) => Math.floor((v - first) / 4));
    for (let k = 0; k < laid.length; k++) {
      const order = seen.filter((p) => Math.floor(p / 3) === k).map((p) => p % 3);
      assert.deepEqual(order, [...order].sort(), `floor ${k}, sorted way ${way}`);
      assert.equal(order.length, 18);
    }
  }
});

test("the sun gets all of it, whatever was last looked at", () => {
  const m = land(), whole = land();
  viewSpan(m);
  draw(m, look(3190, 0, -Math.PI / 2));
  assert.ok(m.geometry.drawRange.count < whole.geometry.index!.count);
  (m.onBeforeShadow as () => void)();
  assert.equal(new Set(drawn(m)).size, whole.geometry.index!.count / 3);
});

test("only on Low, and only what is heavy, solid and left to itself", () => {
  const light = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial());
  const [glass, own, wood, part, heavy] = Array.from({ length: 5 }, land);
  glass.material = new MeshStandardMaterial({ transparent: true });
  own.onBeforeRender = () => {};
  wood.geometry.index!.setUsage(DynamicDrawUsage); // a wood writes its own list as you walk (kit.ts PlantLod): sorting it lost its trees
  part.geometry.setDrawRange(0, 300);
  const all = [light, glass, own, wood, part, heavy], now = () => all.map((m) => m.geometry.index!.count), before = now();
  setLowTierModels(() => false);
  viewSpans(all);
  assert.deepEqual(now(), before);
  setLowTierModels(() => true);
  viewSpans(all);
  setLowTierModels(() => false);
  assert.deepEqual(now(), [...before.slice(0, 5), before[5] * 4]);
  assert.equal(part.geometry.drawRange.count, 300);
});
