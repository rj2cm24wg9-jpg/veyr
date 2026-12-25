import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import * as THREE from "three";
import { ChunkBatch, GUST_GLSL, flowerGeo, onLeafAtlas, rockGeo, windy, windyBaked, windyBatch, windyStems } from "./kit.ts";
import { WIND_DIR, WIND_GLSL, gustFront } from "./wind.ts";

/** The shader's own wave, run here: its few lines are plain arithmetic once the types are taken off. */
const field = (() => {
  const src = (WIND_GLSL.slice(0, WIND_GLSL.indexOf("vec3 vLocal")).replace(/\/\*\*[^]*?\*\//g, "") + GUST_GLSL.slice(0, GUST_GLSL.indexOf("vec3 vTurn")).replace(/\/\*\*[^]*?\*\//g, ""))
    .replace(/const vec2 VWIND = vec2/g, "const VWIND = vec2")
    .replace(/float (\w+)\(([^)]*)\) \{/g, (_, n, a) => `function ${n}(${a.replace(/vec2 |float /g, "")}) {`)
    .replace(/float (?=\w+ =)/g, "let ")
    .replace(/\b(sin|abs)\(/g, "Math.$1(");
  return new Function(`const vec2 = (x, y) => ({ x, y }), dot = (a, b) => a.x * b.x + a.y * b.y;
    const smoothstep = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    ${src}
    return { front: (x, z, t) => vFront(vec2(x, z), t), lean: (x, z, t, w) => vLean(vec2(x, z), t, vFront(vec2(x, z), t), w) };`)() as {
    front(x: number, z: number, t: number): number; lean(x: number, z: number, t: number, wind: number): number;
  };
})();

test("gust: what the game reads is what the plants bend to", () => {
  for (let t = 0; t < 60; t += 0.7) for (const [x, z] of [[-9, 35], [30, 111]]) assert.ok(Math.abs(gustFront(x, z, t) - field.front(x, z, t)) < 1e-9);
});

test("gust: calm spells with clear fronts between them, all along the road to Bram's grove", () => {
  for (const [x, z] of [[4, 100], [16, 107], [30, 111], [0, 40]]) {
    let calm = 0, strong = 0, since = 0, longest = 0;
    for (let t = 0; t < 300; t += 0.05) {
      const f = field.front(x, z, t);
      assert.ok(f >= 0 && f <= 1);
      if (f < 0.1) calm++;
      if (f > 0.6) { strong++; since = 0; } else longest = Math.max(longest, (since += 0.05));
    }
    assert.ok(calm / 6000 > 0.35, "still long enough to see the next one come");
    assert.ok(strong / 6000 > 0.12 && longest < 18, `never long without one (${longest.toFixed(1)} s)`);
  }
});

test("gust: a front travels downwind, and even a storm bends a plant only so far", () => {
  let along = 0, against = 0;
  for (let t = 0; t < 200; t += 0.1) {
    const here = field.front(10, 100, t);
    along += here * field.front(10 + WIND_DIR[0] * 10, 100 + WIND_DIR[1] * 10, t + 1);
    against += here * field.front(10 - WIND_DIR[0] * 10, 100 - WIND_DIR[1] * 10, t + 1);
  }
  assert.ok(along > against * 1.3);
  for (let t = 0; t < 100; t += 0.1) assert.ok(Math.abs(field.lean(10, 100, t, 2.25)) < 3.5);
});

test("gust: ferns, grass and trees all answer it, in the material they already had", () => {
  for (const mat of [windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1), windyBaked(new THREE.MeshStandardMaterial(), 0.3), windyBatch(new THREE.MeshStandardMaterial())]) {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "" };
    mat.onBeforeCompile(s as never, null as never);
    assert.match(s.vertexShader, /float front = vFront/);
    assert.match(s.vertexShader, /vTurn\(front, uWind\)/);
    assert.equal(mat.transparent, false);
  }
});

test("gust: flowers on the woodland floor bend from the root while the stones beside them stand still", () => {
  const swayOf = (geo: THREE.BufferGeometry) => {
    const b = new ChunkBatch(64, 100), root = new THREE.Group();
    b.add("leaf", new THREE.MeshBasicMaterial(), onLeafAtlas(geo), 5, 0, 5, 0, 1, 1, true, { from: 0, scale: Infinity });
    b.build(root);
    const g = (root.children[0] as THREE.Mesh).geometry;
    return { y: g.getAttribute("position"), a: g.getAttribute("aSway") };
  };
  const f = swayOf(flowerGeo(11));
  for (let i = 0; i < f.a.count; i++) {
    if (f.y.getY(i) < 0.01) assert.ok(f.a.getX(i) < 0.01, "rooted");
    if (f.y.getY(i) > 0.2) assert.ok(f.a.getX(i) > 0.1, "the head is carried");
  }
  const r = swayOf(rockGeo(1)).a;
  for (let i = 0; i < r.count; i++) assert.equal(r.getX(i), 0);
});

test("gust: Medium and High bend the same flowers just as far, in the stones' own mesh", () => {
  const baked = (geos: THREE.BufferGeometry[], sway?: { from: number; scale: number }) => {
    const b = new ChunkBatch(64, 100), root = new THREE.Group();
    for (const g of geos) b.add("flat", new THREE.MeshBasicMaterial(), g, 5, 0, 5, 0, 1, 1, false, sway);
    b.build(root);
    assert.equal(root.children.length, 1, "one draw for the chunk");
    return (root.children[0] as THREE.Mesh).geometry;
  };
  const flower = flowerGeo(11), n = flower.getAttribute("position").count;
  const low = baked([onLeafAtlas(flower)], { from: 0, scale: Infinity }).getAttribute("aSway");
  const mixed = baked([flower, rockGeo(1)]), a = mixed.getAttribute("aSway"), c = mixed.getAttribute("color");
  assert.ok(a.count > n);
  for (let i = 0; i < a.count; i++) assert.equal(a.getX(i), i < n ? low.getX(i) : 0);
  for (let i = 0; i < n; i++) assert.equal(c.getX(i), flower.getAttribute("color").getX(i), "the petals keep their colour");
  assert.equal(baked([rockGeo(1)]).hasAttribute("aSway"), false, "stones alone carry nothing extra");
  const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "" };
  windyStems(new THREE.MeshStandardMaterial(), 0.35).onBeforeCompile(s as never, null as never);
  assert.match(s.vertexShader, /if \(aSway > 0\.0\)[^]*vLean\(at, uTime, vFront/);
});

test("gust: marigold and widow's veil bend from the root in the one draw they had, and are gathered as before", async () => {
  registerHooks({
    resolve(specifier, context, next) {
      try { return next(specifier, context); } catch (error) {
        if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return next(`${specifier}.ts`, context);
        throw error;
      }
    },
  });
  const { makeNode } = await import("../world/nodes.ts");
  const { NODE_DEFS } = await import("../data/world.ts");
  const M = { grass: new THREE.MeshBasicMaterial() } as never;
  for (const kind of ["marigold", "widowsveil", "rotcap", "stone"]) {
    const d = NODE_DEFS.find((n) => n.kind === kind)!, root = new THREE.Group();
    const n = makeNode(M, root, { circle() {} } as never, d, 3, 4, 1);
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    assert.equal(meshes.length, 1);
    assert.deepEqual([n.id, n.item, n.max, n.x, n.z, n.growTree], [d.id, d.item, d.max, 3, 4, undefined]);
    const a = meshes[0].geometry.getAttribute("aSway"), p = meshes[0].geometry.getAttribute("position");
    const herb = kind === "marigold" || kind === "widowsveil";
    assert.equal(!!a, herb);
    assert.equal((meshes[0].material as THREE.Material).customProgramCacheKey().includes("stems"), herb);
    if (herb) for (let i = 0; i < p.count; i++) assert.ok(p.getY(i) < 0.01 ? a.getX(i) < 0.01 : p.getY(i) < 0.3 || a.getX(i) > 0.15);
  }
});
