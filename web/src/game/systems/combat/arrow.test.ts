// ARCHERY-02: an arrow stops in the first foe in its line (a full draw goes on into one more), and the
// arrow you see is the library model, tip first along +Z.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ARROW_SPEED, arrowFlight, arrowPierce, arrowTargets } from "./bow.ts";
import { readGlb } from "../../engine/glbInfo.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const ARROW = here("../../../../public/models/shared_weapon_arrow_plain.glb");

test("a quick loose stops in the first foe; a full draw goes through into a second", () => {
  assert.equal(arrowPierce("light1"), 1);
  assert.equal(arrowPierce("light3"), 1);
  assert.equal(arrowPierce("heavy"), 2);
  const line = [{ d: 9, id: "far" }, { d: 2, id: "near" }, { d: 5, id: "mid" }];
  assert.deepEqual(arrowTargets(line, "light2").map((t) => t.id), ["near"]);
  assert.deepEqual(arrowTargets(line, "heavy").map((t) => t.id), ["near", "mid"]);
  assert.deepEqual(arrowTargets([], "heavy"), []);
  // two at the same distance: the one found first is struck first
  assert.deepEqual(arrowTargets([{ d: 3, id: "a" }, { d: 3, id: "b" }], "light1").map((t) => t.id), ["a"]);
  // the list given is not reordered
  assert.deepEqual(line.map((t) => t.id), ["far", "near", "mid"]);
});

test("the arrow's flight time follows its distance, never under one frame", () => {
  assert.equal(arrowFlight(ARROW_SPEED), 1);
  assert.equal(arrowFlight(0), 1 / 60);
  assert.equal(arrowFlight(-3), 1 / 60);
  assert.ok(arrowFlight(16) < 0.5, "a hunting-bow shot lands in under half a second");
});

test("the arrow model: library file, tip at the origin pointing along +Z, on the ground plane, light", () => {
  const g = readGlb(ARROW);
  assert.ok(g.tris > 0 && g.tris <= 3000, `${g.tris} tris within hero_prop`);
  assert.equal(g.images.length, 0, "flat colours, no textures");
  const b = readFileSync(ARROW);
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString("utf8"));
  assert.ok((json.nodes ?? []).every((n: { translation?: number[]; rotation?: number[]; scale?: number[] }) => !n.translation && !n.rotation && !n.scale), "no node transforms");
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const m of json.meshes) for (const p of m.primitives) {
    const a = json.accessors[p.attributes.POSITION];
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min[i]); hi[i] = Math.max(hi[i], a.max[i]); }
  }
  assert.ok(Math.abs(hi[2]) < 0.005, `tip at z = 0 (max z ${hi[2]})`);
  assert.ok(Math.abs(lo[2] + 0.75) < 0.01, `0.75 m long, nock at z = -0.75 (min z ${lo[2]})`);
  assert.ok(Math.abs(lo[1]) < 0.005, `lowest point on y = 0 (${lo[1]})`);
  assert.ok(hi[0] - lo[0] < 0.15 && hi[1] - lo[1] < 0.15, "a slim arrow, not a block");
});

test("the arrow is registered and credited as the library's CC0 Quaternius arrow", () => {
  const reg = readFileSync(here("../../../../../Docs/art/ASSET_REGISTER.csv"), "utf8").split("\n").find((l) => l.startsWith("models/shared_weapon_arrow_plain.glb,"));
  assert.ok(reg, "register row");
  assert.match(reg!, /,https:\/\/opengameart\.org\/content\/lowpoly-medieval-weapons,CC0-1\.0,Quaternius,/);
  assert.match(readFileSync(here("../../../../../CREDITS.md"), "utf8"), /shared_weapon_arrow_plain\.glb/);
});
