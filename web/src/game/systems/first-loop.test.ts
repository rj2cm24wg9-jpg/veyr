import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRead } from "../../ui/boardRead.ts";
import { nearestSpot, onLoopMark, setLoopMark } from "../world/loop-mark-spot.ts";
import { firstLoop, type LoopView } from "./first-loop.ts";

const at = (objective: string, v: Partial<LoopView> = {}, bag: Record<string, number> = {}) =>
  firstLoop({ objective, ember: false, read: true, begun: true, count: (id) => bag[id] ?? 0, ...v });

test("wake, read, speak, gather, make, return, done: one step at a time", () => {
  const line = [
    at("Speak to Tanic", { read: false }), at("Speak to Tanic"), at("Make an edge"), at("Make an edge", {}, { mat_flint: 1 }),
    at("Make an edge", {}, { mat_flint: 2 }), at("Make an edge", {}, { mat_flint: 3, mat_wood: 1 }), at("Show Tanic your knife"), at("Speak to Sera", { ember: true }),
  ];
  assert.deepEqual(line.map((c) => [c!.stage, c!.step, c!.mark]), [
    ["read", 1, "board"], ["speak", 2, null], ["gather", 3, "mat_flint"], ["gather", 3, "mat_flint"],
    ["gather", 3, "mat_wood"], ["make", 4, null], ["return", 5, null], ["done", 5, "board"],
  ]);
  assert.deepEqual(line.slice(2, 6).map((c) => c!.needs.map((n) => `${n.name} ${n.have}/${n.n}`)), [
    ["Flint 0/2", "Wood 0/1"], ["Flint 1/2", "Wood 0/1"], ["Flint 2/2", "Wood 0/1"], ["Flint 2/2", "Wood 1/1"],
  ]);
  assert.equal(line[4]!.title, "Gather wood");
  assert.match(line[7]!.where, /^Next: Speak to Sera,/, "the next objective is never hidden");
});

test("the board is not a gate, and nobody else is interrupted", () => {
  assert.equal(at("Make an edge", { read: false })!.stage, "gather", "going straight to Tanic is fine");
  assert.equal(at("Gather for a Stone Knife")!.stage, "gather", "the first-steps tracker's words mean the same step");
  assert.equal(at("Bring Old Penn four fibre"), null, "following other work: the ordinary tracker");
  assert.equal(at("Find Cookie's Castle", { ember: true, begun: false }), null, "an old character never sees it");
});

test("a finished step never strands the player: crafting and equipping are one tap from the card", () => {
  assert.equal(at("Make an edge", {}, { mat_flint: 2, mat_wood: 1 })!.act, "craft");
  assert.equal(at("Make an edge", {}, { mat_flint: 1 })!.act, undefined, "nothing to tap while still gathering");
  const bare = at("Show Tanic your knife", { sheathed: "Stone Knife" })!;
  assert.deepEqual([bare.stage, bare.title, bare.act], ["equip", "Equip your weapon", "equip"]);
  assert.equal(at("Show Tanic your knife")!.stage, "return", "with it in hand, straight back to Tanic");
});

test("reading the board again after Tanic closes the loop for good", () => {
  assert.equal(nextRead("", false), "read");
  assert.equal(nextRead("new", false), "read");
  assert.equal(nextRead("read", true), "over");
  assert.equal(nextRead("new", true), "over", "even if it is the first reading");
  assert.equal(nextRead("", true), "", "a character from before the board stays out of it");
});

test("the marker goes to the nearest spot that still has something", () => {
  const spot = (item: string, x: number, scale = 1, seam?: unknown) => ({ item, x, z: 0, mesh: { scale: { x: scale } }, seam });
  const nodes = [spot("mat_flint", 2, 0.35), spot("mat_wood", 1), spot("mat_flint", 9), spot("mat_flint", 5), spot("mat_flint", 3, 1, {})];
  assert.equal(nearestSpot(nodes, "mat_flint", 0, 0)!.x, 5);
  assert.equal(nearestSpot(nodes, "mat_copper", 0, 0), null);
  // a felled tree: still in the list, its place in the shared canopy sized to nothing
  const trees = { scale: { x: 1 }, instanceMatrix: { array: [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,1, 1,0,0,0, 0,1,0,0, 0,0,1,0, 7,0,0,1] } };
  assert.equal(nearestSpot([{ item: "mat_wood", x: 1, z: 0, mesh: trees }, { item: "mat_wood", x: 7, z: 0, mesh: trees }], "mat_wood", 0, 0)!.x, 7);
  setLoopMark("board");
  const heard: unknown[] = [];
  onLoopMark((m) => heard.push(m)); // a world built after the interface asked still hears it
  setLoopMark("mat_flint"); setLoopMark("mat_flint"); setLoopMark(null);
  assert.deepEqual(heard, ["board", "mat_flint", null]);
});
