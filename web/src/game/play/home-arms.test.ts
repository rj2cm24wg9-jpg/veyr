import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import * as THREE from "three";
import { HOME_AXE_URL, HOME_BLADE_URL, HOME_SPEAR_URL, homeAxe, homeBlade, homeSpear } from "./home-arms.ts";
import { weaponModel } from "./weapons.ts";
import { BASE_ITEMS } from "../data/items.ts";
import { HOTBAR_SIZE, assignHotbarSlot, decodeHotbarAssignment, deriveHotbar, encodeHotbarAssignment, reconcileHotbar, stowedWeaponId } from "../systems/hotbar.ts";

const tris = (g: THREE.Object3D) => { let n = 0; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

for (const [name, id, make, most] of [["the Hearthforged Blade", "wpn_iron_sword", homeBlade, 120], ["the Riveted War Axe", "wpn_graveiron_axe", homeAxe, 76], ["the Ember-Tip Spear", "wpn_steel_spear", homeSpear, 32]] as const) {
  test(`on the Low tier ${name} is one draw, no heavier than the plain shape it replaces, and held where that was`, () => {
    const g = make(false), plain = weaponModel(id);
    // the plain axe is now only seen in grave iron, with a bone spike of ten triangles set on top
    assert.equal(tris(plain) - (id === "wpn_graveiron_axe" ? 10 : 0), most, "the plain shape of its family");
    assert.equal(g.children.length, 1);
    assert.ok(tris(g) <= most, `${tris(g)} triangles`);
    assert.ok(box(g).min.y < -0.1 && box(g).min.y > -0.4, "the hand closes on the handle");
  });
  test(`${name}: every piece of the small version is the right way out`, () => {
    const p = (make(false).children[0] as THREE.Mesh).geometry.attributes.position;
    const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(5)).join();
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i);
    // a piece is a run of triangles that share corners; its signed volume says which way it faces
    let seen = new Set<string>(), volume = 0, pieces = 0;
    const close = () => { if (seen.size) { pieces++; assert.ok(volume > 0, `piece ${pieces} is inside out`); } };
    for (let i = 0; i < p.count; i += 3) {
      const k = [key(i), key(i + 1), key(i + 2)];
      if (!k.some((x) => seen.has(x))) { close(); seen = new Set(); volume = 0; }
      k.forEach((x) => seen.add(x));
      volume += at(i).dot(at(i + 1).cross(at(i + 2)));
    }
    close();
    assert.ok(pieces >= 2);
  });
}

test("each reaches about as far as the plain shape did, and the axe bites toward +z", () => {
  for (const [id, make] of [["wpn_iron_sword", homeBlade], ["wpn_iron_axe", homeAxe], ["wpn_steel_spear", homeSpear]] as const)
    assert.ok(Math.abs(box(make(false)).max.y - box(weaponModel(id)).max.y) < 0.12, `${id}: ${box(make(false)).max.y}`);
  const b = box(homeAxe(false));
  assert.ok(b.max.z > 0.2 && b.max.z > -b.min.z, `${b.min.z} to ${b.max.z}`);
});

test("the game draws them, and the models wait where it looks", () => {
  for (const [id, look] of [["wpn_home_forged_blade", "homeblade"], ["wpn_home_forged_axe", "homeaxe"], ["wpn_home_tongspear", "homespear"]])
    assert.ok(weaponModel(id).children.some((c) => c.name.startsWith(look)), id);
  for (const url of [HOME_BLADE_URL, HOME_AXE_URL, HOME_SPEAR_URL]) assert.ok(existsSync(new URL("../../../public" + url, import.meta.url)), url);
});

test("what is made at home goes on the hotbar where the player puts it, survives a save there, and shows on the back", () => {
  const made = BASE_ITEMS.filter((d) => d.kind === "weapon" || d.kind === "consumable");
  for (const id of ["wpn_home_forged_blade", "wpn_home_forged_axe", "wpn_home_tongspear", "cons_home_salve"]) assert.ok(made.some((d) => d.id === id), id);
  const bag = made.map((d, i) => ({ uid: "u" + i, def: d.id, count: 1, equipped: false }));
  for (const [i, d] of made.entries()) {
    const at = i % HOTBAR_SIZE, slots = assignHotbarSlot(Array(HOTBAR_SIZE).fill(""), at, d.id, bag);
    assert.equal(slots[at], d.id);
    assert.deepEqual(reconcileHotbar(decodeHotbarAssignment(encodeHotbarAssignment(slots))!, bag), slots, d.id);
  }
  const three = ["", "wpn_home_forged_blade", "wpn_home_tongspear"];
  assert.equal(stowedWeaponId(three, "wpn_home_tongspear"), "wpn_home_forged_blade");
  assert.ok(deriveHotbar(bag.slice(0, 1)).includes(made[0].id), "and is there by itself for a player who never chose");
});
