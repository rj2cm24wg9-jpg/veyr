import assert from "node:assert/strict";
import test from "node:test";
import { Group, MeshLambertMaterial, ShaderLib, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { BUILD, emptyHomestead, pieceKey, piecePoint, snapPiece } from "../systems/homestead.ts";
import { candlelit, flicker } from "./candlelight.ts";
import { bedrollGeometry, createHomeBed, homeBedGeometry } from "./bedroll.ts";

test("only the bed the player wakes at is made up, and it stops being so when it goes", () => {
  const root = new Group();
  const candle = candlelit(new MeshLambertMaterial());
  const view = createHomeBed(root, new MeshLambertMaterial(), () => 2, candle);
  const a = snapPiece("bed", 9, -46, 0), b = snapPiece("bed", 13, -46, 1);
  const plot = { ...emptyHomestead(), pieces: [a, b] };
  const mark = () => root.getObjectByName("Homestead home bed");
  view.refresh(plot);
  assert.equal(mark(), undefined, "a new bed is nobody's yet");
  assert.equal(candle.value.w, 0, "and no candle burns");
  view.refresh({ ...plot, bed: pieceKey(b) });
  const at = piecePoint(b);
  assert.deepEqual([mark()!.visible, mark()!.position.x, mark()!.position.y, mark()!.position.z], [true, at.x, 2, at.z]);
  // turned once, the pillow end and its candle point along +x
  assert.ok(candle.value.w > 0 && Math.abs(candle.value.x - (at.x + 0.66)) < 1e-6 && Math.abs(candle.value.z - (at.z - 0.77)) < 1e-6, String(candle.value.toArray()));
  view.refresh({ ...plot, bed: pieceKey(a) });
  assert.equal(mark()!.position.x, piecePoint(a).x, "choosing another bed moves it");
  view.uncover(b);
  assert.equal(mark()!.visible, true, "salvaging another bed leaves it be");
  view.uncover(a);
  assert.equal(mark()!.visible, false, "its own highlight shows");
  view.uncover(null);
  assert.equal(mark()!.visible, true);
  view.refresh({ ...plot, pieces: [b], bed: null });
  view.uncover(null);
  assert.equal(mark()!.visible, false);
  assert.equal(candle.value.w, 0, "salvaging the bed puts the candle out");
  view.dispose();
});

test("both beds stand on the ground inside their own cell, and stay light", () => {
  for (const make of [bedrollGeometry, homeBedGeometry]) {
    const g = make();
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    assert.ok(min.y > -0.01 && Math.max(-min.x, max.x, -min.z, max.z) < 0.96, JSON.stringify([min, max]));
    assert.ok(g.index!.count / 3 < 900, `${g.index!.count / 3} triangles`);
  }
  assert.deepEqual(BUILD.bed.cost, [["mat_wood", 2], ["mat_fibre", 2]]);
});

test("the candle is worked into the material three ships, and only breathes", () => {
  const material = new MeshLambertMaterial();
  candlelit(material);
  const shader = { uniforms: {}, fragmentShader: ShaderLib.lambert.fragmentShader } as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as unknown as WebGLRenderer);
  assert.ok("uCandle" in shader.uniforms && shader.fragmentShader.includes("uniform vec4 uCandle;"));
  for (let t = 0; t < 60; t += 1 / 60) {
    assert.ok(Math.abs(flicker(t) - 1) <= 0.0801);
    assert.ok(Math.abs(flicker(t + 1 / 60) - flicker(t)) < 0.02, "no jump from one frame to the next");
  }
});
