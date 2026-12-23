import assert from "node:assert/strict";
import test from "node:test";
import { interiorLabel, roomIssue } from "./home-interior.ts";
import { emptyHomestead, pieceKey, snapPiece, type Homestead } from "./homestead.ts";

/** A 4 m by 4 m room: cells 41..43 by -50..-48, a doorway in the near wall. */
function room(): Homestead {
  const plot = emptyHomestead();
  for (const x of [41, 43]) {
    for (const z of [-50, -48]) plot.pieces.push(snapPiece("roof", x, z, 0));
    plot.pieces.push(snapPiece(x === 41 ? "doorway" : "wall", x, -51, 0), snapPiece("wall", x, -47, 0));
  }
  for (const z of [-50, -48]) plot.pieces.push(snapPiece("wall", 40, z, 1), snapPiece("window", 44, z, 1));
  return plot;
}
const bed = snapPiece("bed", 43, -48, 0);

test("a closed, roofed room is indoors; a missing wall or roof says what it needs", () => {
  assert.equal(roomIssue(room(), bed), null);
  for (const p of room().pieces) {
    const plot = room();
    plot.pieces = plot.pieces.filter((q) => pieceKey(q) !== pieceKey(p));
    assert.ok(roomIssue(plot, bed), `open without ${p.kind} ${pieceKey(p)}`);
  }
  assert.equal(roomIssue(emptyHomestead(), bed), "a roof overhead");
});

test("a fence does not make a room", () => {
  const plot = room();
  plot.pieces = plot.pieces.map((p) => (p.kind === "window" ? { ...p, kind: "fence" } : p));
  assert.ok(roomIssue(plot, bed));
});

test("prompts say what the bed and the chest will do", () => {
  const plot = room(), key = pieceKey(bed);
  assert.equal(interiorLabel(plot, bed, key, 22, "x"), "Sleep until morning");
  assert.equal(interiorLabel(plot, bed, key, 12, "x"), "Rest in your own bed");
  assert.equal(interiorLabel(emptyHomestead(), bed, key, 22, "x"), "Set home respawn at this bedroll");
  const chest = snapPiece("chest", 41, -48, 0);
  assert.equal(interiorLabel(plot, chest, pieceKey(chest), 12, "Open storage chest"), "Open storage chest · empty");
  plot.chests[pieceKey(chest)] = [{ id: "mat_wood", n: 3 }];
  assert.equal(interiorLabel(plot, chest, pieceKey(chest), 12, "Open storage chest"), "Open storage chest · 1/16 full");
  const bench = snapPiece("bench", 41, -50, 0);
  assert.equal(interiorLabel(plot, bench, pieceKey(bench), 12, "Craft at your bench"), "Craft at your bench");
});
