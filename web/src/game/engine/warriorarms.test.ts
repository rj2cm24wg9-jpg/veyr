// CHAR-WARRIOR-01 arms: the Drive longsword (held contract) and the Poly Haven kite shield (round-shield contract).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SHIELDS01, WEAPONS05, resolveShield01Held, resolveWeapons01Held, weapons01Ktx2Urls, weapons01Url } from "./weapons01.ts";
import { resolveMeshy18Held } from "./meshy18.ts";
import { ITEMS, PLAY_ITEMS } from "../data/items.ts";

const at = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const GAME_TS = readFileSync(at("../Game.ts"), "utf8");
const REMOTE_TS = readFileSync(at("../play/remote.ts"), "utf8");

function gltf(file: string) {
  const buf = readFileSync(at("../../../public/models/" + file));
  return JSON.parse(buf.toString("utf8", 20, 20 + buf.readUInt32LE(12)));
}

function measure(file: string) {
  const j = gltf(file);
  const prims = j.meshes.flatMap((m: { primitives: { indices: number; attributes: { POSITION: number } }[] }) => m.primitives);
  const tris = prims.reduce((n: number, p: { indices: number }) => n + j.accessors[p.indices].count / 3, 0);
  // positions may be quantised (normalised int16, the metres in the node's scale and translation)
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const norm: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  j.meshes.forEach((m: { primitives: { attributes: { POSITION: number } }[] }, mi: number) => {
    const node = j.nodes.find((n: { mesh?: number }) => n.mesh === mi) ?? {};
    const s = node.scale ?? [1, 1, 1], t = node.translation ?? [0, 0, 0];
    for (const p of m.primitives) {
      const a = j.accessors[p.attributes.POSITION];
      const k = a.normalized ? 1 / norm[a.componentType] : 1;
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], a.min[i] * k * s[i] + t[i]);
        max[i] = Math.max(max[i], a.max[i] * k * s[i] + t[i]);
      }
    }
  });
  return { j, tris, min, size: max.map((v, i) => v - min[i]) };
}

test("the silver longsword is a textured hero prop standing on its pommel along +y", () => {
  assert.equal(WEAPONS05.length, 1);
  const a = WEAPONS05[0];
  const { j, tris, min, size } = measure(a.file);
  assert.equal(tris, a.tris);
  assert.ok(tris <= 3000, `${tris} tris`);
  assert.ok(j.extensionsRequired.includes("KHR_texture_basisu"));
  assert.ok(j.materials[0].pbrMetallicRoughness.baseColorTexture, "no base colour map");
  // the game's image light is weak: a fully metallic dark blade renders black (fit_drive_arms.py)
  assert.ok((j.materials[0].pbrMetallicRoughness.metallicFactor ?? 1) <= 0.6, "blade metalness not damped");
  assert.ok(Math.abs(min[1]) < 0.01, `foot at y = ${min[1]}`);
  assert.ok(size[1] > 1.0 && size[1] < 1.1, `length ${size[1]}`);
  assert.ok(size[1] > size[0] * 2 && size[0] > size[2], "not upright with the guard across x");
  assert.equal(a.licence, "CC0-1.0");
  assert.ok(PLAY_ITEMS.wpn_home_silver_sword, "the silver longsword is a home-forged item");
  assert.equal(resolveWeapons01Held({ id: "wpn_home_silver_sword" }), a);
});

test("the kite shield follows the round shield's contract and replaces it for the steel kite only", () => {
  assert.equal(SHIELDS01.length, 1);
  const s = SHIELDS01[0];
  const { j, tris, min, size } = measure(s.file);
  assert.equal(tris, s.tris);
  assert.ok(tris <= 3000, `${tris} tris`);
  assert.ok(j.extensionsRequired.includes("KHR_texture_basisu"));
  assert.ok(Math.abs(min[1]) < 0.01, `lowest point at y = ${min[1]}`);
  assert.ok(size[1] > 0.9 && size[1] < 1.0 && size[0] < size[1] && size[2] < 0.15, `size ${size}`);
  assert.equal(ITEMS.arm_steel_kite?.moveset, "shield");
  assert.equal(resolveShield01Held({ id: "arm_steel_kite" }), s);
  for (const id of ["arm_stump_shield", "arm_home_bronze_shield", "arm_iron_shield"]) {
    assert.equal(resolveShield01Held({ id }), null, id);
    // the iron heater has its own code-built shape, not the round shield
    if (ITEMS[id] && id !== "arm_iron_shield") assert.ok(resolveMeshy18Held({ id, family: ITEMS[id].family ?? "", moveset: ITEMS[id].moveset ?? "" }), id);
  }
  assert.ok(weapons01Ktx2Urls().includes(weapons01Url(s.file)), "the shield file is not routed to the KTX2 loader");
});

test("syncGear prefers the shield's own model, keeps its materials and keeps the stale guard", () => {
  const held = GAME_TS.slice(GAME_TS.indexOf("function syncGear"), GAME_TS.indexOf("function buildPlayer"));
  assert.ok(held.includes("resolveShield01Held({ id: shield.def })"));
  assert.ok(/shield01 \? weapons01Url\(shield01\.file\) : shield18 \? meshy18Url/.test(held));
  assert.ok(held.includes("tpl.scene.clone(true)"));
  assert.ok(held.includes("face.position.y = shield01 ? shield01.lift : -0.4 * 0.7;"));
  assert.ok(held.includes("if (shield01) model.position.set(...shield01.arm);"));
  // outside the forearm, not between it and the body
  assert.ok(SHIELDS01[0].arm[0] >= 0.1);
  assert.ok(SHIELDS01[0].lift < -0.2 && SHIELDS01[0].lift > -0.6);
  assert.ok(held.includes("if (serial !== heldVisualSerial || heldOff !== held) return;"));
});

test("remote players see the same textured held weapon, behind a stale guard, never flattened", () => {
  const gear = REMOTE_TS.slice(REMOTE_TS.indexOf("private gear("), REMOTE_TS.indexOf("if (!!n.sh !== this.shield)"));
  assert.ok(gear.includes("resolveWeapons01Held({ id: n.w })"));
  assert.ok(gear.includes("loadModel(weapons01Url(fit.file))"));
  assert.ok(gear.includes("tpl.scene.clone(true)"));
  assert.ok(gear.includes("if (this.held !== held || !parent) return;"));
  assert.ok(!gear.includes("flatten(") && !gear.includes("wearGlb"));
});
