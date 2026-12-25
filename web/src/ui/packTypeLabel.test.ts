import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { packTypeLabel } from "./packTypeLabel.ts";

// The detail pane always names the type. The hover card printed damage,
// defence and food in the same rows and left the type off.

test("pack type uses the same words as the detail pane", () => {
  assert.equal(packTypeLabel("weapon"), "Weapon");
  assert.equal(packTypeLabel("armour"), "Armour");
  assert.equal(packTypeLabel("consumable"), "Consumable");
  assert.equal(packTypeLabel("mat"), "Material");
  assert.equal(packTypeLabel("key"), "Quest item");
  assert.equal(packTypeLabel("trinket"), "Trinket");
  assert.equal(packTypeLabel("coin"), "Currency");
});

test("a blank kind draws nothing and an unknown kind stays readable", () => {
  assert.equal(packTypeLabel(""), "");
  assert.equal(packTypeLabel("tool"), "tool");
  assert.equal(packTypeLabel("quest"), "quest");
});

test("pack type labels stay aligned with the detail Type labels", () => {
  const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
  const items = readFileSync(new URL("../game/data/items.ts", import.meta.url), "utf8");
  const kinds = [...items.match(/export type Kind = ([^;]+);/)![1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
  const labelBlock = app.match(/const KIND_LABEL[^=]*= \{([^}]+)\}/)![1];
  assert.ok(kinds.length >= 7, "item kinds missing");
  for (const kind of kinds) {
    const labelled = labelBlock.match(new RegExp(`\\b${kind}: "([^"]+)"`));
    assert.ok(labelled, `detail Type has no label for ${kind}`);
    assert.equal(packTypeLabel(kind), labelled[1], kind);
  }
});

test("the hover card prints the type and does not hide it in a title", () => {
  const src = readFileSync(new URL("./packGrid.tsx", import.meta.url), "utf8");
  assert.ok(src.includes('import { packTypeLabel } from "./packTypeLabel";'), "card does not use the type helper");
  assert.ok(src.includes("const kind = packTypeLabel(it.kind);"), "type is not computed once from the pocket");
  assert.equal(src.split("packTypeLabel(").length - 1, 1, "pack type is computed more than once");
  assert.ok(src.includes("{kind && <i><span>Type</span>{kind}</i>}"), "type is not a visible row on the card");
  assert.equal(src.includes("title={packTypeLabel"), false, "type is only a title");
  assert.ok(src.includes("{it.dmg > 0 && <i><span>Damage</span>{it.dmg}</i>}"), "damage row changed");
  assert.ok(src.includes("{it.def > 0 && <i><span>Defence</span>{it.def}</i>}"), "defence row changed");
  assert.ok(src.includes("{it.food > 0 && <i><span>Food</span>{it.food}</i>}"), "food row changed");
});
