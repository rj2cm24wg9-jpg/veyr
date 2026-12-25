import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";
import { fernGeo, leafLit, painted, type Plants, windy } from "../engine/kit.ts";
import { distToPolyline } from "../engine/noise.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});
// a canvas that takes every stroke and shows nothing: only the ferns' places are looked at here
const brush = new Proxy({}, { get: (_, k) => () => (k === "createImageData" ? { data: [] } : { addColorStop() {} }), set: () => true });
(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => brush }) };
const { CLIMB, VERGE, buildOathVerge, climbFerns, vergeFerns } = await import("./oath_verge.ts");
const { CLEARINGS, PATH_MAIN, PATH_SHRINE, VILLAGE } = await import("./layout.ts");

test("oath verge: the ferns line the road to the grove, and leave the road and the fighting ground open", () => {
  const ferns = vergeFerns(() => true), grove = CLEARINGS.find((c) => c.name === "shrine")!;
  assert.deepEqual(ferns, vergeFerns(() => true), "every player in a realm sees the same ones");
  assert.ok(ferns.length > 80 && ferns.length <= VERGE.along + VERGE.ring);
  for (const f of ferns) {
    assert.ok(distToPolyline(f.x, f.z, PATH_SHRINE) >= VERGE.near);
    assert.ok(Math.hypot(f.x - grove.x, f.z - grove.z) > grove.r);
    assert.ok(Math.hypot(f.x - VILLAGE.x, f.z - VILLAGE.z) > VILLAGE.r + VERGE.sight / 2);
  }
  assert.ok(vergeFerns((x) => x > 20).every((f) => f.x > 20), "nothing grows where the world says no");
});

test("fern: arching fronds at no more triangles than before, rooted, with its upper side to the light", () => {
  const g = fernGeo(), p = g.getAttribute("position"), n = g.getAttribute("normal");
  assert.equal(g.index!.count / 3, 36);
  let wide = 0, tall = 0;
  for (let i = 0; i < p.count; i++) {
    wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
    tall = Math.max(tall, p.getY(i));
    assert.ok(n.getY(i) > 0.5 && p.getY(i) > -0.1);
  }
  assert.ok(wide > 0.7 && wide < 1.1 && tall > 0.4 && tall < 0.85);
});

test("fern: the shader still finds the line that would darken the underside of a leaf", () => {
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  const mat = leafLit(painted(windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1)));
  mat.onBeforeCompile(s as never, null as never);
  assert.match(s.fragmentShader, /float faceDirection = 1\.0;/);
  assert.match(s.vertexShader, /vBrush/);
  assert.match(mat.customProgramCacheKey(), /\|leaf$/);
});

test("castle climb: drifts on both sides of the road, never on it, the same for every player", () => {
  const ferns = climbFerns(() => true);
  assert.deepEqual(ferns, climbFerns(() => true));
  assert.ok(ferns.length > 90 && ferns.length <= CLIMB.drifts * CLIMB.each, `${ferns.length}`);
  for (const f of ferns) assert.ok(distToPolyline(f.x, f.z, PATH_MAIN) >= CLIMB.near && f.z <= CLIMB.to);
  const side = (f: { x: number; z: number }) => {
    const near = PATH_MAIN.reduce((a, b) => (Math.hypot(b[0] - f.x, b[1] - f.z) < Math.hypot(a[0] - f.x, a[1] - f.z) ? b : a));
    return f.x > near[0];
  };
  for (let z = CLIMB.from; z + 16 <= CLIMB.to; z += 16) {
    const here = ferns.filter((f) => f.z >= z && f.z < z + 16);
    assert.ok(here.some(side) && here.some((f) => !side(f)), `both sides at z ${z}`);
  }
  assert.equal(climbFerns(() => false).length, 0);
});

test("oath verge: the ferns go with the turf they stood on, and come back when that could not be dug", () => {
  const root = new THREE.Group(), all = [...vergeFerns(() => true), ...climbFerns(() => true)], [f] = all;
  buildOathVerge(root, () => 3, () => true);
  const beds = root.children.map((o) => o.children[0] as THREE.InstancedMesh);
  const shown = () => beds.reduce((n, m) => n + Array.from({ length: m.count }, (_, i) => +(m.instanceMatrix.array[i * 16 + 5] !== 0)).reduce((a, b) => a + b), 0);
  const gone = (x: number, z: number) => Math.floor(x) === Math.floor(f.x) && Math.floor(z) === Math.floor(f.z), here = all.filter((o) => gone(o.x, o.z)).length;
  const pluck = () => beds.map((m) => (m.userData.plants as Plants).pluck(gone));
  assert.equal(shown(), all.length);
  const back = pluck();
  assert.equal(shown(), all.length - here);
  assert.ok(pluck().every((b) => !b), "nothing is taken twice");
  for (const b of back) b?.();
  assert.equal(shown(), all.length);
});

test("castle climb: on Low its ferns join the wood's own draw and add none", () => {
  const root = new THREE.Group(), wood = new THREE.Group();
  let taken = 0;
  wood.userData.gathered = { add: (m: THREE.Matrix4[]) => void (taken += m.length) };
  root.add(wood);
  buildOathVerge(root, () => 0, () => true);
  assert.equal(root.children.length, 1);
  assert.equal(taken, vergeFerns(() => true).length + climbFerns(() => true).length);
});
