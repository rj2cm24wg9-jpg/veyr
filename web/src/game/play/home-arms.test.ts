import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";
import * as THREE from "three";
import { homeAxe, homeBlade, homeSpear } from "./home-arms.ts";
import { weaponModel } from "./weapons.ts";
// @ts-expect-error plain script
import { MODELS, SEAM } from "../../../scripts/home-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as KING } from "../../../scripts/king-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as BOSS } from "../../../scripts/boss-arms/seam.mjs";
// @ts-expect-error plain script
import { SEAM as TRINKETS, wire } from "../../../scripts/worn-trinkets/seam.mjs";

const tris = (g: THREE.Object3D) => { let n = 0; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) n += (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3; }); return n; };
const box = (g: THREE.Object3D) => new THREE.Box3().setFromObject(g);

for (const [name, id, make, most] of [["the Hearthforged Blade", "wpn_iron_sword", homeBlade, 120], ["the Riveted War Axe", "wpn_iron_axe", homeAxe, 76], ["the Ember-Tip Spear", "wpn_steel_spear", homeSpear, 32]] as const) {
  test(`on the Low tier ${name} is one draw, no heavier than the plain shape it replaces, and held where that was`, () => {
    const g = make(false), plain = weaponModel(id);
    assert.equal(tris(plain), most, "the plain shape of its family");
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

test("the seam fits the files in this tree, once, alone or with the other weapons' seams in either order", () => {
  const web = new URL("../../../", import.meta.url);
  for (const f of new Set<string>(SEAM.map((s: { file: string }) => s.file))) {
    const src = readFileSync(new URL(f, web), "utf8");
    for (const order of [[SEAM], [SEAM, KING, BOSS, TRINKETS], [TRINKETS, BOSS, KING, SEAM]]) {
      const wired = order.reduce((s, seam) => wire(f, s, seam), src);
      for (const s of order.flat()) if (s.file === f) assert.equal(wired.split(s.add).length, 2, s.add);
    }
    assert.throws(() => wire(f, "nothing here", SEAM), /stands 0 times/);
  }
  for (const m of MODELS) {
    assert.ok(existsSync(new URL(m.from, new URL("scripts/home-arms/", web))), m.file);
    assert.equal(m.row.replace(/"[^"]*"/g, "").split(",").length, 12, "a register row has twelve columns");
  }
});

test("with the seam in, what is made at home can go on the hotbar, survive a save there, and show on the back", async () => {
  const web = new URL("../../../", import.meta.url), f = "src/game/systems/hotbar.ts";
  const wired = wire(f, readFileSync(new URL(f, web), "utf8"), SEAM).replace("../data/items.ts", new URL("src/game/data/items.ts", web).href);
  const bar = await import("data:text/javascript," + encodeURIComponent(stripTypeScriptTypes(wired)));
  const bag = ["wpn_home_forged_blade", "wpn_home_forged_axe", "wpn_home_tongspear"].map((def, i) => ({ uid: "u" + i, def, count: 1, equipped: i === 0 }));
  let slots: string[] = Array(bar.HOTBAR_SIZE).fill("");
  bag.forEach((s, i) => { slots = bar.assignHotbarSlot(slots, i, s.def, bag); });
  assert.deepEqual(slots.slice(0, 3), bag.map((s) => s.def));
  assert.deepEqual(bar.decodeHotbarAssignment(bar.encodeHotbarAssignment(slots)), slots);
  assert.equal(bar.stowedWeaponId(slots, "wpn_home_tongspear"), "wpn_home_forged_blade");
});
