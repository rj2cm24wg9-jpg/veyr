import { test } from "node:test";
import assert from "node:assert/strict";
import { clearLine, nextOnRoute, routeField, routeGrid } from "./raid-route.ts";
import { collisionOf, inGateway, readHomestead, snapPiece, wallBetween, type Piece } from "./homestead.ts";

/** A 6 m square of palisade round 0,0; `gap` leaves out the middle of the south side. */
const ring = (gap: boolean) => (x: number, z: number) => {
  const wall = (Math.abs(Math.abs(x) - 3) < 0.6 && Math.abs(z) < 3.6) || (Math.abs(Math.abs(z) - 3) < 0.6 && Math.abs(x) < 3.6);
  return !wall || (gap && z < 0 && Math.abs(x) < 0.5);
};
const walk = (open: (x: number, z: number) => boolean, x: number, z: number) => {
  const f = routeField(routeGrid(0, 0, open), 0, 0);
  for (let n = 0; n < 400 && Math.hypot(x, z) > 1; n++) {
    const to = nextOnRoute(f, x, z);
    if (!to) return null;
    const d = Math.hypot(to.x - x, to.z - z) || 1;
    x += ((to.x - x) / d) * 0.25; z += ((to.z - z) / d) * 0.25;
    assert.ok(open(x, z) || Math.abs(x) < 0.8, `walked into a wall at ${x}, ${z}`);
  }
  return Math.hypot(x, z);
};
test("a raider on the wrong side of a wall is led round to the gap", () => {
  const g = routeGrid(0, 0, ring(true));
  assert.equal(clearLine(g, 0, 15, 0, 0), false);
  assert.equal(clearLine(g, 0, -15, 0, 0), true);
  for (const [x, z] of [[0, 15], [15, 0], [-12, 12], [0, -15]]) assert.ok((walk(ring(true), x, z) ?? 99) <= 1);
});
test("with no gap there is no way in, and on open ground the way is straight", () => {
  assert.equal(walk(ring(false), 0, 15), null);
  assert.ok((walk(() => true, 10, 10) ?? 99) <= 1);
});
test("a wall stands between two sides of it, a doorway and a fence do not", () => {
  const at = (kind: Piece["kind"], turn = 0) => [snapPiece(kind, 1, -46, turn)];
  const across = (ps: Piece[]) => { const p = ps[0]; return p.turn % 2 ? wallBetween(ps, p.x! - 1, p.z!, p.x! + 1, p.z!) : wallBetween(ps, p.x!, p.z! - 1, p.x!, p.z! + 1); };
  for (const kind of ["wall", "palisade", "stone_wall"] as const) for (const turn of [0, 1]) assert.equal(across(at(kind, turn)), true, kind + turn);
  assert.equal(across(at("doorway")), false);
  assert.equal(across(at("fence")), false);
  const p = at("palisade")[0];
  assert.equal(wallBetween([p], p.x! - 3, p.z! - 1, p.x! - 3, p.z! + 1), false, "past its end");
  assert.equal(wallBetween([p], p.x!, p.z! + 0.6, p.x!, p.z! + 2), false, "both on one side");
});
test("a shut gate is a wall and an open one is not, whichever way it faces", () => {
  for (const turn of [0, 1, 2, 3]) {
    const g = snapPiece("gate", 1, -46, turn), side = turn % 2 === 1;
    const across = (p: Piece, off = 0) => side ? wallBetween([p], p.x! - 1, p.z! + off, p.x! + 1, p.z! + off) : wallBetween([p], p.x! + off, p.z! - 1, p.x! + off, p.z! + 1);
    assert.equal(across(g), true, "shut " + turn);
    assert.equal(across({ ...g, open: true }), false, "open " + turn);
    assert.equal(across({ ...g, open: true }, 0.93), true, "its post " + turn);
    assert.equal(inGateway(g, g.x!, g.z!), true);
    assert.equal(inGateway(g, g.x! + (side ? 0 : 1), g.z! + (side ? 1 : 0)), false);
  }
  // the leaves fold back to the side the piece faces, as its colliders do
  assert.ok(collisionOf({ ...snapPiece("gate", 1, -46, 0), open: true }).length > 2);
});
test("an open gate is kept with the plot, and nothing else can be open", () => {
  const plot = readHomestead({ pieces: [{ ...snapPiece("gate", 1, -46, 0), open: true }, { ...snapPiece("palisade", 3, -46, 0), open: true }], chests: {}, bed: null });
  assert.deepEqual(plot.pieces.map((p) => p.open), [true, undefined]);
});
