import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { lookToHuman, type Look } from "./look.ts";
import { buildRealisticHuman } from "./engine/rig.ts";

// CHARSELECT-01: every option the creator exposes must visibly change the
// model — a control that does nothing is a fake option. The mapping is
// lookToHuman (look.ts); the beard is the only new field, and it must reach
// the built rig as real geometry, not just a flag.

const base: Look = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0, beard: 0 };

const totalTris = (root: THREE.Object3D) => {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry as THREE.BufferGeometry;
    n += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  });
  return n;
};

test("every exposed creation option changes the human the look describes", () => {
  const h = lookToHuman(base);
  assert.notEqual(lookToHuman({ ...base, body: 0 }).frame, h.frame);
  assert.notEqual(lookToHuman({ ...base, body: 2 }).height, h.height);
  assert.notEqual(lookToHuman({ ...base, skin: 0 }).skin, h.skin);
  assert.notEqual(lookToHuman({ ...base, skin: 4 }).skin, h.skin);
  assert.notEqual(lookToHuman({ ...base, hair: 1 }).hairStyle, h.hairStyle);
  assert.notEqual(lookToHuman({ ...base, hair: 3 }).hairStyle, h.hairStyle);
  assert.notEqual(lookToHuman({ ...base, hairColor: 0 }).hair, h.hair);
  assert.notEqual(lookToHuman({ ...base, hairColor: 5 }).hair, h.hair);
  assert.notEqual(lookToHuman({ ...base, coat: 1 }).coat, h.coat);
  assert.notEqual(lookToHuman({ ...base, coat: 5 }).coat, h.coat);
  assert.equal(lookToHuman({ ...base, beard: 1 }).beard, true);
  assert.equal(lookToHuman(base).beard, false);
});

test("a beard is drawn on the model, in the hair colour", () => {
  const clean = buildRealisticHuman(lookToHuman(base));
  const bearded = buildRealisticHuman(lookToHuman({ ...base, beard: 1 }));
  assert.ok(totalTris(bearded.group) > totalTris(clean.group), "a beard adds geometry to the rig");
  assert.equal(lookToHuman({ ...base, beard: 1, hairColor: 4 }).hair, 0x9a3a22, "the beard takes the hair colour");
});

test("worn armour reaches the model, so the selection preview shows real gear", () => {
  const h = lookToHuman(base, { chest: "iron", head: "leather" });
  assert.equal(h.armour?.chest, "iron");
  assert.equal(h.armour?.head, "leather");
  assert.equal(lookToHuman(base).armour, undefined);
});

test("a look saved before the beard option still builds, clean-shaven", () => {
  const legacy = { body: 1, skin: 1, hair: 0, hairColor: 1, coat: 0 } as Look;
  assert.equal(lookToHuman(legacy).beard, false);
  const rig = buildRealisticHuman(lookToHuman(legacy));
  assert.ok(totalTris(rig.group) > 0);
});

test("out-of-range look values fall back instead of breaking the model", () => {
  const weird = { body: 9, skin: 99, hair: 9, hairColor: 99, coat: 99, beard: 2 } as unknown as Look;
  const h = lookToHuman(weird);
  assert.equal(h.skin, 0xe2c0a0);
  assert.equal(h.frame, 1, "out-of-range body falls back to the average frame");
  assert.equal(h.height, 1.8, "out-of-range body falls back to the average height");
  assert.equal(h.hairStyle, "tied");
  assert.equal(h.coat, 0x7a6248);
  assert.equal(h.beard, false);
});

// CHAR-HEROES: the roster. Each hero is a different person, not a recolour:
// a different head, hair, beard, outfit and outer layer, and appearance only.
import { HEROES } from "./heroes.ts";
import { heroLook } from "./look.ts";

test("every hero is a different build, not a recolour of one model", () => {
  const humans = HEROES.map((_, i) => lookToHuman(heroLook(i)));
  const sig = (h: ReturnType<typeof lookToHuman>) =>
    [h.hairStyle, h.beardStyle, h.outfit, !!h.cloak, !!h.hood, !!h.tabard, !!h.fur, !!h.sash, h.form ?? "", h.frame].join("|");
  const sigs = new Set(humans.map(sig));
  assert.equal(sigs.size, HEROES.length, "no two heroes share hair, beard, outfit, layers and build");
  const tris = HEROES.map((_, i) => totalTris(buildRealisticHuman(lookToHuman(heroLook(i))).group));
  assert.ok(new Set(tris).size >= HEROES.length - 1, "the heroes are different geometry: " + tris.join(","));
});

test("a hero look carries the hero index, and each hero's colour choices change the model", () => {
  for (let i = 0; i < HEROES.length; i++) {
    const l = heroLook(i);
    assert.equal(l.hero, i);
    const a = lookToHuman({ ...l, coat: 0 });
    const b = lookToHuman({ ...l, coat: 3 });
    assert.notDeepEqual(a, b, HEROES[i].id + ": the colour option changes something");
  }
});

test("every hero wears every armour style, and armour builds onto each of them", () => {
  for (let i = 0; i < HEROES.length; i++) {
    for (const style of ["leather", "iron", "steel"] as const) {
      const h = lookToHuman(heroLook(i), { head: style, chest: style, legs: style, hands: style, feet: style });
      assert.equal(h.armour?.chest, style);
      const rig = buildRealisticHuman(h);
      assert.ok(totalTris(rig.group) > 0, HEROES[i].id + " in " + style);
    }
  }
});

test("a look without a hero (made before the roster) keeps its old fields", () => {
  const legacy = lookToHuman(base);
  const old = lookToHuman({ ...base, hero: -1 });
  assert.equal(old.skin, legacy.skin);
  assert.equal(old.hairStyle, legacy.hairStyle);
  assert.equal(old.coat, legacy.coat);
  assert.equal(old.beard, legacy.beard);
});

test("the hero roster is appearance only: no stats or rules ride on it", () => {
  for (const h of HEROES) {
    const keys = Object.keys(h).filter((k) => k !== "models").sort();
    assert.deepEqual(keys, ["blurb", "build", "colourSlot", "colours", "hairColor", "id", "name", "skin", "title"].sort());
    // CHAR-WARRIOR-01: a modelled hero adds only its body files, one per armour weight
    if (h.models) {
      assert.deepEqual(Object.keys(h.models).sort(), ["base", "mail", "plate"]);
      for (const url of Object.values(h.models)) assert.match(url, /^\/models\/shared_hero_[a-z0-9_]+\.glb$/);
    }
  }
});

test("a roster hero is marked so other players draw their own body, a look from before the roster is not", () => {
  for (let i = 0; i < HEROES.length; i++) assert.equal(lookToHuman(heroLook(i)).roster, true);
  assert.equal(lookToHuman(base).roster, undefined);
});

test("a modelled hero wears the body for its armour weight, and every body file is in the build", async () => {
  const { heroModelUrl } = await import("./heroes.ts");
  const { existsSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const pub = fileURLToPath(new URL("../../public", import.meta.url));
  const modelled = HEROES.filter((h) => h.models);
  assert.ok(modelled.length >= 1, "at least one hero has a modelled body");
  for (const h of modelled) {
    const m = h.models!;
    assert.equal(heroModelUrl(m, undefined), m.base);
    assert.equal(heroModelUrl(m, { chest: "leather" }), m.base);
    assert.equal(heroModelUrl(m, { chest: "iron" }), m.mail);
    for (const s of ["steel", "hound", "bk", "grave"] as const) assert.equal(heroModelUrl(m, { chest: s }), m.plate);
    for (const url of Object.values(m)) assert.ok(existsSync(pub + url), `${url} is missing from web/public`);
    assert.deepEqual(lookToHuman(heroLook(HEROES.indexOf(h))).models, m);
  }
});
