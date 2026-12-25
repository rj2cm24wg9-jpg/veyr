import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { resolveMeshy18Held } from "../engine/meshy18.ts";
import { wronglyMarked } from "../engine/people-files.ts";
import { GLB_HELD, familyOf, secondHold, shieldCode, shieldSent, styleOf, weaponModel } from "./weapons.ts";

const size = (id: string) => new THREE.Box3().setFromObject(weaponModel(id)).getSize(new THREE.Vector3());

test("iron and steel shields are flat plates facing forward, and differ from each other", () => {
  const iron = size("arm_iron_shield"), kite = size("arm_steel_kite");
  for (const [name, s] of [["iron", iron], ["kite", kite]] as const) assert.ok(s.z < 0.2 && s.y > 0.5, `${name} is ${s.x.toFixed(2)} x ${s.y.toFixed(2)} x ${s.z.toFixed(2)}`);
  assert.ok(kite.y / kite.x > 1.4 && iron.y / iron.x < 1.3, "the kite is tall, the iron shield round-ish");
});

test("the shield another player is sent stays the tier they hold, and any code still means a shield", () => {
  for (const id of ["arm_iron_shield", "arm_steel_kite"]) assert.equal(shieldSent(shieldCode(id)), id);
  assert.equal(shieldSent(shieldCode("arm_stump_shield")), "shield");
  assert.equal(shieldSent(1), "shield");
  assert.ok(shieldCode(undefined) > 0);
  // what games already out there send and understand
  assert.deepEqual(["arm_stump_shield", "arm_iron_shield", "arm_steel_kite", "arm_gi_shield"].map(shieldCode), [1, 2, 3, 4]);
  assert.equal(shieldSent(99), "shield");
});

test("others hold a weapon as its owner does, one forged at home too", () => {
  const all = Object.values(PLAY_ITEMS).filter((i) => i.slot === "main");
  assert.ok(all.length > 40);
  for (const { id, family } of all) assert.equal(familyOf(id), family, id);
  assert.equal(familyOf("wpn_nothing"), "");
  for (const id of ["wpn_home_tongspear", "wpn_home_gold_greatsword", "wpn_home_steel_pick"]) assert.ok(secondHold(familyOf(id), false), `${id} is held in both hands`);
  assert.equal(styleOf(familyOf("wpn_home_silver_spear")), "spear");
  // and there is no second, shorter table for them to be looked up in
  assert.doesNotMatch(readFileSync(new URL("./remote.ts", import.meta.url), "utf8"), /data\/items/);
});

const SHIELDS = Object.values(PLAY_ITEMS).filter((i) => i.moveset === "shield");

test("every shield is drawn as itself, for its bearer and for everyone else", () => {
  assert.ok(SHIELDS.length >= 9);
  for (const { id, family = "", moveset } of SHIELDS) {
    assert.ok(size(id).y > 0.3, `${id} shows something from the first frame`);
    // the two plain wooden ones share the wooden round shield, by its own way in and by the code 1
    if (resolveMeshy18Held({ id, family, moveset })) assert.equal(shieldSent(shieldCode(id)), "shield");
    else {
      assert.equal(shieldSent(shieldCode(id)), id);
      assert.ok(GLB_HELD[id] || id === "arm_gi_shield", `${id} is still the plain plate`);
    }
  }
});

test("the modelled shields are one draw each, as large as shields are, with their grip in the fist", () => {
  const loader = readFileSync(new URL("../engine/models.ts", import.meta.url), "utf8");
  for (const [id, h] of Object.entries(GLB_HELD)) {
    if (h.own !== "suit") continue;
    assert.ok(loader.includes(`"${/shared_shield_(\w+)\.glb/.exec(h.url)![1]}"`), `${id}: the loader is not told that its pictures are KTX2`);
    const file = readFileSync(new URL(`../../../public${h.url}`, import.meta.url)), g = JSON.parse(file.toString("utf8", 20, 20 + file.readUInt32LE(12)));
    const p = g.meshes[0].primitives[0], { min, max } = g.accessors[p.attributes.POSITION];
    assert.equal(g.meshes.length * g.meshes[0].primitives.length, 1, `${id}: one draw`);
    assert.ok(g.accessors[p.indices].count / 3 <= 1400, `${id}: ${g.accessors[p.indices].count / 3} triangles`);
    assert.ok(max[1] > 0.36 && max[1] < 0.9 && max[0] - min[0] > 0.36 && max[0] - min[0] < 0.65, `${id}: ${(max[0] - min[0]).toFixed(2)} x ${max[1].toFixed(2)} m`);
    assert.deepEqual(wronglyMarked(h.url.slice("/models/".length)), [], id);
    // the bar is in the fist: a little behind it, never through the back of the hand
    assert.ok(min[2] + h.at[2] < -0.03 && min[2] + h.at[2] > -0.11, `${id}: the back reaches to ${(min[2] + h.at[2]).toFixed(3)}`);
    assert.ok(-h.at[1] > max[1] * 0.45 && -h.at[1] < max[1] * 0.75, `${id}: held at ${(-h.at[1] / max[1]).toFixed(2)} of its height`);
  }
});

test("black iron weapons are not flat black and carry gold the steel ones do not", () => {
  const colours = (id: string) => {
    const out: THREE.Color[] = [];
    weaponModel(id).traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshPhongMaterial | undefined;
      const c = (o as THREE.Mesh).geometry?.getAttribute("color");
      if (c) for (let i = 0; i < c.count; i++) out.push(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)));
      else if (m?.color) out.push(m.color);
    });
    return out.map((c) => c.getHex());
  };
  for (const id of ["wpn_blackiron_sword", "wpn_blackiron_mace"]) {
    assert.ok(colours(id).includes(0xb89244), `${id} has its gold`);
    assert.ok(!colours(id).includes(0x2a2c30) && !colours(id).includes(0x34363a), `${id} metal is lifted`);
  }
  assert.ok(!colours("wpn_steel_sword").includes(0xb89244));
});

test("the Grave Iron Ward is its own tall shield, here and on other players", () => {
  const ward = size("arm_gi_shield"), iron = size("arm_iron_shield"), kite = size("arm_steel_kite");
  assert.ok(ward.z < 0.2 && ward.y > 0.7, `flat and tall: ${ward.y.toFixed(2)} x ${ward.z.toFixed(2)}`);
  assert.ok(ward.y - iron.y > 0.05 && ward.x - kite.x > 0.05, "taller than the iron, broader than the kite");
  assert.equal(shieldSent(shieldCode("arm_gi_shield")), "arm_gi_shield");
});
