import assert from "node:assert/strict";
import test from "node:test";
import { Group, MeshLambertMaterial } from "three";
import { BUILD, emptyHomestead, pieceKey, piecePoint, snapPiece } from "../systems/homestead.ts";
import { bedrollGeometry, createHomeBed, homeBedGeometry } from "./bedroll.ts";

test("only the bed the player wakes at is made up, and it stops being so when it goes", () => {
  const root = new Group();
  const view = createHomeBed(root, new MeshLambertMaterial(), () => 2);
  const a = snapPiece("bed", 9, -46, 0), b = snapPiece("bed", 13, -46, 1);
  const plot = { ...emptyHomestead(), pieces: [a, b] };
  const mark = () => root.getObjectByName("Homestead home bed");
  view.refresh(plot);
  assert.equal(mark(), undefined, "a new bed is nobody's yet");
  view.refresh({ ...plot, bed: pieceKey(b) });
  const at = piecePoint(b);
  assert.deepEqual([mark()!.visible, mark()!.position.x, mark()!.position.y, mark()!.position.z], [true, at.x, 2, at.z]);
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
