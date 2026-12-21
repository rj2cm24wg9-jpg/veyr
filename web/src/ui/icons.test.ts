import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// icons.tsx is JSX, so node cannot import it; pin the family coverage in source.
// Every weapon family in data/items.ts needs its own drawn case in generic(),
// or it silently falls through to the sword art (bows and staves did).
test("every weapon family has its own item-icon case, not the sword fallback", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const family of ["axe", "mace", "spear", "dagger", "pick", "bow", "staff"]) {
    assert.match(src, new RegExp(`case "${family}":`), `missing icon case for ${family}`);
  }
});

test("wood and boss materials are not the plain grey lump", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const id of ["mat_oak", "mat_ironwood", "mat_bram_heartwood", "mat_king_marrow"]) {
    assert.ok(src.includes(id), `${id} has no icon handling`);
  }
});

test("solid foods are not drawn as potion flasks", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const id of ["cons_home_flatbread", "cons_jerky", "cons_meat_skewer", "cons_marrow_pie", "cons_home_miner_pie", "cons_home_spit_haunch", "cons_home_hearth_feast", "cons_bone_broth"]) {
    assert.ok(src.includes(id), `${id} has no icon handling (falls to flask)`);
  }
});

test("named drinks and salves have their own liquid tint", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const id of ["cons_greater_draught", "cons_home_amethyst_tonic", "cons_home_ruby_elixir", "cons_home_salve", "cons_home_balm", "cons_rot_tonic"]) {
    assert.ok(src.includes(id), `${id} shares a generic liquid tint`);
  }
});

test("widowsveil is drawn as pale fronds, not a flower", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('id === "herb_widowsveil"'), "herb_widowsveil has no icon handling (generic flower)");
});

test("jewelled circlet and oak buckler are not a helm and metal shield", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const id of ["arm_home_gold_circlet", "arm_home_buckler"]) {
    assert.ok(src.includes(id), `${id} has no icon handling (generic armour art)`);
  }
});

test("hide vest and trailrunner boots are not plate metal", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  for (const id of ["arm_home_hardened_vest", "arm_home_hound_boots"]) {
    assert.ok(src.includes(id), `${id} has no icon handling (tier-metal armour art)`);
  }
});

test("fire weapons show their ember, not just the ember sword", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('element === "fire"'), "fire element (ember bow, ruby blade) has no icon handling");
  assert.ok(src.includes("wpn_home_tongspear"), "Ember-Tip Spear has no icon handling (plain spearhead)");
});

test("rarity glow map is keyed by Rarity, common excluded", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  // Record<string, string> lets a new rarity ship with no glow gradient;
  // keying by the union makes tsc demand one (common intentionally none).
  assert.ok(src.includes('Record<Exclude<Rarity, "common">, string>'), "GLOW is not keyed by Rarity");
});

// The trinket icon asked id.includes("ring") three times (band, gem
// shape, highlight) for one answer.
test("trinket icon resolves ring once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.equal(src.split('id.includes("ring")').length - 1, 1, "ring checked more than once");
  assert.ok(src.includes('const ring = id.includes("ring");'), "ring not resolved once");
});

// generic() walked d.kind x6, d.set x3, d.slot/d.tier/d.family x2 for
// one item definition.
test("generic icon resolves item fields once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const { kind, set, slot, tier, rarity, element, family } = d;"), "item fields not destructured once");
  for (const walk of ["d.kind", "d.set", "d.slot", "d.tier", "d.rarity", "d.element", "d.family"]) {
    assert.ok(!src.includes(walk), `${walk} still walked`);
  }
});

// The material icon asked id.startsWith("gem_") and id.endsWith("_bar")
// twice each (branch gate, then inner branch) for one answer.
test("material icon resolves gem/bar once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.equal(src.split('id.startsWith("gem_")').length - 1, 1, "gem checked more than once");
  assert.equal(src.split('id.endsWith("_bar")').length - 1, 1, "bar checked more than once");
  assert.ok(src.includes('const isGem = id.startsWith("gem_");'), "gem not resolved once");
  assert.ok(src.includes('const isBar = id.endsWith("_bar");'), "bar not resolved once");
});

// The herb icon asked id === "herb_rotcap" three times (petal,
// core, cap shape) and marigold twice; consts once.
test("herb icon resolves marigold and rotcap once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const marigold = id === "herb_marigold";'), "marigold not resolved once");
  assert.ok(src.includes('const rotcap = id === "herb_rotcap";'), "rotcap not resolved once");
  assert.equal(src.split('id === "herb_marigold"').length - 1, 1, "marigold asked more than once");
  assert.equal(src.split('id === "herb_rotcap"').length - 1, 1, "rotcap asked more than once");
});

// The sword branch asked id === "wpn_smacko" twice (guard, pommel)
// and the pick branch id === "wpn_cookie_pick" twice (head, haft).
test("sword and pick icons resolve smacko and cookie pick once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const smacko = id === "wpn_smacko";'), "smacko not resolved once");
  assert.ok(src.includes('const cookiePick = id === "wpn_cookie_pick";'), "cookie pick not resolved once");
  assert.equal(src.split('id === "wpn_smacko"').length - 1, 1, "smacko asked more than once");
  assert.equal(src.split('id === "wpn_cookie_pick"').length - 1, 1, "cookie pick asked more than once");
});

// Consumable branches asked stew/skewer/haunch ids twice each
// (branch gate, inner detail); consts once.
test("consumable icons resolve stew, skewer and haunch once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const stew = id === "cons_stew";'), "stew not resolved once");
  assert.ok(src.includes('const skewer = id === "cons_meat_skewer";'), "skewer not resolved once");
  assert.ok(src.includes('const haunch = id === "cons_home_spit_haunch";'), "haunch not resolved once");
  for (const asked of ['id === "cons_stew"', 'id === "cons_meat_skewer"', 'id === "cons_home_spit_haunch"']) {
    assert.equal(src.split(asked).length - 1, 1, `${asked} asked more than once`);
  }
});

// Material gate asked brick/glass/plank ids, then each branch
// asked again; consts once.
test("material icons resolve brick, glass and plank once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('const brick = id === "mat_brick";'), "brick not resolved once");
  assert.ok(src.includes('const glass = id === "mat_glass";'), "glass not resolved once");
  assert.ok(src.includes('const plank = id === "mat_plank";'), "plank not resolved once");
  for (const asked of ['id === "mat_brick"', 'id === "mat_glass"', 'id === "mat_plank"']) {
    assert.equal(src.split(asked).length - 1, 1, `${asked} asked more than once`);
  }
});

// Timber icon walked wood[id] four times (gate, log, end grain,
// ring) for one lookup.
test("timber icon resolves wood lookup once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const timber = wood[id];"), "timber not resolved once");
  assert.equal(src.split("wood[id]").length - 1, 1, "wood[id] walked more than once");
});

// Steel/black-iron ingot and the plain lump each looked up col[id]
// for the same material colour.
test("material lump resolves colour and ingot once", () => {
  const src = readFileSync(new URL("./icons.tsx", import.meta.url), "utf8");
  assert.ok(src.includes("const lumpCol = col[id];"), "lump colour not resolved once");
  assert.ok(src.includes('const ingot = id === "mat_steel" || id === "mat_black_iron";'), "ingot not resolved once");
  assert.equal(src.split("col[id]").length - 1, 1, "col[id] walked more than once");
});
