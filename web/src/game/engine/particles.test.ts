import * as THREE from "three";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Particles } from "./particles.ts";

test("particles expire back to the pool and can be re-emitted", () => {
  const p = new Particles(4, true, { value: 100 });
  p.emit({ x: 0, y: 1, z: 0, life: 0.1, size: 0.2, color: 0xff0000 });
  p.update(0.05);
  assert.equal(p.count, 1);
  assert.equal(p.points.geometry.drawRange.count, 1);
  p.update(0.1);
  assert.equal(p.count, 0, "expired particle returns to the pool");
  assert.equal(p.points.geometry.drawRange.count, 0);
  p.emit({ x: 0, y: 1, z: 0, life: 1, size: 0.2, color: 0x00ff00 });
  p.update(0.01);
  assert.equal(p.count, 1, "pooled particle is reusable");
});

test("glowing sparks are capped near the eye, smoke and dust keep their size", () => {
  const shader = (additive: boolean) => (new Particles(1, additive, { value: 100 }).points.material as THREE.ShaderMaterial).vertexShader;
  const cap = /min\(psize \/ d, mix\(([\d.]+), 1\.0, smoothstep\(([\d.]+), ([\d.]+), d\)\)\)/.exec(shader(true));
  assert.ok(cap, "sparks have a near cap");
  const [small, near, far] = cap.slice(1).map(Number);
  assert.ok(small <= 0.05, "a spark at arm's length stays a spark");
  assert.ok(near >= 1 && far <= 10, "only close ones are held back");
  assert.match(shader(false), /min\(psize \/ d, 1\.0\)/);
});
