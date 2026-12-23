import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { dyeHero } from "./hero-dye.ts";
import { HEROES, PICKABLE } from "../heroes.ts";
import { HAIRS, SKINS, heroLook, lookToHuman } from "../look.ts";

const NAMES = ["hair", "skin_head", "skin_body", "cloak", "leather"];
const mats = NAMES.map((name) => Object.assign(new THREE.MeshStandardMaterial(), { name }));
const body = () => new THREE.Group().add(...mats.map((m) => new THREE.Mesh(new THREE.BufferGeometry(), m)));
const worn = (g: THREE.Object3D) => g.children.map((c) => (c as THREE.Mesh).material as THREE.MeshStandardMaterial);

test("a hero in their own colours keeps the painted materials", () => {
  const g = body();
  dyeHero(g, lookToHuman(heroLook(0)));
  assert.deepEqual(worn(g), mats);
});

test("each colour option changes its own part of a modelled hero and nothing else", () => {
  const l = heroLook(0);
  for (const [pick, parts] of [
    [{ skin: (l.skin + 1) % SKINS.length }, ["skin_head", "skin_body"]],
    [{ hairColor: (l.hairColor + 1) % HAIRS.length }, ["hair"]],
    [{ coat: 3 }, ["cloak"]],
  ] as const) {
    const g = body();
    dyeHero(g, lookToHuman({ ...l, ...pick }));
    const changed = worn(g).filter((m, i) => m !== mats[i]).map((m) => m.name);
    assert.deepEqual(changed.sort(), [...parts].sort());
    // a second player in the same colours shares the material; the source is never recoloured
    const again = body();
    dyeHero(again, lookToHuman({ ...l, ...pick }));
    assert.deepEqual(worn(again), worn(g));
    for (const m of mats) assert.equal(m.color.getHex(), 0xffffff);
  }
});

test("the picker offers only heroes with a finished body, and the player's own Unmarked", () => {
  assert.equal(PICKABLE[0], 0);
  assert.equal(PICKABLE[PICKABLE.length - 1], -1);
  for (const i of PICKABLE) if (i >= 0) assert.ok(HEROES[i].models, HEROES[i].id);
});
