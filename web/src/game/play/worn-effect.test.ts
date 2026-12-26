// What a worn trinket does for the hero, said in the HUD and shown in the world: only ever what the item and the armour rule really give.
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { heroGuard } from "../combat/hero-guard.ts";
import { PLAY_ITEMS } from "../data/items.ts";
import { armourCut } from "../data/progression.ts";
import { TrinketWear, WORN_TRINKETS } from "./worn-trinket.ts";
import { keptOff, wornLine, wornNow, wornShort } from "./worn-effect.ts";

const RUBY = "trk_home_ruby_amulet", RING = "trk_home_amethyst_ring", BELL = "trk_hound_bell";
const wear = (...defs: string[]) => defs.map((def) => ({ def, equipped: true }));
const SWORD = { def: "wpn_iron_sword", equipped: true };
function hero() {
  const group = new THREE.Group(), mesh = new THREE.Mesh();
  const bones = Object.fromEntries(["hips", "chest", "handR"].map((n) => { const b = new THREE.Bone(); mesh.add(b); return [n, b]; }));
  group.add(mesh);
  const w = new TrinketWear();
  const ward = () => group.getObjectByName("trinket-ward") as THREE.Mesh<THREE.BufferGeometry> | undefined;
  return { group, ward, run: (items: Parameters<TrinketWear["update"]>[0], n = 1) => { for (let i = 0; i < n; i++) w.update(items, { bones, mesh }, null, 0.05); } };
}

test("putting a trinket on shows its effect at once, taking it off removes it, and nothing stays in the scene", () => {
  for (const id of WORN_TRINKETS) {
    const h = hero();
    h.run([SWORD]);
    assert.equal(wornNow().id, "");
    assert.equal(h.ward(), undefined);
    h.run([SWORD, ...wear(id)]);
    assert.deepEqual(wornNow(), { id, news: { kind: "on", id, kept: 0 } });
    assert.ok(h.ward(), `${id} shows about the hero in the same frame`);
    assert.ok(h.ward()!.geometry.getAttribute("position").count / 3 <= 170, "small enough for the Low tier");
    h.run([SWORD, ...wear(id)], 60);
    assert.equal(h.ward(), undefined, "and is gone, draw and all, when it has been seen");
    h.run([SWORD, { def: id, equipped: false }]);
    assert.deepEqual(wornNow(), { id: "", news: { kind: "off", id, kept: 0 } });
    assert.ok(h.ward());
    h.run([SWORD], 60);
    assert.equal(h.ward(), undefined);
  }
});

test("a trinket already worn when the save opens puts its mark up without announcing itself", () => {
  const h = hero();
  h.run([], 5); // the bag has not come yet
  h.run([SWORD, ...wear(RUBY)]);
  assert.deepEqual(wornNow(), { id: RUBY, news: null });
  assert.equal(h.ward(), undefined);
});

test("the words are the item's own numbers", () => {
  for (const id of [RUBY, RING, "trk_home_sapphire_amulet"]) {
    const d = PLAY_ITEMS[id].defence;
    assert.equal(wornShort(id), `+${d}`);
    assert.equal(wornLine({ kind: "on", id, kept: 0 }), `+${d} defence`);
    assert.equal(wornLine({ kind: "off", id, kept: 0 }), `\u2212${d} defence`);
  }
  assert.match(PLAY_ITEMS[BELL].passive ?? "", /Hounds and wolves leave you be/);
  assert.equal(wornShort(BELL), "Calm");
});

test("what it kept off a blow is what the game's armour rule says would have landed without it", () => {
  for (const blow of [20, 45, 90]) for (const others of [[], ["arm_steel_chest", "arm_steel_legs"]]) {
    const items = wear(RUBY, ...others), of = (ids: string[]) => ids.reduce((n, id) => n + PLAY_ITEMS[id].defence, 0);
    const lost = blow * (1 - armourCut(of([RUBY, ...others]))), without = blow * (1 - armourCut(of(others)));
    assert.ok(Math.abs(keptOff(lost, items, RUBY) - (without - lost)) < 1e-9);
  }
  assert.equal(keptOff(20, wear(BELL), BELL), 0, "the bell turns no blows");
});

test("a real blow raises the ward and says how much it kept off; healing does not, nor does a blow with nothing worn", () => {
  const h = hero(), on = [SWORD, ...wear(RUBY)];
  heroGuard.hp = 100;
  h.run([SWORD]);
  heroGuard.hp = 60; h.run([SWORD]);
  assert.equal(h.ward(), undefined);
  h.run(on, 60);
  heroGuard.hp = 90; h.run(on);
  assert.equal(h.ward(), undefined);
  heroGuard.hp = 60; h.run(on);
  assert.deepEqual(wornNow().news, { kind: "kept", id: RUBY, kept: 3 });
  assert.ok(h.ward());
  h.run(on, 60);
  // small blows are not each rounded up: the points add up over several
  let told = 0;
  for (let i = 0; i < 10; i++) { const was = wornNow().news; heroGuard.hp -= 5; h.run(on); if (wornNow().news !== was) told += wornNow().news!.kept; }
  assert.equal(told, 5);
});
