// BOW-MODELS-01: the four higher bows' held models (Quaternius CC0, library assets turned onto the held contract).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WEAPONS03, WEAPONS04, resolveWeapons01Held } from "./weapons01.ts";
import { ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const REGISTER = readFileSync(at("../../../../Docs/art/ASSET_REGISTER.csv"), "utf8");
const CREDITS = readFileSync(at("../../../../CREDITS.md"), "utf8");

type Prim = { indices: number; attributes: { POSITION: number }; material: number };
function gltf(file: string) {
  const buf = readFileSync(at("../../../public/models/" + file));
  return JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
}
/** World bounds over every primitive (the file is one joined mesh with no node transform). */
function bounds(j: { meshes: { primitives: Prim[] }[]; accessors: { min: number[]; max: number[] }[]; nodes: { rotation?: number[]; scale?: number[]; translation?: number[] }[] }) {
  for (const n of j.nodes) assert.ok(!n.rotation && !n.scale && !n.translation, "node carries a transform; apply it in Blender");
  const prims = j.meshes.flatMap((m) => m.primitives);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    const a = j.accessors[p.attributes.POSITION];
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min[i]); hi[i] = Math.max(hi[i], a.max[i]); }
  }
  return { prims, lo, hi };
}

test("the higher bows each have a held model in the left hand", () => {
  assert.deepEqual(WEAPONS04.flatMap((a) => a.itemIds), ["wpn_oak_longbow", "wpn_horn_recurve", "wpn_ironwood_warbow", "wpn_ember_bow"]);
  for (const a of WEAPONS04) {
    assert.equal(a.hand, "L", a.file);
    assert.equal(a.itemIds.length, 1, a.file);
    assert.equal(ITEMS[a.itemIds[0]]?.family, "bow", a.itemIds[0]);
    assert.equal(resolveWeapons01Held({ id: a.itemIds[0] }), a);
    assert.notEqual(a.file, WEAPONS03[0].file);
  }
});

test("each bow file is within budget, flat-coloured, stands along +Y on its foot and is gripped halfway up", () => {
  for (const a of WEAPONS04) {
    const j = gltf(a.file);
    const { prims, lo, hi } = bounds(j);
    const tris = prims.reduce((n, p) => n + j.accessors[p.indices].count / 3, 0);
    assert.equal(tris, a.tris, a.file);
    assert.ok(tris <= 3000, a.file);
    assert.ok(!j.images, `${a.file}: has a texture; these are flat-coloured`);
    assert.ok(Math.abs(lo[1]) < 0.005, `${a.file}: foot at y = ${lo[1]}`);
    const size = hi.map((v, i) => v - lo[i]);
    assert.ok(size[1] >= 1.3 && size[1] <= 1.75, `${a.file}: ${size[1]} m tall`);
    assert.ok(size[1] > size[0] * 2 && size[1] > size[2] * 2, `${a.file}: not modelled along +Y`);
    // the grip sits on the hand: halfway up, on the vertical axis
    assert.ok(Math.abs(-a.fit.at[1] - size[1] / 2) < 0.01, `${a.file}: grip ${-a.fit.at[1]} m, half height ${size[1] / 2} m`);
    assert.ok(a.fit.rot.every((r) => r === 0) && a.fit.scale === 1, `${a.file}: fix the pivot in Blender, not in code`);
    // string on the archer's side (glTF -Z), belly away (+Z): the source bows' string side is their deepest point
    assert.ok(-lo[2] > hi[2], `${a.file}: the string is not towards the archer`);
  }
});

test("the ember bow's string glows and the others do not", () => {
  for (const a of WEAPONS04) {
    const glows = gltf(a.file).materials.some((m: { emissiveFactor?: number[] }) => (m.emissiveFactor ?? [0, 0, 0]).some((v) => v > 0));
    assert.equal(glows, a.itemIds[0] === "wpn_ember_bow", a.file);
  }
});

test("each bow is registered CC0 with its source and credited", () => {
  for (const a of WEAPONS04) {
    assert.equal(a.licence, "CC0-1.0");
    const row = REGISTER.split("\n").find((l) => l.startsWith(`models/${a.file},`));
    assert.ok(row, `${a.file}: no row in ASSET_REGISTER.csv`);
    assert.ok(row.includes(",CC0-1.0,Quaternius,"), `${a.file}: register row is not CC0 / Quaternius`);
    assert.ok(row.includes("opengameart.org/content/lowpoly-medieval-weapons"), `${a.file}: no source URL`);
    assert.ok(CREDITS.includes("`" + a.file + "`"), `${a.file}: not in CREDITS.md`);
  }
});
