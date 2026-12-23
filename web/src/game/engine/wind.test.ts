import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { DRIFT_BUDGET, DriftLayer, isGreen } from "./drift.ts";
import { ChunkBatch, treeGeo, windy, windyBaked } from "./kit.ts";
import { leafTint, treeHeight, WIND_DIR } from "./wind.ts";

test("wind: plant variation is repeatable, bounded and actually varied", () => {
  assert.ok(Math.abs(Math.hypot(...WIND_DIR) - 1) < 0.01);
  const tones = new Set<string>();
  for (let i = 0; i < 400; i++) {
    const x = i * 6.2 - 90, z = (i % 23) * 5.7;
    assert.deepEqual(leafTint(x, z, false), leafTint(x, z, false));
    const h = treeHeight(x, z);
    assert.ok(h >= 0.84 && h <= 1.2);
    for (const c of leafTint(x, z, false)) assert.ok(c > 0.35 && c < 1.7);
    const pine = leafTint(x, z, true);
    assert.ok(pine[0] / pine[1] < 1.05, "conifers never turn amber");
    const t = leafTint(x, z, false);
    tones.add((t[0] / t[1]).toFixed(2));
  }
  assert.ok(tones.size >= 5);
});

test("wind: baked trees tone their leaves, keep their wood and girth, and cost no extra triangles", () => {
  const tree = treeGeo("oak", 1);
  const mat = new THREE.MeshBasicMaterial();
  const batch = new ChunkBatch(64, 180);
  batch.add("leaf", mat, tree.whole, 10, 0, 10, 0, 1, 1, false, { from: 5, scale: 10 });
  const root = new THREE.Group();
  batch.build(root);
  assert.equal(root.children.length, 1);
  const g = (root.children[0] as THREE.Mesh).geometry;
  assert.equal(g.index!.count, tree.whole.index!.count);
  const a = tree.whole.getAttribute("color"), b = g.getAttribute("color"), uv = g.getAttribute("uv");
  const p0 = tree.whole.getAttribute("position"), p1 = g.getAttribute("position");
  const t = leafTint(10, 10, false), h = treeHeight(10, 10);
  for (let i = 0; i < b.count; i++) {
    const k = uv.getX(i) < 0.03 ? 1 : t[0];
    assert.ok(Math.abs(b.getX(i) - a.getX(i) * k) < 1e-4);
    assert.ok(Math.abs(p1.getX(i) - 10 - p0.getX(i)) < 1e-3);
    assert.ok(Math.abs(p1.getY(i) - p0.getY(i) * h) < 1e-3);
  }
});

test("wind: the shader patches still find their hooks in this three release", () => {
  for (const mat of [windy(new THREE.MeshStandardMaterial(), 0.1, 0, 1), windyBaked(new THREE.MeshStandardMaterial(), 0.3)]) {
    const s = { uniforms: {} as Record<string, unknown>, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: "" };
    mat.onBeforeCompile(s as never, null as never);
    assert.match(s.vertexShader, /float vGust/);
    assert.match(s.vertexShader, /transformed \+= vLocal/);
    assert.ok(s.uniforms.uTime && s.uniforms.uWind);
  }
});

test("drift: one Points draw, small on Low, only over green lands and never in snow", () => {
  assert.ok(DRIFT_BUDGET.low.leaves + DRIFT_BUDGET.low.pollen <= 100);
  const d = new DriftLayer("low");
  assert.equal(d.points.geometry.getAttribute("position").count, 100);
  const seen = (x: number, y: number, snow = false) => { d.update(0.016, new THREE.Vector3(x, y, 0), snow); return d.points.visible; };
  assert.ok(seen(0, 3) && seen(3000, 3) && seen(5000, 3));
  for (const x of [1200, 7000, 9000, 11000, 13000, 15000, 17000]) assert.ok(!isGreen(x) && !seen(x, 3));
  assert.ok(!seen(0, -20) && !seen(0, 3, true));
});
