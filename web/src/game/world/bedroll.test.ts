import assert from "node:assert/strict";
import test from "node:test";
import { Group, MeshLambertMaterial, Raycaster, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { BUILD, emptyHomestead, pieceKey, piecePoint, snapPiece, type Homestead } from "../systems/homestead.ts";
import { candlelit, FLAME, flicker, lampsOf } from "./candlelight.ts";
import { bedrollGeometry, createHomeBed, homeBedGeometry } from "./bedroll.ts";

test("only the bed the player wakes at is made up, and it stops being so when it goes", () => {
  const root = new Group();
  const view = createHomeBed(root, new MeshLambertMaterial(), () => 2);
  const candles = (p: Homestead) => lampsOf(p, () => 2);
  const a = snapPiece("bed", 9, -46, 0), b = snapPiece("bed", 13, -46, 1);
  const plot = { ...emptyHomestead(), pieces: [a, b] };
  const mark = () => root.getObjectByName("Homestead home bed");
  view.refresh(plot);
  assert.equal(mark(), undefined, "a new bed is nobody's yet");
  assert.equal(candles(plot).length, 0, "and no candle burns");
  view.refresh({ ...plot, bed: pieceKey(b) });
  const at = piecePoint(b);
  assert.deepEqual([mark()!.visible, mark()!.position.x, mark()!.position.y, mark()!.position.z], [true, at.x, 2, at.z]);
  // turned once, the pillow end and its candle point along +x
  const [candle, ...more] = candles({ ...plot, bed: pieceKey(b) });
  assert.ok(!more.length && candle.bright > 0 && Math.abs(candle.x - (at.x + 0.66)) < 1e-6 && Math.abs(candle.z - (at.z - 0.77)) < 1e-6, JSON.stringify(candle));
  // the candle stands outside the bed's own frame, and still salvages the bed
  const aim = new Raycaster(new Vector3(at.x + 0.66, 5, at.z - 0.77), new Vector3(0, -1, 0));
  assert.equal(aim.intersectObject(view.target()!.mesh, false)[0]?.point.y.toFixed(2), (2 + FLAME.y + 0.055).toFixed(2));
  assert.equal(view.target()!.piece, b);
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
  assert.equal(candles({ ...plot, pieces: [b], bed: null }).length, 0, "salvaging the bed puts the candle out");
  assert.equal(view.target(), null, "and leaves nothing to aim at");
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
  assert.ok("uLamp" in shader.uniforms && "uWalls" in shader.uniforms && /uniform vec4 uLamp\[/.test(shader.fragmentShader) && shader.fragmentShader.includes("uniform highp sampler2D uWalls;"));
  for (let t = 0; t < 60; t += 1 / 60) {
    assert.ok(Math.abs(flicker(t) - 1) <= 0.0801);
    assert.ok(Math.abs(flicker(t + 1 / 60) - flicker(t)) < 0.02, "no jump from one frame to the next");
  }
});
