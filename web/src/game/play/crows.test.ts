import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLEAR, Crows, GUARDED, MAX_FLOCKS, NOTICE, PER_FLOCK, REACH, SETTLE, STARTLE, crowGeometry, type CrowEnv } from "./crows.ts";

const seeded = () => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647); };
const dead = { key: "d1", x: 0, y: 0, z: 0 };
function world(over: Partial<CrowEnv> = {}) {
  const heard = { caws: 0, flushes: 0 };
  const e: CrowEnv = { carrion: [dead], players: [{ x: 60, z: 0 }], wolves: [], me: { x: 60, z: 0 }, dark: 0, ground: () => 0, caw: () => heard.caws++, flush: () => heard.flushes++, ...over };
  const crows = new Crows(seeded());
  const run = (s: number) => { for (let t = 0; t < s; t += 1 / 30) crows.update(1 / 30, e); };
  return { crows, e, run, heard };
}

test("crows come to a kill, wheel over it calling, then drop to feed once nothing guards it", () => {
  const { crows, run, heard } = world();
  run(NOTICE - 0.5);
  assert.equal(crows.flocks.length, 0, "not at once");
  assert.equal(crows.mesh.visible, false, "and nothing is drawn");
  run(1);
  assert.equal(crows.flocks[0].mood, "wheel");
  assert.equal(crows.mesh.count, PER_FLOCK);
  run(30);
  const f = crows.flocks[0];
  assert.equal(f.mood, "feed");
  assert.ok(f.birds.every((b) => b.down > 0.9 && Math.hypot(b.x, b.z) < 2 && Math.abs(b.y) < 0.1), "all on the ground beside it");
  assert.ok(heard.caws >= 3);
});

test("a wolf on its kill keeps them in the air until it leaves", () => {
  const { crows, e, run } = world({ wolves: [{ x: GUARDED - 2, z: 0 }] });
  run(40);
  assert.equal(crows.flocks[0].mood, "wheel");
  assert.ok(crows.flocks[0].birds.every((b) => b.y > 2));
  e.wolves = [];
  run(SETTLE + 1);
  assert.equal(crows.flocks[0].mood, "feed");
});

test("walking in puts them up once; they stay up while anyone is near and come back after", () => {
  const { crows, e, run, heard } = world();
  run(35);
  e.players = [{ x: STARTLE + 1, z: 0 }];
  run(1);
  assert.equal(crows.flocks[0].mood, "feed", "not yet close enough");
  e.players = [{ x: STARTLE - 1, z: 0 }];
  run(3);
  assert.equal(heard.flushes, 1);
  assert.ok(crows.flocks[0].birds.every((b) => b.y > 1.8), "clear of the ground within three seconds");
  e.players = [{ x: CLEAR - 1, z: 0 }];
  run(20);
  assert.equal(crows.flocks[0].mood, "wheel");
  e.players = [{ x: CLEAR + 1, z: 0 }];
  run(12);
  assert.equal(crows.flocks[0].mood, "feed");
  assert.equal(heard.flushes, 1);
});

test("once the carcass is dressed, or night falls, they fly off and the draw goes with them", () => {
  for (const change of [{ carrion: [] }, { dark: 1 }] as Partial<CrowEnv>[]) {
    const { crows, e, run } = world();
    run(30);
    Object.assign(e, change);
    run(1);
    assert.equal(crows.flocks[0].mood, "leave");
    run(12);
    assert.equal(crows.flocks.length, 0);
    assert.equal(crows.mesh.visible, false);
  }
});

test("never more than MAX_FLOCKS, and none for a carcass far out of sight", () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ key: "k" + i, x: i * 10, y: 0, z: 0 }));
  const { crows, run } = world({ carrion: many });
  run(20);
  assert.equal(crows.flocks.length, MAX_FLOCKS);
  assert.ok(crows.mesh.count <= PER_FLOCK * MAX_FLOCKS);
  const away = world({ me: { x: REACH + 5, z: 0 } });
  away.run(20);
  assert.equal(away.crows.flocks.length, 0);
});

test("the crow is light, stands on the ground and faces +z", () => {
  const g = crowGeometry();
  g.computeBoundingBox();
  assert.ok(g.getAttribute("position").count / 3 <= 90, "at most 90 triangles");
  assert.ok(Math.abs(g.boundingBox!.min.y) < 1e-6);
  assert.ok(g.boundingBox!.max.z > 0.3 && g.boundingBox!.max.x > 0.5);
});

test("the shader chunks the wing beat hooks into still exist in three", () => {
  const src = readFileSync(new URL("../../../node_modules/three/src/renderers/shaders/ShaderLib/meshlambert.glsl.js", import.meta.url), "utf8");
  for (const c of ["common", "begin_vertex"]) assert.ok(src.includes(`#include <${c}>`), c);
});
