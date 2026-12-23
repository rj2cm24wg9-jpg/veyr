import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import * as THREE from "three";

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

const { buildWarbandApproach } = await import("./warband-approach.ts");
const { createHomesteadView } = await import("./homestead-view.ts");
const { emptyHomestead, snapPiece } = await import("../systems/homestead.ts");
const { Colliders } = await import("./collide.ts");
const { DOOR, FOOT, WATCHPOST } = await import("./warden-line.ts");
const { GATE, POST, STAKES, STAND, STANDARD } = await import("./warband-line.ts");
const { TOYS } = await import("./toy-road-line.ts");

type P = { x: number; z: number };
type Piece = ReturnType<typeof snapPiece>;
const WALKER = 0.42; // Game.ts: the player's own circle against the world

/** The homestead with our scenery round it, and the same homestead on bare ground. */
function worlds() {
  const world = new THREE.Group(), col = new Colliders(), bare = new Colliders(), home = createHomesteadView(col, () => 0), alone = createHomesteadView(bare, () => 0);
  world.add(home.root);
  buildWarbandApproach(world, () => 0, col, "high");
  return { col, bare, build: (pieces: Piece[]) => { for (const v of [home, alone]) v.refresh({ ...emptyHomestead(), pieces }, true); } };
}

/** Everywhere a player can get to from the edge of the square round `at`. */
function flood(col: InstanceType<typeof Colliders>, at: P, reach = 8, step = 0.14) {
  const n = Math.ceil((reach * 2) / step), free = new Uint8Array(n * n), got = new Uint8Array(n * n), todo: number[] = [];
  for (let i = 0; i < n * n; i++) free[i] = col.hit(at.x - reach + (i % n) * step, at.z - reach + Math.floor(i / n) * step, WALKER) ? 0 : 1;
  const go = (i: number) => { if (free[i] && !got[i]) { got[i] = 1; todo.push(i); } };
  for (let i = 0; i < n; i++) { go(i); go(n * (n - 1) + i); go(i * n); go(i * n + n - 1); }
  while (todo.length) {
    const i = todo.pop()!, x = i % n;
    if (x) go(i - 1);
    if (x < n - 1) go(i + 1);
    if (i >= n) go(i - n);
    if (i < n * (n - 1)) go(i + n);
  }
  return { free, got };
}

const side = (p: P & { yaw: number }, u: number) => ({ x: p.x + Math.cos(p.yaw) * u, z: p.z - Math.sin(p.yaw) * u });
const SITES = { door: DOOR, "a foot of the door": side(DOOR, FOOT + 0.15), "the watch-post": WATCHPOST, gate: GATE, "a post of the gate": side(GATE, POST), stakes: STAKES[0], stand: STAND, standard: STANDARD, wagon: TOYS[1] };

test("no homestead can be shut in, or shut off, by anything of ours", () => {
  const { col, bare, build } = worlds();
  let seed = 7, made = 0;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [name, at] of Object.entries(SITES)) for (let k = 0; k < 24; k++) {
    // a few runs of wall, fence and doorway, near enough to crowd it from any side
    const pieces = Array.from({ length: 3 + Math.floor(rnd() * 14) }, () => snapPiece(["wall", "fence", "doorway", "chest"][Math.floor(rnd() * 4)], at.x + (rnd() - 0.5) * 9, at.z + (rnd() - 0.5) * 9, Math.floor(rnd() * 4)));
    build(pieces);
    const ours = flood(col, at), theirs = flood(bare, at);
    let lost = 0;
    for (let i = 0; i < ours.free.length; i++) if (ours.free[i] && theirs.got[i] && !ours.got[i]) lost++;
    assert.ok(lost < 4, `${name}, homestead ${k}: ${lost} spots cut off by scenery`); // (a lone corner of the grid is not a place)
    made++;
  }
  assert.equal(made, 216);
});

test("a doorway built where a foot or a post stands can be walked through, and it stands again when the doorway goes", () => {
  const { col, build } = worlds();
  for (const p of [side(DOOR, FOOT + 0.15), side(DOOR, -FOOT - 0.15), side(GATE, POST), side(GATE, -POST)]) {
    build([]);
    assert.ok(col.hit(p.x, p.z, WALKER));
    const door = snapPiece("doorway", p.x, p.z, 0);
    build([door]);
    for (let d = -0.7; d <= 0.7; d += 0.1) assert.ok(!col.hit(door.x!, door.z! + d, WALKER), `${d.toFixed(1)} m through it`); // (as far as ROOM promises)
    assert.ok(!col.hit(p.x + 1.2, p.z + 1.2, 0.1));
    build([]);
    assert.ok(col.hit(p.x, p.z, WALKER));
  }
});

test("a homestead well clear of them leaves the door and the gate as they are", () => {
  const { col, build } = worlds();
  for (const [at, u] of [[DOOR, FOOT + 0.15], [GATE, POST]] as const) {
    build([snapPiece("wall", at.x + 12, at.z, 0), snapPiece("wall", at.x, at.z + 12, 1)]);
    for (const k of [-1, 1]) { const p = side(at, k * u); assert.ok(col.hit(p.x, p.z, 0.1)); }
  }
});
