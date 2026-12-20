import assert from "node:assert/strict";
import test from "node:test";
import { characterPreviewItems } from "./characterPreview.ts";

test("creating a character draws only the starter gear after inspecting a geared hero", () => {
  const hero = [{ uid: "hero-sword", def: "wpn_iron_sword", count: 1, equipped: true, mod: "keen" }];
  const selected = characterPreviewItems(hero);
  const creating = characterPreviewItems();
  assert.deepEqual(creating.map(({ def, count, equipped }) => ({ def, count, equipped })), [
    { def: "arm_cloth", count: 1, equipped: true },
  ]);
  assert.deepEqual(characterPreviewItems(hero), hero);
  assert.deepEqual(selected, hero);
  assert.notStrictEqual(selected[0], hero[0]);
});

test("an existing character with no gear does not get the starter outfit", () => {
  assert.deepEqual(characterPreviewItems([]), []);
});
